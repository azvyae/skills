# SwiftUI, UIKit, AppKit

The system already does most of this. Use it first, and add `core/Smooth.swift` only for custom drags and render loops.

| Need | Use |
|---|---|
| Scrolling with a bounce | `ScrollView`, `UIScrollView`. Already the exact rubber band |
| State change in SwiftUI | `withAnimation(.smooth)`, `.snappy`, `.bouncy`. Interrupting keeps velocity |
| Another speed | `.spring(response: 0.4, dampingFraction: 1)` or `.smooth(duration: 0.4)` |
| Custom drag with limits | `SmoothBounds` + `SmoothValue` below |
| UIKit, iOS 17 | `UIView.animate(springDuration: 0.5, bounce: 0, initialSpringVelocity: ...)` |
| UIKit, older | `UISpringTimingParameters(mass: 1, stiffness: 157.91, damping: 25.13, initialVelocity: ...)` with `UIViewPropertyAnimator` |

Pushes, zooms, sheets, alerts and menus: use the real ones. When you must draw your own, take what moves and which spring from `ios-interactions.md`, for example `.spring(response: 0.275, dampingFraction: 1)` for an alert.

`easeInOut` and `linear` are timers: keep them for things like a progress bar. UIKit's initial velocity is relative: points per second divided by the distance still to travel (`target - current`), so guard against a distance of 0.

## Custom draggable value (SwiftUI, iOS 17)

A SwiftUI `@State` value holds the *target* during an animation, not what is on screen, so grabbing mid-flight makes content jump. Own the value instead:

```swift
import QuartzCore
import SwiftUI

@MainActor @Observable
final class SmoothValue {
    private(set) var x: Double
    @ObservationIgnored private var motion: SmoothMotion
    @ObservationIgnored private var link: CADisplayLink?

    init(_ x: Double) {
        self.x = x
        motion = SmoothMotion(from: x, to: x, now: 0)
    }

    /// Follow the finger, no animation.
    func set(_ value: Double) {
        link?.invalidate()
        link = nil
        x = value
        motion = SmoothMotion(from: value, to: value, now: 0)
    }

    /// Spring to a target. Without a velocity it continues at its current speed.
    func spring(to target: Double, velocity: Double? = nil, with spring: SmoothSpring = .smooth) {
        let now = CACurrentMediaTime()
        let state = motion.at(now)
        motion = SmoothMotion(spring: spring, from: state.x, to: target, velocity: velocity ?? state.v, now: now)
        guard link == nil else { return }
        let link = CADisplayLink(target: self, selector: #selector(tick))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    @objc private func tick(_ link: CADisplayLink) {
        if motion.isAtRest(link.targetTimestamp) {
            set(motion.to)
        } else {
            x = motion.at(link.targetTimestamp).x
        }
    }
}

struct Sheet<Content: View>: View {
    let viewport: Double // d: the height of the screen, from GeometryReader
    @ViewBuilder var content: Content

    @State private var y = SmoothValue(420)
    @State private var grabbed: Double?
    private var bounds: SmoothBounds { SmoothBounds(min: 0, max: 420, viewport: viewport) }

    var body: some View {
        content
            .offset(y: y.x)
            .gesture(
                DragGesture(coordinateSpace: .global) // local space moves with the sheet
                    .onChanged { drag in
                        let start = grabbed ?? bounds.raw(y.x) - drag.translation.height
                        grabbed = start
                        y.set(bounds.shown(start + drag.translation.height))
                    }
                    .onEnded { drag in
                        let raw = (grabbed ?? bounds.raw(y.x)) + drag.translation.height
                        let speed = bounds.velocity(drag.velocity.height, at: raw)
                        let nearest = y.x > 210 ? bounds.max : bounds.min
                        let target = abs(speed) > 500 ? (speed > 0 ? bounds.max : bounds.min) : nearest
                        grabbed = nil
                        y.spring(to: target, velocity: speed)
                    }
            )
    }
}
```

- 120 Hz on iPhone needs `CADisableMinimumFrameDurationOnPhone` = `YES` in Info.plist.
- If `accessibilityReduceMotion` is on, call `set(target)` instead of `spring(to:)`.
- On macOS 14, create the link with `view.displayLink(target:selector:)`: `CADisplayLink` has no public initializer there.
- In UIKit use the same `SmoothValue` without `@Observable`, set `view.transform` in `tick`, and read `UIPanGestureRecognizer.velocity(in: superview)`.
