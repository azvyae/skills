// smooth-animation core for Swift. Same functions and numbers as smooth.js.
// Time in seconds, velocity in points per second.
// In SwiftUI use .smooth / .snappy / .bouncy for the spring. This file is for the rubber band,
// for UIKit / Metal / SpriteKit loops, and for iOS versions without the Spring struct (before 17).
import Foundation

public struct SmoothSpring: Sendable {
    public var response: Double
    public var dampingRatio: Double

    public init(response: Double = 0.5, dampingRatio: Double = 1) {
        self.response = response
        self.dampingRatio = dampingRatio
    }

    public static let smooth = SmoothSpring(dampingRatio: 1)
    public static let snappy = SmoothSpring(dampingRatio: 0.85)
    public static let bouncy = SmoothSpring(dampingRatio: 0.7)

    /// For UISpringTimingParameters and CASpringAnimation, with mass 1.
    public var stiffness: Double { pow(2 * .pi / response, 2) }
    public var damping: Double { 4 * .pi * dampingRatio / response }

    /// Exact position and velocity `t` seconds after leaving `from` at `velocity`, heading to `to`.
    public func at(from: Double, to: Double, velocity: Double, t: Double) -> (x: Double, v: Double) {
        let w = 2 * Double.pi / response
        let z = dampingRatio
        let x0 = from - to
        if t <= 0 { return (from, velocity) }
        if abs(z - 1) < 1e-6 {
            let c = velocity + w * x0
            let e = exp(-w * t)
            return (to + (x0 + c * t) * e, (velocity - w * c * t) * e)
        }
        if z < 1 {
            let wd = w * (1 - z * z).squareRoot()
            let e = exp(-z * w * t)
            let co = cos(wd * t)
            let si = sin(wd * t)
            let s = (velocity + z * w * x0) / wd
            let x = to + e * (x0 * co + s * si)
            let v = e * (velocity * co - (x0 * wd + z * w * s) * si)
            return (x, v)
        }
        let root = w * (z * z - 1).squareRoot()
        let slow = -z * w + root
        let fast = -z * w - root
        let b = (slow * x0 - velocity) / (slow - fast)
        let ea = (x0 - b) * exp(slow * t)
        let eb = b * exp(fast * t)
        return (to + ea + eb, slow * ea + fast * eb)
    }
}

/// A spring in flight. Retarget it at any time: position and velocity carry over.
public struct SmoothMotion: Sendable {
    public var spring: SmoothSpring
    public private(set) var from: Double
    public private(set) var velocity: Double
    public private(set) var to: Double
    public private(set) var startedAt: Double

    public init(spring: SmoothSpring = .smooth, from: Double, to: Double, velocity: Double = 0, now: Double) {
        self.spring = spring
        self.from = from
        self.to = to
        self.velocity = velocity
        self.startedAt = now
    }

    public func at(_ now: Double) -> (x: Double, v: Double) {
        spring.at(from: from, to: to, velocity: velocity, t: now - startedAt)
    }

    public mutating func retarget(to target: Double, now: Double) {
        let state = at(now)
        self = SmoothMotion(spring: spring, from: state.x, to: target, velocity: state.v, now: now)
    }

    /// True once the motion stays within `epsilon` of its target for good.
    public func isAtRest(_ now: Double, epsilon: Double = 0.1) -> Bool {
        let state = at(now)
        return hypot(state.x - to, state.v * spring.response / (2 * .pi)) < epsilon
    }
}

/// UIKit's rubber band. `x` is the finger distance past the edge, `d` the viewport size on that axis.
public func rubberBand(_ x: Double, d: Double, c: Double = 0.55) -> Double {
    if abs(d) < Double.ulpOfOne { return 0 }
    let offset = (1 - 1 / (c * abs(x) / d + 1)) * d
    return x < 0 ? -offset : offset
}

/// The finger distance that shows as `offset`.
public func rubberBandInverse(_ offset: Double, d: Double, c: Double = 0.55) -> Double {
    if abs(d) < Double.ulpOfOne { return 0 }
    let shown = min(abs(offset), d * 0.999)
    let x = shown * d / (c * (d - shown))
    return offset < 0 ? -x : x
}

/// Content speed / finger speed at finger distance `x`.
public func rubberBandSlope(_ x: Double, d: Double, c: Double = 0.55) -> Double {
    if abs(d) < Double.ulpOfOne { return 0 }
    return c / pow(c * abs(x) / d + 1, 2)
}

/// Position and velocity `t` seconds after a throw. `rate` is a UIScrollView.DecelerationRate raw value.
public func decay(from: Double, velocity: Double, t: Double, rate: Double = 0.998) -> (x: Double, v: Double) {
    let k = -1000 * log(rate)
    let left = exp(-k * max(0, t))
    return (from + velocity / k * (1 - left), velocity * left)
}

/// Where a throw would come to rest. Pick the snap point nearest to this.
public func project(from: Double, velocity: Double, rate: Double = 0.998) -> Double {
    from + velocity / 1000 * rate / (1 - rate)
}

/// The limits of something draggable, e.g. a sheet between two heights. `viewport` is the size on that axis.
public struct SmoothBounds: Sendable {
    public var min: Double
    public var max: Double
    public var viewport: Double

    public init(min: Double, max: Double, viewport: Double) {
        self.min = min
        self.max = max
        self.viewport = viewport
    }

    /// Finger position -> shown position: 1:1 inside the limits, rubber band outside.
    public func shown(_ raw: Double) -> Double {
        let edge = Swift.min(Swift.max(raw, min), max)
        return edge + rubberBand(raw - edge, d: viewport)
    }

    /// Shown position -> finger position. Use it when content is grabbed while past a limit.
    public func raw(_ shown: Double) -> Double {
        let edge = Swift.min(Swift.max(shown, min), max)
        return edge + rubberBandInverse(shown - edge, d: viewport)
    }

    /// Finger velocity -> shown velocity.
    public func velocity(_ velocity: Double, at raw: Double) -> Double {
        let past = raw - Swift.min(Swift.max(raw, min), max)
        return past == 0 ? velocity : velocity * rubberBandSlope(past, d: viewport)
    }
}
