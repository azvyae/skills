// smooth-animation core: the three pieces of math behind iOS-like motion.
//   1. Rubber band: offset = (1 - 1 / (c*x/d + 1)) * d
//   2. Spring:      m*x'' = -k*x - b*x'   (solved exactly, so any frame rate gives the same motion)
//   3. Decay:       v(t) = v0 * rate^(1000*t)   (scrolling after the finger lifts)
//
// No dependencies, no DOM, no state. Positions are in any unit (px, pt, degrees, 0..1),
// time is in seconds, velocity is units per second.
// The 'worklet' lines let React Native Reanimated run this file on the UI thread.
// Everywhere else they do nothing.

// ---------------------------------------------------------------- rubber band

/** How far the content moves when the finger is `x` past the edge. `d` is the viewport size on that axis. */
export function rubberBand(x, d, c = 0.55) {
  'worklet';
  if (Math.abs(d) < Number.EPSILON) return 0;
  const pull = Math.abs(x);
  return Math.sign(x) * (1 - 1 / ((c * pull) / d + 1)) * d;
}

/** The finger distance that shows as `offset`. Use it when content is grabbed while already past the edge. */
export function rubberBandInverse(offset, d, c = 0.55) {
  'worklet';
  if (Math.abs(d) < Number.EPSILON) return 0;
  const shown = Math.min(Math.abs(offset), d * 0.999); // the curve never reaches d
  return (Math.sign(offset) * shown * d) / (c * (d - shown));
}

/** Content speed / finger speed at finger distance `x`. Multiply the release velocity by this. */
export function rubberBandSlope(x, d, c = 0.55) {
  'worklet';
  if (Math.abs(d) < Number.EPSILON) return 0;
  const q = (c * Math.abs(x)) / d + 1;
  return c / (q * q);
}

/** Finger position -> shown position: 1:1 inside [min, max], rubber band outside. */
export function boundedPosition(raw, min, max, d, c = 0.55) {
  'worklet';
  if (raw > max) return max + rubberBand(raw - max, d, c);
  if (raw < min) return min + rubberBand(raw - min, d, c);
  return raw;
}

/** Shown position -> finger position. Exact inverse of boundedPosition. */
export function unboundedPosition(shown, min, max, d, c = 0.55) {
  'worklet';
  if (shown > max) return max + rubberBandInverse(shown - max, d, c);
  if (shown < min) return min + rubberBandInverse(shown - min, d, c);
  return shown;
}

/** Finger velocity -> shown velocity at finger position `raw`. */
export function boundedVelocity(velocity, raw, min, max, d, c = 0.55) {
  'worklet';
  if (raw > max) return velocity * rubberBandSlope(raw - max, d, c);
  if (raw < min) return velocity * rubberBandSlope(raw - min, d, c);
  return velocity;
}

// ---------------------------------------------------------------------- decay

/** UIScrollView's deceleration: the share of the velocity left after each millisecond. */
export const deceleration = { normal: 0.998, fast: 0.99 };

/** Position and velocity `t` seconds after a throw. */
export function decayAt(from, velocity, t, rate = 0.998) {
  'worklet';
  const k = -1000 * Math.log(rate);
  const left = Math.exp(-k * Math.max(0, t));
  return { x: from + (velocity / k) * (1 - left), v: velocity * left };
}

/** Seconds until a throw reaches `edge`. Infinity if it stops before that. */
export function decayTimeTo(from, velocity, edge, rate = 0.998) {
  'worklet';
  const left = 1 + (1000 * Math.log(rate) * (edge - from)) / velocity;
  return left > 0 && left <= 1 ? Math.log(left) / (1000 * Math.log(rate)) : Infinity;
}

/** Where a throw would come to rest. Pick the snap point nearest to this, not nearest to the finger (WWDC18, session 803). */
export function project(from, velocity, rate = 0.998) {
  'worklet';
  return from + ((velocity / 1000) * rate) / (1 - rate);
}

// --------------------------------------------------------------------- spring

/** SwiftUI's presets. Same spring, different friction. */
export const presets = {
  smooth: { response: 0.5, dampingRatio: 1 },
  snappy: { response: 0.5, dampingRatio: 0.85 },
  bouncy: { response: 0.5, dampingRatio: 0.7 },
};

/** response + dampingRatio -> { stiffness, damping, mass }, for libraries that want physical values. */
export function toPhysical({ response, dampingRatio }, mass = 1) {
  'worklet';
  const w = (2 * Math.PI) / response;
  return { stiffness: mass * w * w, damping: 2 * dampingRatio * mass * w, mass };
}

/** { stiffness, damping, mass } -> response + dampingRatio. */
export function fromPhysical({ stiffness, damping, mass = 1 }) {
  'worklet';
  return {
    response: 2 * Math.PI * Math.sqrt(mass / stiffness),
    dampingRatio: damping / (2 * Math.sqrt(stiffness * mass)),
  };
}

/** Exact position and velocity `t` seconds after leaving `from` at `velocity`, heading to `to`. */
export function springAt(spring, from, to, velocity, t) {
  'worklet';
  const w = (2 * Math.PI) / spring.response;
  const z = spring.dampingRatio;
  const x0 = from - to; // displacement from rest
  if (t <= 0) return { x: from, v: velocity };

  if (Math.abs(z - 1) < 1e-6) {
    const c = velocity + w * x0;
    const e = Math.exp(-w * t);
    return { x: to + (x0 + c * t) * e, v: (velocity - w * c * t) * e };
  }
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-z * w * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    const s = (velocity + z * w * x0) / wd;
    return {
      x: to + e * (x0 * cos + s * sin),
      v: e * (velocity * cos - (x0 * wd + z * w * s) * sin),
    };
  }
  const root = w * Math.sqrt(z * z - 1);
  const slow = -z * w + root;
  const fast = -z * w - root;
  const b = (slow * x0 - velocity) / (slow - fast);
  const a = x0 - b;
  const ea = a * Math.exp(slow * t);
  const eb = b * Math.exp(fast * t);
  return { x: to + ea + eb, v: slow * ea + fast * eb };
}

// ------------------------------------------------- a motion you can interrupt

/** A motion is plain data: { spring, from, velocity, to, startedAt }. */
export function startMotion(spring, from, to, velocity, now) {
  'worklet';
  return { spring, from, velocity, to, startedAt: now };
}

/** Position and velocity of a motion at time `now` (seconds). */
export function motionAt(motion, now) {
  'worklet';
  return springAt(motion.spring, motion.from, motion.to, motion.velocity, now - motion.startedAt);
}

/** Change the target mid-flight. Position and velocity carry over, so nothing jumps. */
export function retarget(motion, to, now, spring = motion.spring) {
  'worklet';
  const { x, v } = motionAt(motion, now);
  return startMotion(spring, x, to, v, now);
}

/**
 * True once the motion stays within `epsilon` of its target for good.
 * It measures total energy, which only ever falls, so a bounce crossing the target does not end it early.
 */
export function isAtRest(motion, now, epsilon = 0.1) {
  'worklet';
  const { x, v } = motionAt(motion, now);
  const w = (2 * Math.PI) / motion.spring.response;
  return Math.hypot(x - motion.to, v / w) < epsilon;
}

/** Seconds until isAtRest. */
export function settleTime(spring, from, to, velocity = 0, epsilon = 0.1) {
  'worklet';
  const motion = startMotion(spring, from, to, velocity, 0);
  let end = spring.response;
  while (!isAtRest(motion, end, epsilon) && end < 60) end *= 2;
  let start = 0;
  for (let i = 0; i < 30; i++) {
    const middle = (start + end) / 2;
    if (isAtRest(motion, middle, epsilon)) end = middle;
    else start = middle;
  }
  return end;
}

// ------------------------------------------- timelines (video, motion graphics)

/**
 * A scripted value as a pure function of time, so it can be scrubbed and rendered out of order.
 * `events` is sorted by `at`: [{ at: 0, to: 0 }, { at: 1, to: 300 }, { at: 1.2, to: 100, spring: presets.bouncy }]
 * The first event is the starting value. Each later one changes the target, even mid-flight.
 */
export function timelineAt(events, t, spring = { response: 0.5, dampingRatio: 1 }) {
  'worklet';
  let motion = startMotion(spring, events[0].to, events[0].to, 0, events[0].at);
  for (let i = 1; i < events.length && events[i].at <= t; i++) {
    motion = retarget(motion, events[i].to, events[i].at, events[i].spring || spring);
  }
  return motionAt(motion, t);
}
