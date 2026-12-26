// Browser helpers around smooth.js: an interruptible value, a velocity tracker, and spring curves for CSS / WAAPI.
import { presets, startMotion, motionAt, retarget, isAtRest, springAt, settleTime } from './smooth.js';

const prefersReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * One animated number that can be grabbed, thrown and retargeted at any moment.
 * `onChange(x)` draws it. It runs once right away with `initial`, then on every change.
 * `epsilon` is the distance that counts as arrived: 0.1 for px, about 0.001 for opacity or scale.
 */
export function createSpringValue(initial, onChange, { spring = presets.smooth, epsilon = 0.1 } = {}) {
  let motion = startMotion(spring, initial, initial, 0, 0);
  let frame = 0;
  const clock = () => performance.now() / 1000;

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const tick = (timestamp) => {
    const now = timestamp / 1000;
    if (isAtRest(motion, now, epsilon)) return set(motion.to);
    onChange(motionAt(motion, now).x);
    frame = requestAnimationFrame(tick);
  };
  /** Jump to `x` with no animation. This is what a finger drag calls on every move. */
  const set = (x) => {
    stop();
    motion = startMotion(motion.spring, x, x, 0, 0);
    onChange(x);
  };
  /** Spring to `target`. Without `velocity` it continues at whatever speed it is moving now. */
  const to = (target, { velocity, spring: next = spring } = {}) => {
    if (prefersReducedMotion()) return set(target);
    const now = clock();
    motion = retarget(motion, target, now, next);
    if (velocity !== undefined) motion.velocity = velocity;
    if (!frame) frame = requestAnimationFrame(tick);
  };
  /** Current { x, v }. */
  const read = () => motionAt(motion, clock());

  onChange(initial);
  return { read, set, to, stop };
}

/** Finger speed over the last 100 ms, in units per second. Holding still before release gives 0. */
export function createVelocityTracker(windowSeconds = 0.1) {
  let samples = [];
  return {
    add(x, now = performance.now() / 1000) {
      samples.push({ x, now });
      samples = samples.filter((s) => now - s.now <= windowSeconds);
    },
    read(now = performance.now() / 1000) {
      const recent = samples.filter((s) => now - s.now <= windowSeconds);
      if (recent.length < 2) return 0;
      return (recent[recent.length - 1].x - recent[0].x) / (now - recent[0].now);
    },
    reset() {
      samples = [];
    },
  };
}

/** The spring from rest as a CSS easing: { easing: 'linear(...)', duration: seconds }. For motion nobody can interrupt. */
export function cssSpring(spring, tolerance = 0.001) {
  const duration = settleTime(spring, 0, 1, 0, 0.001);
  const at = (p) => springAt(spring, 0, 1, 0, p * duration).x;
  // Keep only the points a straight line would miss (Ramer-Douglas-Peucker).
  const simplify = (a, b) => {
    let worst = 0;
    let split = 0;
    for (let i = 1; i < 32; i++) {
      const p = a + ((b - a) * i) / 32;
      const line = at(a) + ((at(b) - at(a)) * (p - a)) / (b - a);
      const miss = Math.abs(at(p) - line);
      if (miss > worst) [worst, split] = [miss, p];
    }
    return worst < tolerance ? [b] : [...simplify(a, split), ...simplify(split, b)];
  };
  const stops = [0, ...simplify(0, 1)].map((p, i, all) => {
    if (i === 0) return '0';
    if (i === all.length - 1) return '1';
    return `${+at(p).toFixed(4)} ${+(p * 100).toFixed(2)}%`;
  });
  return { easing: `linear(${stops.join(', ')})`, duration: +duration.toFixed(3) };
}

/**
 * Keyframes for element.animate() that start at any velocity, so a retarget can run on the compositor.
 * `format` turns the number into a style: (x) => ({ transform: `translateY(${x}px)` })
 */
export function springKeyframes(motion, format, epsilon = 0.1) {
  const { spring, from, to, velocity } = motion;
  const duration = settleTime(spring, from, to, velocity, epsilon);
  const steps = Math.max(1, Math.ceil(duration * 120));
  const keyframes = Array.from({ length: steps }, (_, i) =>
    format(springAt(spring, from, to, velocity, (i / steps) * duration).x),
  );
  return { keyframes: [...keyframes, format(to)], options: { duration: duration * 1000, easing: 'linear', fill: 'both' } };
}
