# Web

Copy `core/smooth.js` and `core/web.js` (and `core/smooth.css` if needed) into the project. No dependencies.

| Situation | Use |
|---|---|
| Can be dragged, toggled, reversed | `createSpringValue` |
| Entrance, hover, one-shot | `smooth.css` |
| Same, but the main thread is busy | `springKeyframes` + `element.animate()` |
| Project already has Motion / GSAP / react-spring | Settings at the end of this file |

## Draggable surface (sheet, drawer, slider)

This is the full mechanism. Change the axis, limits and targets, keep the four handovers.

```js
import { boundedPosition, unboundedPosition, boundedVelocity } from './smooth.js';
import { createSpringValue, createVelocityTracker } from './web.js';

const min = 0;                       // open
const max = 420;                     // closed
const viewport = () => innerHeight;  // d: the size of the screen on this axis, not of the element
const speed = createVelocityTracker();
const y = createSpringValue(max, (v) => {
  sheet.style.transform = `translate3d(0, ${v}px, 0)`;
});

let raw = 0;    // finger position, never limited
let offset = 0; // finger to content

sheet.addEventListener('pointerdown', (e) => {
  sheet.setPointerCapture(e.pointerId);
  const { x } = y.read();            // where it is right now, even mid-flight
  y.set(x);
  raw = unboundedPosition(x, min, max, viewport());
  offset = raw - e.clientY;
  speed.reset();
  speed.add(raw);
});

sheet.addEventListener('pointermove', (e) => {
  if (!sheet.hasPointerCapture(e.pointerId)) return;
  raw = e.clientY + offset;
  speed.add(raw);
  y.set(boundedPosition(raw, min, max, viewport()));
});

const release = () => {
  const v = boundedVelocity(speed.read(), raw, min, max, viewport());
  const nearest = y.read().x > (min + max) / 2 ? max : min;
  const target = Math.abs(v) > 500 ? (v > 0 ? max : min) : nearest; // a flick wins over position
  y.to(target, { velocity: v });
};
sheet.addEventListener('pointerup', release);
sheet.addEventListener('pointercancel', release);

closeButton.addEventListener('click', () => y.to(max)); // mid-flight is fine: it keeps its speed
```

```css
.sheet { touch-action: none; will-change: transform; } /* without touch-action the browser takes the drag */
```

- Use `touch-action: pan-y` for a horizontal carousel, so the page can still scroll.
- For 2D, use one value per axis, with the width as `d` for x and the height for y.
- For opacity or scale, pass `{ epsilon: 0.001 }`. The default of 0.1 is for pixels.
- `createSpringValue` jumps to the target when the user prefers reduced motion.

**React / Vue / Svelte:** create the value once (`useRef`, `onMounted`, `onMount`), write to the DOM node in `onChange`, call `stop()` on unmount. Do not put the number in component state: that renders 120 times a second.

## One-shot motion in CSS

```css
@import './smooth.css';
.card { transition: transform var(--spring-smooth-duration) var(--spring-smooth); }
```

The duration belongs to the curve. Changing only the duration changes the spring. For another spring, generate a pair:

```bash
node scripts/css-easing.mjs drawer 0.4 0.9   # name, response, damping ratio
```

A transition that reverses mid-way starts over from speed 0. That is acceptable on a hover, not on something being held.

## Off the main thread (WAAPI)

```js
import { startMotion, motionAt, retarget, presets } from './smooth.js';
import { springKeyframes } from './web.js';

let motion = startMotion(presets.smooth, 0, 0, 0, 0);
let animation;
function moveTo(target) {
  motion = retarget(motion, target, performance.now() / 1000); // position and velocity from math, no layout read
  const { keyframes, options } = springKeyframes(motion, (x) => ({ transform: `translateX(${x}px)` }));
  animation?.cancel();
  animation = el.animate(keyframes, options);
}
```

## Canvas, WebGL, three.js

Ask for the position at the frame's time. Never do `x += (target - x) * 0.1` per frame: it runs twice as fast at 120 Hz and forgets its velocity.

```js
let motion = startMotion(presets.smooth, 0, 0, 0, 0);
renderer.setAnimationLoop((ms) => {
  mesh.position.x = motionAt(motion, ms / 1000).x;
  renderer.render(scene, camera);
});
onclick = () => { motion = retarget(motion, 3, performance.now() / 1000); };
```

## Libraries

| Library | Same spring | Keeps velocity when interrupted |
|---|---|---|
| Motion (Framer Motion) | `{ type: 'spring', stiffness: 157.91, damping: 25.13, mass: 1 }` | Yes. `duration` + `bounce` does not. `visualDuration: 0.4167` gives the same spring (it is response / 1.2) |
| react-spring | `config: { tension: 157.91, friction: 25.13, mass: 1 }` | Yes. Its velocity is in px per **ms** |
| GSAP | `ease: (p) => springAt(presets.smooth, 0, 1, 0, p * 0.761).x, duration: 0.761` | No. For interactive values, drive `createSpringValue` or `gsap.ticker` with `motionAt` |

Damping for snappy is 21.36, for bouncy 17.59.

Motion's `dragElastic` is a straight percentage, not the rubber band. For the real curve, handle `onPan` and set a motion value to `boundedPosition(...)`, then `animate(value, target, { type: 'spring', velocity, ... })`.
