# Web

Copy `core/smooth.js`, `core/ios.js` and `core/web.js` (and `core/smooth.css` if needed) into the project. No dependencies.

| Situation | Use |
|---|---|
| Can be dragged, toggled, reversed | `createSpringValue` |
| Page push, alert, menu, zoom, sheet | `createSpringValue` from 0 to 1 with a row of `ios.js`, drawn as `ios-interactions.md` describes |
| Entrance, hover, one-shot | `smooth.css` |
| Same, but the main thread is busy | `springKeyframes` + `element.animate()` |
| Project already has Motion / GSAP / react-spring | Settings at the end of this file |

## Draggable surface (sheet, drawer, slider)

This is the full mechanism. Change the axis, limits and targets, keep the handovers.

```js
import { project } from './smooth.js';
import { ios } from './ios.js';
import { createSpringValue, createVelocityTracker } from './web.js';

const open = 0;
const closed = 420;
const speed = createVelocityTracker();
const y = createSpringValue(closed, (v) => {
  sheet.style.transform = `translate3d(0, ${v}px, 0)`;
}, { min: open, max: closed, viewport: () => innerHeight }); // the size of the screen, not of the sheet

let from = null; // where the finger was when the drag began

sheet.addEventListener('pointerdown', (e) => {
  sheet.setPointerCapture(e.pointerId);
  from = e.clientY;
  y.hold();                          // freeze where it is right now, even mid-flight
  speed.reset();
  speed.add(e.clientY);
});

sheet.addEventListener('pointermove', (e) => {
  if (from === null) return;
  speed.add(e.clientY);
  y.drag(e.clientY - from);          // 1:1 inside the limits, rubber band outside
});

const release = () => {
  if (from === null) return;
  from = null;
  const v = speed.read();
  const target = project(y.x, v, 0.99) > (open + closed) / 2 ? closed : open; // where the throw would end
  y.to(target, { fingerVelocity: v, spring: Math.abs(v) > 1008 ? ios.sheetFlick : ios.sheet });
};
sheet.addEventListener('pointerup', release);
sheet.addEventListener('pointercancel', release);

closeButton.addEventListener('click', () => y.to(closed, { spring: ios.sheet })); // mid-flight is fine
```

```css
.sheet { touch-action: none; will-change: transform; } /* without touch-action the browser takes the drag */
```

- A list that scrolls: `y.fling(v)` instead of `y.to(...)`. It coasts and bounces at `min` and `max`.
- With GSAP, pass `{ ticker: gsap.ticker }` so both run in one frame loop.
- **A tap belongs to the button that was touched.** If the button moves between touch and lift, the browser sends the click to something else or to nothing, so quick taps during a transition get lost. Remember the button on `pointerdown`, and on `pointerup` within about 45 px call its `click()` yourself if no click arrived.
- Use `touch-action: pan-y` for a horizontal carousel, so the page can still scroll.
- For 2D, use one value per axis, with the width as `d` for x and the height for y.
- For opacity or scale, pass `{ epsilon: 0.001 }`. The default of 0.1 is for pixels.
- `createSpringValue` jumps to the target when the user prefers reduced motion.

**React / Vue / Svelte:** create the value once (`useRef`, `onMounted`, `onMount`), write to the DOM node in `onChange`, call `stop()` on unmount. Do not put the number in component state: that renders 120 times a second.

## One number, many properties

Most iOS transitions are one spring value drawn as several properties, so they can never drift apart. An alert:

```js
let closing = false;
const alert = createSpringValue(0, (p) => {
  box.style.opacity = shade.style.opacity = Math.min(1, Math.max(0, p));
  if (!closing) box.style.transform = `scale(${1.2 - 0.2 * p})`; // iOS alerts leave with a fade only
}, { spring: ios.alert, epsilon: 0.001 });

const show = () => { closing = false; alert.to(1); };
const hide = () => { closing = true; alert.to(0, { onRest: () => { box.hidden = true; } }); };
```

A page push:

```js
const page = createSpringValue(0, (p) => {
  next.style.transform = `translateX(${(1 - p) * 100}%)`;
  previous.style.transform = `translateX(${-30 * p}%)`;
  dim.style.opacity = 0.1 * p;
}, { epsilon: 0.001 });
page.to(1, { spring: ios.push });
```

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
