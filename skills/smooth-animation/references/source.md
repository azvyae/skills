# Where the numbers come from

This file is about the rubber band and the SwiftUI presets. For pages, sheets, alerts, menus, scrolling and controls, the sources are listed at the end of `ios-interactions.md`.

The method comes from a video by **@justinbuilds.mov** on TikTok, "why does iOS feel so nice to use". The video pulls the iOS 27.0 (24A446, iPhone17,3) dyld shared cache with `ipsw` and disassembles UIKitCore. This part of the skill is based on what the video shows. The disassembly was not repeated here, but two other projects read the same 0.55 and the same curve from running iOS 26.2 and iOS 27 simulators.

## Shown in the video

| Fact | Evidence on screen |
|---|---|
| `offset = (1 - 1/(c*x/d + 1)) * d` | `__UIScrollViewRubberBandOffsetWithoutDecorationForOffset`: `fsub, fdiv, fmul, fadd 1, fdiv, fsub, fmul` |
| `c = 0.55` | `_UIScrollViewRubberBandCoefficient`, `TouchRubberBandingCoefficient` |
| Not logarithmic. The ceiling is `d` | At 20 screens of pull on 844 pt: 773.7, where a fitted log curve gives 1005 |
| `d` near 0 is guarded | `fabs(d)` compared with `0x3cb0000000000000`, which is the double epsilon |
| Springs: `m*x'' = -k*x - b*x'` | Velocity at the grab: 4.19 to 4.19. A 0.35 s timer: 4.08 to 0 |
| `.smooth` / `.snappy` / `.bouncy` have zeta 1.0 / 0.85 / 0.70 | response 0.5 s, k 157.9, m 1 |
| Match what people already know | Jakob's law, Jakob Nielsen, 2000 |

The tests in the repository reproduce every one of these numbers.

## Derived here

These follow from the formulas above and are not claims about Apple's code: the inverse and slope of the rubber band, carrying the scaled velocity over at release, the energy test for rest, `timelineAt`, and the `linear()` easings.

## Choices, not math

The 100 ms velocity window, the rest distance of 0.1 px, and the reduced-motion behaviour. Tune them freely.

## Checked against library sources (December 2026)

Motion 15.0.3 (`motion-dom`) and Remotion 4.0.551 were run and match to rounding error. Read in source: Reanimated 4.9.0, React Native 0.89.1, androidx Compose and `SpringForce`, Flutter stable, react-spring.
