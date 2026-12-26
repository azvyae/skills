// smooth-animation core for Kotlin. Same functions and numbers as smooth.js.
// Time in seconds, velocity in units per second.
// In Compose use spring(dampingRatio, stiffness) for the spring. This file is for the rubber band
// and for Canvas / OpenGL / game loops that have no Compose animation clock.
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.withSign

data class SpringState(val x: Double, val v: Double)

data class SmoothSpring(val response: Double = 0.5, val dampingRatio: Double = 1.0) {
    /** For Compose spring() and SpringForce, which both assume mass 1. */
    val stiffness: Double get() = (2 * PI / response).pow(2)

    /** Exact position and velocity [t] seconds after leaving [from] at [velocity], heading to [to]. */
    fun at(from: Double, to: Double, velocity: Double, t: Double): SpringState {
        val w = 2 * PI / response
        val z = dampingRatio
        val x0 = from - to
        if (t <= 0) return SpringState(from, velocity)
        if (abs(z - 1) < 1e-6) {
            val c = velocity + w * x0
            val e = exp(-w * t)
            return SpringState(to + (x0 + c * t) * e, (velocity - w * c * t) * e)
        }
        if (z < 1) {
            val wd = w * sqrt(1 - z * z)
            val e = exp(-z * w * t)
            val s = (velocity + z * w * x0) / wd
            return SpringState(
                to + e * (x0 * cos(wd * t) + s * sin(wd * t)),
                e * (velocity * cos(wd * t) - (x0 * wd + z * w * s) * sin(wd * t)),
            )
        }
        val root = w * sqrt(z * z - 1)
        val slow = -z * w + root
        val fast = -z * w - root
        val b = (slow * x0 - velocity) / (slow - fast)
        val ea = (x0 - b) * exp(slow * t)
        val eb = b * exp(fast * t)
        return SpringState(to + ea + eb, slow * ea + fast * eb)
    }

    companion object {
        val Smooth = SmoothSpring(dampingRatio = 1.0)
        val Snappy = SmoothSpring(dampingRatio = 0.85)
        val Bouncy = SmoothSpring(dampingRatio = 0.7)
    }
}

/** A spring in flight. Retarget it at any time: position and velocity carry over. */
data class SmoothMotion(
    val spring: SmoothSpring,
    val from: Double,
    val to: Double,
    val velocity: Double,
    val startedAt: Double,
) {
    fun at(now: Double) = spring.at(from, to, velocity, now - startedAt)

    fun retarget(target: Double, now: Double): SmoothMotion {
        val state = at(now)
        return copy(from = state.x, to = target, velocity = state.v, startedAt = now)
    }

    /** True once the motion stays within [epsilon] of its target for good. */
    fun isAtRest(now: Double, epsilon: Double = 0.1): Boolean {
        val state = at(now)
        return hypot(state.x - to, state.v * spring.response / (2 * PI)) < epsilon
    }
}

/** UIKit's rubber band. [x] is the finger distance past the edge, [d] the viewport size on that axis. */
fun rubberBand(x: Double, d: Double, c: Double = 0.55): Double =
    if (abs(d) < Math.ulp(1.0)) 0.0 else ((1 - 1 / (c * abs(x) / d + 1)) * d).withSign(x)

/** The finger distance that shows as [offset]. */
fun rubberBandInverse(offset: Double, d: Double, c: Double = 0.55): Double {
    if (abs(d) < Math.ulp(1.0)) return 0.0
    val shown = min(abs(offset), d * 0.999)
    return (shown * d / (c * (d - shown))).withSign(offset)
}

/** Content speed / finger speed at finger distance [x]. */
fun rubberBandSlope(x: Double, d: Double, c: Double = 0.55): Double =
    if (abs(d) < Math.ulp(1.0)) 0.0 else c / (c * abs(x) / d + 1).pow(2)

/** Position and velocity [t] seconds after a throw, slowing like UIScrollView. */
fun decay(from: Double, velocity: Double, t: Double, rate: Double = 0.998): SpringState {
    val k = -1000 * ln(rate)
    val left = exp(-k * max(0.0, t))
    return SpringState(from + velocity / k * (1 - left), velocity * left)
}

/** Where a throw would come to rest. Pick the snap point nearest to this. */
fun project(from: Double, velocity: Double, rate: Double = 0.998): Double =
    from + velocity / 1000 * rate / (1 - rate)

/** The limits of something draggable, e.g. a sheet between two heights. [viewport] is the size on that axis. */
data class SmoothBounds(val min: Double, val max: Double, val viewport: Double) {
    /** Finger position -> shown position: 1:1 inside the limits, rubber band outside. */
    fun shown(raw: Double): Double {
        val edge = raw.coerceIn(min, max)
        return edge + rubberBand(raw - edge, viewport)
    }

    /** Shown position -> finger position. Use it when content is grabbed while past a limit. */
    fun raw(shown: Double): Double {
        val edge = shown.coerceIn(min, max)
        return edge + rubberBandInverse(shown - edge, viewport)
    }

    /** Finger velocity -> shown velocity. */
    fun velocity(velocity: Double, raw: Double): Double {
        val past = raw - raw.coerceIn(min, max)
        return if (past == 0.0) velocity else velocity * rubberBandSlope(past, viewport)
    }
}
