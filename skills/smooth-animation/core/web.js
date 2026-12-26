// Browser helpers around smooth.js: an interruptible value, a velocity tracker, and spring curves for CSS / WAAPI.
import {
  presets, startMotion, motionAt, isAtRest, springAt, settleTime, decayAt, decayTimeTo,
  boundedPosition, unboundedPosition, boundedVelocity,
} from './smooth.js';

const prefersReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const frames = (() => {
  const callbacks = new Set();
  const run = () => {
    [...callbacks].forEach((f) => f());
    if (callbacks.size) requestAnimationFrame(run);
  };
  return {
    add(f) {
      if (!callbacks.size) requestAnimationFrame(run);
      callbacks.add(f);
    },
    remove: (f) => callbacks.delete(f),
  };
})();

/**
 * One animated number that can be grabbed, dragged, thrown and retargeted at any moment.
 * `onChange(x)` draws it. It runs once right away with `initial`, then on every change.
 *
 * spring    default spring for to()
 * epsilon   the distance that counts as arrived: 0.1 for px, about 0.001 for opacity or scale
 * min, max  limits. Dragging past them rubber-bands, a throw into them bounces
 * viewport  () => size of the screen on this axis (d in the rubber band)
 * ticker    { add, remove } if a library already runs a frame loop, for example gsap.ticker
 */
export function createSpringValue(initial, onChange, options = {}) {
  const { spring = presets.smooth, epsilon = 0.1, viewport = () => innerHeight, ticker = frames } = options;
  const clock = () => performance.now() / 1000;
  const value = { x: initial, target: initial, moving: false, min: options.min ?? -Infinity, max: options.max ?? Infinity };
  let motion = null; // on a spring
  let glide = null; // scrolling on after a throw
  let grabbed = initial;
  let raw = initial;
  let onRest;

  const show = (x) => {
    value.x = x;
    onChange(x);
  };
  const stop = () => {
    ticker.remove(tick);
    motion = glide = null;
    value.moving = false;
  };
  const start = () => {
    if (!value.moving) ticker.add(tick);
    value.moving = true;
  };

  function read(now = clock()) {
    if (glide && now >= glide.hitsAt) {
      // Reached an edge: the speed left at that exact moment goes into the bounce.
      const { v } = decayAt(glide.from, glide.velocity, glide.hitsAt - glide.startedAt);
      motion = startMotion(presets.smooth, glide.edge, glide.edge, v, glide.hitsAt);
      value.target = glide.edge;
      glide = null;
    }
    if (glide) return decayAt(glide.from, glide.velocity, now - glide.startedAt);
    return motion ? motionAt(motion, now) : { x: value.x, v: 0 };
  }
  function tick() {
    const now = (globalThis.document?.timeline?.currentTime ?? performance.now()) / 1000;
    const { x, v } = read(now);
    if (glide ? Math.abs(v) > 8 : !isAtRest(motion, now, epsilon)) return show(x);
    const done = onRest;
    const end = glide ? x : value.target;
    stop();
    value.target = end;
    show(end);
    done?.();
  }

  value.read = read;
  value.stop = stop;

  /** Jump to `x` with no animation. */
  value.set = (x) => {
    stop();
    value.target = x;
    show(x);
  };

  /**
   * Spring to `target`, continuing at the current speed.
   * velocity        start at this speed instead
   * fingerVelocity  the same after a drag: the finger's speed, slowed down here if it was past a limit
   */
  value.to = (target, { velocity, fingerVelocity, spring: next = spring, onRest: done } = {}) => {
    if (prefersReducedMotion()) {
      value.set(target);
      return done?.();
    }
    const now = clock();
    const { x, v } = read(now);
    let speed = velocity ?? v;
    if (fingerVelocity !== undefined) speed = boundedVelocity(fingerVelocity, raw, value.min, value.max, viewport());
    else if (velocity === undefined && !value.moving && next.impulse) speed = next.impulse * (target - x);
    glide = null;
    motion = startMotion(next, x, target, speed, now);
    value.target = target;
    onRest = done;
    start();
  };

  /** Finger down: freeze where it is right now, mid-flight included. */
  value.hold = () => {
    value.set(read().x);
    grabbed = raw = unboundedPosition(value.x, value.min, value.max, viewport());
  };

  /** Finger moved `distance` since hold(). */
  value.drag = (distance) => {
    raw = grabbed + distance;
    value.set(boundedPosition(raw, value.min, value.max, viewport()));
  };

  /** Finger lifted: scroll on, slow down, and bounce at the limits. */
  value.fling = (fingerVelocity, bounce = presets.smooth) => {
    const outside = value.x < value.min || value.x > value.max;
    if (outside) return value.to(value.x < value.min ? value.min : value.max, { fingerVelocity, spring: bounce });
    if (prefersReducedMotion() || Math.abs(fingerVelocity) < 8) return value.set(value.x);
    const startedAt = clock();
    const edge = fingerVelocity < 0 ? value.min : value.max;
    glide = { from: value.x, velocity: fingerVelocity, startedAt, edge, hitsAt: startedAt + decayTimeTo(value.x, fingerVelocity, edge) };
    value.target = Math.min(value.max, Math.max(value.min, decayAt(value.x, fingerVelocity, 60).x));
    onRest = undefined;
    start();
  };

  onChange(initial);
  return value;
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
