# Flutter, game engines, other languages

## Flutter

`SpringDescription.withDurationAndBounce` is the same spring, and `SpringSimulation` takes a starting velocity:

```dart
final smooth = SpringDescription.withDurationAndBounce(
  duration: const Duration(milliseconds: 500), bounce: 0); // snappy 0.15, bouncy 0.3

// controller = AnimationController.unbounded(vsync: this)
void moveTo(double target, {double? velocity}) => controller.animateWith(
  SpringSimulation(smooth, controller.value, target, velocity ?? controller.velocity));
```

Set `controller.value` directly while dragging. `Curves.*` and `animateTo(duration:)` are timers.

`BouncingScrollPhysics` already has this rubber band in slope form with 0.52 instead of 0.55. For the exact iOS number:

```dart
class IosPhysics extends BouncingScrollPhysics {
  const IosPhysics({super.parent});
  @override
  IosPhysics applyTo(ScrollPhysics? ancestor) => IosPhysics(parent: buildParent(ancestor));
  @override
  double frictionFactor(double overscrollFraction) => 0.55 * math.pow(1 - overscrollFraction, 2);
}
```

Keep the platform's default physics on Android.

## Game loops (Unity, Godot, Unreal, custom)

Step the exact solution with the frame's `dt`. Feeding each result back in is not an approximation: two steps of 8 ms equal one of 16 ms.

```
state = springAt(spring, state.x, target, state.v, dt)
```

Change `target` whenever you like, since `state.v` carries over. Avoid `lerp(x, target, 0.1)` per frame: its speed depends on the frame rate and it has no velocity.

## Porting to another language

Port `springAt`, `rubberBand` and `rubberBandInverse` from `core/smooth.js`. The rest follows from them. Then check these values (from 20 to 300, starting velocity -750, units and seconds):

| response | zeta | t | x | v |
|---|---|---|---|---|
| 0.5 | 1 | 0.12 | 124.6319 | 1258.847 |
| 0.5 | 1 | 0.35 | 278.1814 | 221.681 |
| 0.5 | 0.85 | 0.12 | 133.6508 | 1416.325 |
| 0.5 | 0.85 | 0.35 | 294.6495 | 149.939 |
| 0.5 | 0.7 | 0.12 | 144.1073 | 1611.184 |
| 0.5 | 0.7 | 0.35 | 312.8742 | 34.676 |
| 0.8 | 1.7 | 0.12 | 47.7221 | 563.611 |
| 0.8 | 1.7 | 0.35 | 157.7403 | 363.065 |

| call | result |
|---|---|
| `rubberBand(445, 844)` | 189.7304 |
| `rubberBand(-844, 844)` | -299.4839 |
| `rubberBandInverse(299.4839, 844)` | 844 |
| `rubberBandSlope(445, 844)` | 0.33052 |

Common mistakes: milliseconds in one place and seconds in another, velocity measured from the finger instead of the content while past a limit, and `d` taken from the element instead of the viewport.
