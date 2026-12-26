import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as core from '../skills/smooth-animation/core/smooth.js';
import { cssSpring, createVelocityTracker, springKeyframes } from '../skills/smooth-animation/core/web.js';

const skill = (path) => fileURLToPath(new URL(`../skills/smooth-animation/${path}`, import.meta.url));
const { presets, rubberBand, springAt, startMotion, motionAt, retarget, timelineAt } = core;
const near = (actual, expected, tolerance, label = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} ${actual} is not within ${tolerance} of ${expected}`);

// Every number the source video shows on screen.
test('rubber band gives the numbers in the video (d = 844 pt, c = 0.55)', () => {
  // Both labels are rounded on screen: finger to 1 pt, page to 0.1 pt.
  for (const [finger, page] of [[6, 3.2], [445, 189.7], [529, 216.3], [844, 299.5], [20 * 844, 773.7]]) {
    assert.ok(rubberBand(finger - 0.5, 844) - 0.05 <= page && page <= rubberBand(finger + 0.5, 844) + 0.05, `${finger} pt`);
  }
});

test('presets give the numbers in the video (response 0.5 s, k 157.9, m 1)', () => {
  for (const spring of Object.values(presets)) near(core.toPhysical(spring).stiffness, 157.9, 0.05);
  assert.deepEqual(Object.values(presets).map((s) => s.dampingRatio), [1, 0.85, 0.7]);
});

test('grabbing the toggle at 0.12 s keeps 4.19, where a 0.35 s timer drops from 4.08 to 0', () => {
  const motion = startMotion(presets.smooth, 0, 1, 0, 0);
  near(motionAt(motion, 0.12).v, 4.19, 0.005);
  near(motionAt(retarget(motion, 0, 0.12), 0.12).v, 4.19, 0.005);

  // cubic-bezier(0.42, 0, 0.58, 1), the usual ease-in-out, over 0.35 s
  const bez = (a, b, u) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
  const ease = (p) => {
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 60; i++) bez(0.42, 0.58, (lo + hi) / 2) < p ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
    return bez(0, 1, lo);
  };
  near((ease((0.12 + 1e-5) / 0.35) - ease((0.12 - 1e-5) / 0.35)) / 2e-5, 4.08, 0.05);
});

test('rubber band never passes one viewport, and is odd', () => {
  for (const x of [1, 1e3, 1e6, 1e9]) assert.ok(rubberBand(x, 844) < 844);
  assert.equal(rubberBand(-300, 844), -rubberBand(300, 844));
  assert.equal(rubberBand(100, 0), 0);
});

test('inverse and slope match the curve', () => {
  for (const x of [0, 5, 80, 400, 2000, -650]) {
    near(core.rubberBandInverse(rubberBand(x, 844), 844), x, 1e-6);
    near((rubberBand(x + 1e-4, 844) - rubberBand(x - 1e-4, 844)) / 2e-4, core.rubberBandSlope(x, 844), 1e-6);
  }
  for (const raw of [-900, -1, 0, 50, 100, 101, 700]) {
    near(core.unboundedPosition(core.boundedPosition(raw, 0, 100, 844), 0, 100, 844), raw, 1e-6);
  }
});

test('closed form matches a numerical integration of m*x" = -k*x - b*x\'', () => {
  const cases = [
    [presets.smooth, 0, 1, 0],
    [presets.snappy, 0, 300, -1200],
    [presets.bouncy, 250, -40, 3000],
    [{ response: 0.35, dampingRatio: 0.2 }, 10, 0, 90],
    [{ response: 0.8, dampingRatio: 1.7 }, 0, 100, 500],
  ];
  for (const [spring, from, to, v0] of cases) {
    const { stiffness: k, damping: b, mass: m } = core.toPhysical(spring, 2.5);
    const a = (x, v) => (-k * x - b * v) / m;
    let [x, v] = [from - to, v0];
    const h = 1e-4;
    for (let i = 1; i <= 10000; i++) {
      const [x1, v1] = [v, a(x, v)];
      const [x2, v2] = [v + (h / 2) * v1, a(x + (h / 2) * x1, v + (h / 2) * v1)];
      const [x3, v3] = [v + (h / 2) * v2, a(x + (h / 2) * x2, v + (h / 2) * v2)];
      const [x4, v4] = [v + h * v3, a(x + h * x3, v + h * v3)];
      x += (h / 6) * (x1 + 2 * x2 + 2 * x3 + x4);
      v += (h / 6) * (v1 + 2 * v2 + 2 * v3 + v4);
      if (i % 500 === 0) {
        const exact = springAt(spring, from, to, v0, i * h);
        near(exact.x, x + to, 1e-6, 'x');
        near(exact.v, v, 1e-5, 'v');
      }
    }
  }
});

test('retargeting never jumps in position or velocity', () => {
  let motion = startMotion(presets.bouncy, 0, 300, 0, 0);
  for (const [at, to] of [[0.05, 0], [0.13, 500], [0.2, -100], [0.21, 80]]) {
    const before = motionAt(motion, at);
    motion = retarget(motion, to, at);
    const after = motionAt(motion, at + 1e-9);
    near(after.x, before.x, 1e-4);
    near(after.v, before.v, 1e-2);
  }
});

test('at rest stays at rest, even for a bouncy spring', () => {
  const motion = startMotion(presets.bouncy, 0, 300, 4000, 0);
  const end = core.settleTime(presets.bouncy, 0, 300, 4000);
  for (let t = end + 0.001; t < end + 3; t += 0.01) near(motionAt(motion, t).x, 300, 0.1);
  assert.ok(!core.isAtRest(motion, end - 0.01));
});

test('timelineAt is a pure function of time', () => {
  const events = [{ at: 0, to: 0 }, { at: 1, to: 300 }, { at: 1.2, to: 100, spring: presets.bouncy }];
  assert.equal(timelineAt(events, 0.5).x, 0);
  near(timelineAt(events, 1.2).v, springAt(presets.smooth, 0, 300, 0, 0.2).v, 1e-9);
  near(timelineAt(events, 5).x, 100, 1e-3);
});

test('CSS linear() easings stay within 0.2% of the spring, and smooth.css is current', () => {
  const css = readFileSync(skill('core/smooth.css'), 'utf8');
  for (const [name, spring] of Object.entries(presets)) {
    const { easing, duration } = cssSpring(spring);
    assert.ok(css.includes(`--spring-${name}: ${easing};`));
    assert.ok(css.includes(`--spring-${name}-duration: ${duration}s;`));
    const stops = easing.slice(7, -1).split(', ').map((s, i, all) => {
      const [y, p] = s.split(' ');
      return [p ? parseFloat(p) / 100 : i === all.length - 1 ? 1 : 0, Number(y)];
    });
    for (let p = 0; p <= 1; p += 0.001) {
      const i = Math.max(1, stops.findIndex(([q]) => q >= p));
      const [[p0, y0], [p1, y1]] = [stops[i - 1], stops[i]];
      near(y0 + ((y1 - y0) * (p - p0)) / (p1 - p0), springAt(spring, 0, 1, 0, p * duration).x, 0.002, name);
    }
  }
});

test('WAAPI keyframes start at the current position and land on the target', () => {
  const { keyframes, options } = springKeyframes(startMotion(presets.smooth, 40, 0, 900, 0), (x) => ({ x }));
  assert.equal(keyframes[0].x, 40);
  assert.ok(keyframes[1].x > 40, 'keeps moving in the throw direction first');
  assert.equal(keyframes.at(-1).x, 0);
  assert.ok(options.duration > 300 && options.duration < 2000);
});

test('velocity tracker: steady drag, and holding still before release', () => {
  const tracker = createVelocityTracker();
  for (let i = 0; i <= 20; i++) tracker.add(i * 8, i * 0.008);
  near(tracker.read(0.16), 1000, 1);
  assert.equal(tracker.read(0.4), 0);
});

// The other languages must agree with the JavaScript to the last visible digit.
const vectors = [];
for (const spring of [...Object.values(presets), { response: 0.8, dampingRatio: 1.7 }])
  for (const t of [0, 0.016, 0.12, 0.35, 0.9]) vectors.push([spring.response, spring.dampingRatio, 20, 300, -750, t]);

test('Python port agrees', () => {
  const script = `
import sys, json
sys.path.insert(0, ${JSON.stringify(skill('core'))})
sys.dont_write_bytecode = True
import smooth as s
print(json.dumps({
  "spring": [s.spring_at(s.Spring(r, z), a, b, v, t) for r, z, a, b, v, t in json.loads(sys.argv[1])],
  "rubber": [s.rubber_band(x, 844) for x in (6, 445, -844)],
  "inverse": [s.rubber_band_inverse(s.rubber_band(x, 844), 844) for x in (6, 445, -844)],
  "timeline": [s.timeline_at([(0, 0), (1, 300), (1.2, 100, s.BOUNCY)], t) for t in (0.5, 1.1, 1.3, 2)],
  "decay": [*s.decay_at(20, 900, 0.3), s.project(20, 900)],
}))`;
  const out = JSON.parse(execFileSync('python3', ['-c', script, JSON.stringify(vectors)], { encoding: 'utf8' }));
  vectors.forEach(([response, dampingRatio, a, b, v, t], i) => {
    const js = springAt({ response, dampingRatio }, a, b, v, t);
    near(out.spring[i][0], js.x, 1e-9);
    near(out.spring[i][1], js.v, 1e-9);
  });
  [6, 445, -844].forEach((x, i) => {
    near(out.rubber[i], rubberBand(x, 844), 1e-9);
    near(out.inverse[i], x, 1e-6);
  });
  const thrown = core.decayAt(20, 900, 0.3);
  [thrown.x, thrown.v, core.project(20, 900)].forEach((v, i) => near(out.decay[i], v, 1e-9));
  const events = [{ at: 0, to: 0 }, { at: 1, to: 300 }, { at: 1.2, to: 100, spring: presets.bouncy }];
  [0.5, 1.1, 1.3, 2].forEach((t, i) => near(out.timeline[i][0], timelineAt(events, t).x, 1e-9));
});

test('After Effects expression agrees, for numbers and for arrays', () => {
  const expression = readFileSync(skill('core/after-effects.js'), 'utf8');
  const keys = [{ time: 0, value: [0, 50] }, { time: 1, value: [300, 50] }, { time: 1.15, value: [80, 900] }];
  const run = (time, frames) =>
    vm.runInNewContext(expression, { time, numKeys: frames.length, key: (i) => frames[i - 1], value: frames[0].value, Array });
  const spring = presets.smooth;
  for (const time of [0, 0.7, 1.05, 1.15, 1.3, 3]) {
    const axis = (n) => timelineAt(keys.map((k) => ({ at: k.time, to: k.value[n] })), time, spring).x;
    const [x, y] = run(time, keys);
    near(x, axis(0), 1e-9);
    near(y, axis(1), 1e-9);
    near(run(time, keys.map((k) => ({ ...k, value: k.value[0] }))), axis(0), 1e-9);
  }
  assert.equal(run(1, [{ time: 0, value: 7 }]), 7);
});

// Runs withSmoothSpring through the same steps as Reanimated's valueSetter.
test('withSmoothSpring keeps the speed when the direction flips', async () => {
  const { registerHooks } = await import('node:module');
  registerHooks({
    resolve: (name, context, next) =>
      name === 'react-native-reanimated'
        ? { url: 'data:text/javascript,export const defineAnimation = (_, factory) => factory();', shortCircuit: true }
        : next(name, context),
  });
  const { withSmoothSpring } = await import('../skills/smooth-animation/core/reanimated.js');
  let previous;
  const run = (animation, value, from, until) => {
    animation.onStart(animation, value, from, previous);
    previous = animation;
    let finished = false;
    for (let now = from; now <= until && !finished; now += 8) finished = animation.onFrame(animation, now);
    return finished;
  };
  run(withSmoothSpring(300), 0, 0, 120);
  const { current, velocity } = previous;
  near(velocity, 1258.4, 0.1);

  const back = withSmoothSpring(0);
  back.onStart(back, current, 120, previous);
  assert.equal(back.velocity, velocity);
  back.onFrame(back, 128);
  assert.ok(back.current > current, 'still travelling outwards for a moment');
  near(back.current, springAt(presets.smooth, current, 0, velocity, 0.008).x, 1e-9);

  previous = undefined;
  assert.ok(run(withSmoothSpring(0, { velocity: 900 }), 0, 0, 3000), 'a throw from the target itself comes back');
  assert.equal(previous.current, 0);

  const pushed = withSmoothSpring(0, { spring: { response: 0.3, dampingRatio: 1, impulse: 8.773 } });
  pushed.onStart(pushed, 400, 0, { finished: true, velocity: 0 });
  near(pushed.velocity, -400 * 8.773, 1e-6, 'impulse from rest');
});

test('createSpringValue draws the initial value right away', async () => {
  const { createSpringValue } = await import('../skills/smooth-animation/core/web.js');
  const drawn = [];
  const value = createSpringValue(420, (x) => drawn.push(x));
  assert.deepEqual(drawn, [420]);
  assert.deepEqual(value.read(), { x: 420, v: 0 });
});

// ------------------------------------------------------------------ iOS values

const { ios } = await import('../skills/smooth-animation/core/ios.js');

test('rubber band matches UIScrollView offsets read in the simulator (874 pt view, after the 10 pt pan threshold)', () => {
  for (const [finger, shown] of [[100, 47], [300, 135], [600, 236.67]]) near(rubberBand(finger - 10, 874), shown, 0.17, `${finger} pt`);
});

test('iOS springs match the stiffness and damping read from UIKit', () => {
  const measured = {
    sheet: [333.333, 36.515], sheetFlick: [333.333, 29.212], alert: [522.35, 45.71], keyboard: [555.0265, 47.118],
    popoverIn: [331.901, 29.149], popoverOut: [283.973, 28.648], switchColorOn: [85.377, 18.48], switchColorOff: [246.74, 31.416], swipeRow: [100, 20],
  };
  for (const [name, [stiffness, damping]] of Object.entries(measured)) {
    const spring = core.toPhysical(ios[name]);
    near(spring.stiffness / stiffness, 1, 0.006, `${name} stiffness`);
    near(spring.damping / damping, 1, 0.006, `${name} damping`);
  }
});

test('the default UIKit spring (3, 1000, 500) is response 0.344 once clamped, and a crawl if it is not', () => {
  const raw = core.fromPhysical({ stiffness: 1000, damping: 500, mass: 3 });
  near(raw.response, 0.344, 0.0005);
  near(raw.dampingRatio, 4.56, 0.01);
  near(springAt(ios.sheet, 0, 1, 0, 0.506).x, 0.999, 0.0005);
  assert.ok(springAt(raw, 0, 1, 0, 0.506).x < 0.7);
});

test('pageTurn follows the integrator UIKit uses for paging', () => {
  let [x, v] = [402, 0];
  for (let i = 1; i <= 600; i++) {
    v = (v - x * 0.000284858) * 0.970815;
    x += v;
    if (i % 16 === 0) near(springAt(ios.pageTurn, 402, 0, 0, i / 960).x, x, 0.8); // 0.2% of the page
  }
});

test('decay: projection is Apple\'s formula, and the edge time is exact', () => {
  near(core.project(0, 1000), 499, 1e-9);
  near(core.decayAt(0, 1000, 60).x, core.project(0, 1000), 1);
  const t = core.decayTimeTo(-200, 2400, 0);
  near(core.decayAt(-200, 2400, t).x, 0, 1e-9);
  assert.equal(core.decayTimeTo(-2000, 1000, 0), Infinity);
  assert.equal(core.decayTimeTo(-200, -1000, 0), Infinity);
});

async function withClock(run) {
  const { createSpringValue } = await import('../skills/smooth-animation/core/web.js');
  const original = performance.now;
  let t = 50;
  const callbacks = new Set();
  performance.now = () => t * 1000;
  const ticker = { add: (f) => callbacks.add(f), remove: (f) => callbacks.delete(f) };
  const step = (seconds, dt = 0.001) => { for (let i = 0; i < Math.round(seconds / dt); i++) { t += dt; [...callbacks].forEach((f) => f()); } };
  try { run({ make: (x, options) => createSpringValue(x, () => {}, { viewport: () => 844, ticker, ...options }), step, busy: () => callbacks.size }); }
  finally { performance.now = original; }
}

test('a throw into the end hands its speed to the bounce, then rests on the limit', () => withClock(({ make, step, busy }) => {
  const list = make(-200, { min: -5000, max: 0 });
  list.fling(2400);
  let [previous, peak, worst] = [list.read(), 0, 0];
  for (let i = 0; i < 3000 && busy(); i++) {
    step(0.001);
    const now = list.read();
    worst = Math.max(worst, Math.abs(now.v - previous.v));
    peak = Math.max(peak, now.x);
    previous = now;
  }
  assert.ok(peak > 40 && peak < 80, `overshoot ${peak}`);
  assert.ok(worst < 60, `speed jumped by ${worst}`);
  assert.equal(list.x, 0);
}));

test('grab, drag past the limit, release and catch: no jumps', () => withClock(({ make, step }) => {
  const sheet = make(100, { min: 100, max: 600 });
  sheet.hold();
  sheet.drag(-260);
  near(sheet.x, 100 - rubberBand(260, 844), 1e-9);
  sheet.to(100, { fingerVelocity: -500 });
  near(sheet.read().v, -500 * core.rubberBandSlope(260, 844), 1e-6);
  step(0.1);
  const { x } = sheet.read();
  sheet.hold();
  sheet.drag(0);
  near(sheet.x, x, 1e-9);
}));

test('impulse is used from rest only', () => withClock(({ make, step }) => {
  const page = make(400);
  page.to(0, { spring: ios.push });
  near(page.read().v, -400 * 8.773, 1e-6);
  step(0.05);
  const { v } = page.read();
  page.to(400, { spring: ios.pop });
  near(page.read().v, v, 1e-6);
}));
