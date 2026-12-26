# Android

Compose and `SpringForce` use the same equation with mass 1, so only stiffness and damping ratio are needed: **157.91** and **1 / 0.85 / 0.7**. None of the built-in constants match (`Spring.StiffnessLow` is 200, `StiffnessVeryLow` 50).

Scrolling lists: keep the system's stretch overscroll. It is what Android users expect. Use the rubber band on surfaces you drag yourself.

## Compose

`Animatable.animateTo` starts from the current velocity unless told otherwise, in any direction. `animate*AsState` with the same spec does too.

```kotlin
private val smooth = spring<Float>(dampingRatio = 1f, stiffness = 157.91f)

@Composable
fun sheetOffset(open: Boolean): State<Float> =
    animateFloatAsState(if (open) 0f else 420f, animationSpec = smooth)
```

`tween()` is a timer: use it only for one-shots nobody can interrupt.

Draggable sheet, with `core/Smooth.kt` in the project:

```kotlin
@Composable
fun Sheet(viewport: Float, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    // viewport is d: the height of the screen in px, for example from BoxWithConstraints
    val bounds = remember(viewport) { SmoothBounds(min = 0.0, max = 420.0, viewport = viewport.toDouble()) }
    val y = remember { Animatable(420f) }
    val scope = rememberCoroutineScope()
    var raw by remember { mutableDoubleStateOf(0.0) }

    Box(
        modifier
            .offset { IntOffset(0, y.value.roundToInt()) }
            .draggable(
                orientation = Orientation.Vertical,
                startDragImmediately = y.isRunning, // catch it mid-flight
                state = rememberDraggableState { delta ->
                    raw += delta
                    scope.launch { y.snapTo(bounds.shown(raw).toFloat()) }
                },
                onDragStarted = {
                    raw = bounds.raw(y.value.toDouble())
                    y.stop()
                },
                onDragStopped = { fingerVelocity ->
                    val velocity = bounds.velocity(fingerVelocity.toDouble(), raw).toFloat()
                    val nearest = if (y.value > 210f) 420f else 0f
                    val target = if (abs(velocity) > 500f) (if (velocity > 0) 420f else 0f) else nearest
                    scope.launch { y.animateTo(target, smooth, initialVelocity = velocity) }
                },
            ),
    ) { content() }
}
```

Values here are pixels. Convert dp limits with `LocalDensity`, and scale the 500 px/s flick threshold with density.

## Views

`androidx.dynamicanimation`. Create one animation per property and keep it. Calling `animateToFinalPosition` again mid-flight keeps position and velocity.

```kotlin
val slide = SpringAnimation(sheet, DynamicAnimation.TRANSLATION_Y).apply {
    spring = SpringForce().setStiffness(157.91f).setDampingRatio(1f)
}
slide.animateToFinalPosition(0f)

// After a drag: cancel() on touch down, then on release
slide.setStartVelocity(velocity).animateToFinalPosition(target)
```

`ObjectAnimator` and `ViewPropertyAnimator` are timers.

If "Remove animations" is on (`Settings.Global.ANIMATOR_DURATION_SCALE` is 0), snap to the target.
