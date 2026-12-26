---
name: smooth-animation
description: iOS-grade motion for any language or tool. Has the UIKit rubber band, interruptible springs that keep their velocity, scroll momentum, and the measured springs and choreography of iOS page pushes, swipe back, zoom transitions, sheets, alerts, popovers, menus, swipe actions, switches and segmented controls. Tested code for CSS, JavaScript, React, React Native, SwiftUI/UIKit, Android/Compose, Flutter, canvas/three.js, After Effects, Remotion, Blender and Manim. Use whenever you write, review or fix motion - transitions, navigation between pages or screens, dialogs, modals, bottom sheets, drawers, menus, carousels, toggles, drag, swipe, scroll, easing, keyframes, motion graphics - or when the user says something should feel smooth, native or "like iOS", or that an animation feels janky, stiff, cheap or jumps when interrupted. Use it even for "a nice transition".
license: MIT
---

# Smooth animation

Three things make iPhone motion feel like holding something real:

1. **Pulling past a limit resists along a hyperbola.** Not a clamp, not a logarithm, not "drag at 30% speed".
2. **Things move on springs that keep their velocity.** Not a duration and a curve. When the target changes mid-flight, the new motion starts at the speed the old one had.
3. **Each interaction has its own choreography.** A page push moves both pages. An alert shrinks into place. A menu opens out of its button. The right spring on the wrong movement still looks foreign.

Copy the math from `core/` rather than retyping it: every file there is tested to give the same numbers.

**Building anything that appears, opens, closes or navigates? Read `references/ios-interactions.md` first.** It says for each iOS interaction what moves, from where, on which spring (`core/ios.js`), and how a release is judged. The short version:

| Interaction | What moves | Spring |
|---|---|---|
| Page push / pop | new page from 100%, old page to **-30%**, dim to 0.1. Starts at speed, not from rest | `push`, `pop` |
| Swipe back | both pages under the finger. Back if `progress + 0.35 * velocity > 0.5` | `popRelease` |
| Open a card or photo | the tile itself grows into the page, page behind shrinks 8.6% | `zoomIn`, `zoomOut` |
| Sheet | y only, no fade. A flick (1008 px/s) goes to the next stop | `sheet`, `sheetFlick` |
| Alert | scale **1.2 to 1** with fade. Leaves with fade only | `alert` |
| Menu, popover | grows out of the button it belongs to, and back into it | `menuIn`, `menuOut`, `popoverIn`, `popoverOut` |
| Carousel | 300 px/s turns the page, one page at most | `pageTurn` |
| Switch, segments | the thumb lifts under the finger, then travels | `switch...`, `segment...` |
| Press | dims at once, fades out slowly. No shrinking | |

## The math

**Rubber band.** `x` = how far the finger went past the limit, `d` = viewport size on that axis (height for vertical), `c` = 0.55.

```
offset = (1 - 1 / (c*x/d + 1)) * d
```

- At the edge, content follows at 55% of finger speed, then less and less.
- It can never pass `d`, one full screen. A log curve has no ceiling, which is why log versions feel wrong on a long pull.
- Inverse, for grabbing content already past the edge: `x = offset*d / (c*(d - offset))`
- Slope, for the speed at release: `c / (c*x/d + 1)^2`, the same as `c * (1 - offset/d)^2`

**Spring.** Damped harmonic motion, `x` measured from the target:

```
m*x'' = -k*x - b*x'        w = 2*pi/response     k = m*w^2     b = 2*zeta*m*w
```

Solve it exactly instead of adding up small steps, so 24, 60 and 120 fps all show the same motion. With `x0 = from - to`, `v0` = starting velocity, seconds everywhere:

```
zeta = 1:  x(t) = to + (x0 + (v0 + w*x0)*t) * e^(-w*t)
zeta < 1:  wd = w*sqrt(1 - zeta^2)
           x(t) = to + e^(-zeta*w*t) * (x0*cos(wd*t) + (v0 + zeta*w*x0)/wd * sin(wd*t))
```

**Scrolling on after a throw.** The velocity keeps 99.8% of itself every millisecond:

```
v(t) = v0 * 0.998^(1000*t)        it stops at x + v0/1000 * 0.998/0.002
```

**Presets.** One spring, three amounts of friction. `response` 0.5 s, `m` 1, `k` 157.91:

| Preset | zeta | b (damping) | bounce | Use for |
|---|---|---|---|---|
| smooth | 1.0 | 25.13 | 0 | The default. Sheets, navigation, layout, anything large |
| snappy | 0.85 | 21.36 | 0.15 | Toggles, chips, small controls |
| bouncy | 0.70 | 17.59 | 0.30 | Playful moments, a throw that lands |

Use these for your own motion, and `core/ios.js` when the interaction has an iOS counterpart: system transitions are faster (response 0.275 to 0.4). Need it faster or slower? Change `response` and keep zeta.

**Bounce rewards momentum.** Apple's rule: a tap has none, so it gets damping 1. A flick has some, so it may land with 0.8. Bounce on everything reads as a toy.

## The mechanism

A value that can be touched is always in one of two states: following the finger, or on a spring. Smoothness lives in the handovers.

```mermaid
stateDiagram-v2
    [*] --> Spring
    Spring --> Finger: grab (raw = inverse of what is shown)
    Finger --> Finger: move (1 to 1 inside, rubber band outside)
    Finger --> Spring: release (velocity x slope)
    Spring --> Spring: new target (keep position and velocity)
```

1. **Grab.** Read where the value is *now*, mid-flight included, and freeze it there. If it is past a limit, convert it to a finger position with the inverse. Otherwise the content jumps under the finger.
2. **Move.** Keep the raw finger position. Show `boundedPosition(raw)`. No animation or easing between finger and content.
3. **Release.** Take the finger speed over the last 100 ms. If past a limit, multiply it by the slope, because the content was moving slower than the finger. Start the spring from the shown position at that speed. Pick the target nearest to where the throw would *end* (`project`), not nearest to the finger.
4. **Retarget.** Position and velocity at this instant become the new start. The velocity graph stays connected. This is the step timers get wrong: a 0.35 s ease grabbed at 0.12 s drops from 4.08 units/s to 0 in one frame, a spring goes 4.19 to 4.19.
5. **Rest.** Stop when `hypot(x - to, v/w)` is under 0.1 px (about 0.001 for opacity or scale). Testing distance alone stops a bouncy spring as it crosses the target.

## Pick your platform

Read the one reference that matches before writing code.

| Building with | Read | Math file |
|---|---|---|
| CSS, vanilla JS, React, Vue, Svelte, Motion, GSAP, react-spring, canvas, three.js | `references/web.md` | `core/smooth.js`, `core/ios.js`, `core/web.js`, `core/smooth.css` |
| React Native, Expo | `references/react-native.md` | `core/smooth.js`, `core/ios.js`, `core/reanimated.js` |
| SwiftUI, UIKit, AppKit | `references/apple.md` | `core/Smooth.swift` |
| Jetpack Compose, Android Views | `references/android.md` | `core/Smooth.kt` |
| After Effects, Remotion, Blender, Manim, any rendered video | `references/motion-graphics.md` | `core/after-effects.js`, `core/smooth.js`, `core/smooth.py` |
| Flutter, game engines, any other language | `references/other-platforms.md` | port from `core/smooth.js` |

If the platform has a spring that takes these parameters and keeps velocity, use it: it runs on the right thread. Several look right and do not keep velocity:

| Looks fine | What it really does |
|---|---|
| CSS `transition` / `@keyframes`, GSAP tweens, `withTiming` | New target restarts from speed 0 |
| Reanimated `withSpring` | Sets the speed to 0 when it points away from the new target, so reversals stop dead |
| React Native `Animated.spring` with `useNativeDriver: true` | JavaScript never learns the native speed, so an interruption starts from the configured one |
| Motion with `duration` + `bounce` | Always starts from rest. Use `stiffness` / `damping` |
| "The iOS spring" 1000 / 500 / 3 from the web | Overdamped. iOS and React Native clamp it, other libraries crawl for seconds. Use response 0.344, zeta 1 |

## Rules of taste

- **Match what people already know.** They spend most of their time in other apps, so yours should move like those (Jakob's law). If the system already scrolls and bounces (iOS scroll views, Safari, Android's stretch), leave it alone. Use this math on the surfaces you build yourself: sheets, drawers, carousels, sliders, canvases, maps.
- **A timer is fine when nobody can touch it.** One-shot entrances and fades may use the spring as a fixed curve (`core/smooth.css`). Anything draggable, toggleable or reversible needs a live spring.
- **Animate transform and opacity,** not layout properties, or the math will be right and the frames will still drop.
- **Respect reduced motion.** Jump or cross-fade when the system asks for it. Following a finger stays on: the user is moving it.

## Check the result

Assert these before calling it done. They catch a wrong unit, axis or sign right away:

- `rubberBand(844, 844)` = 299.48, and `rubberBand(16880, 844)` = 773.67
- smooth, 0 to 1 from rest: at t = 0.12 s, x = 0.445 and v = 4.19
- Retarget to 0 at that moment: v is still 4.19 on the next line, and x keeps rising for a moment before it turns

Then try it by hand: drag past the limit, let go, grab it while it returns, throw it the other way. Tap "back" while the page is still arriving. There should be no jump, no dead stop and no ignored tap.

Where the numbers come from, and what is measured versus derived: `references/source.md`.
