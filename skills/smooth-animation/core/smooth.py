"""smooth-animation core for Python: Blender, Manim, or any script that renders frames.

Same functions and numbers as smooth.js. Time in seconds, velocity in units per second.
"""

from dataclasses import dataclass
from math import copysign, cos, exp, hypot, log, pi, sin, sqrt
from sys import float_info


@dataclass(frozen=True)
class Spring:
    response: float = 0.5
    damping_ratio: float = 1.0


SMOOTH = Spring(0.5, 1.0)
SNAPPY = Spring(0.5, 0.85)
BOUNCY = Spring(0.5, 0.7)


def rubber_band(x, d, c=0.55):
    """How far content moves when pulled `x` past the edge of a viewport of size `d`."""
    if abs(d) < float_info.epsilon:
        return 0.0
    return copysign((1 - 1 / (c * abs(x) / d + 1)) * d, x)


def rubber_band_inverse(offset, d, c=0.55):
    """The pull distance that shows as `offset`."""
    if abs(d) < float_info.epsilon:
        return 0.0
    shown = min(abs(offset), d * 0.999)
    return copysign(shown * d / (c * (d - shown)), offset)


def rubber_band_slope(x, d, c=0.55):
    """Content speed / finger speed at pull distance `x`."""
    if abs(d) < float_info.epsilon:
        return 0.0
    return c / (c * abs(x) / d + 1) ** 2


def spring_at(spring, start, to, velocity, t):
    """Exact (position, velocity) `t` seconds after leaving `start` at `velocity`."""
    w = 2 * pi / spring.response
    z = spring.damping_ratio
    x0 = start - to
    if t <= 0:
        return start, velocity
    if abs(z - 1) < 1e-6:
        c = velocity + w * x0
        e = exp(-w * t)
        return to + (x0 + c * t) * e, (velocity - w * c * t) * e
    if z < 1:
        wd = w * sqrt(1 - z * z)
        e = exp(-z * w * t)
        s = (velocity + z * w * x0) / wd
        x = to + e * (x0 * cos(wd * t) + s * sin(wd * t))
        v = e * (velocity * cos(wd * t) - (x0 * wd + z * w * s) * sin(wd * t))
        return x, v
    root = w * sqrt(z * z - 1)
    slow, fast = -z * w + root, -z * w - root
    b = (slow * x0 - velocity) / (slow - fast)
    a = x0 - b
    ea, eb = a * exp(slow * t), b * exp(fast * t)
    return to + ea + eb, slow * ea + fast * eb


def decay_at(start, velocity, t, rate=0.998):
    """(position, velocity) `t` seconds after a throw, slowing like UIScrollView."""
    k = -1000 * log(rate)
    left = exp(-k * max(0.0, t))
    return start + velocity / k * (1 - left), velocity * left


def project(start, velocity, rate=0.998):
    """Where a throw would come to rest."""
    return start + velocity / 1000 * rate / (1 - rate)


def timeline_at(events, t, spring=SMOOTH):
    """Scripted value at time `t`: (position, velocity).

    `events` is sorted by time: [(0, 0), (1, 300), (1.2, 100, BOUNCY)].
    The first is the starting value. Each later one changes the target, even mid-flight.
    """
    start_time, x = events[0][0], events[0][1]
    to, v, active = x, 0.0, spring
    for event in events[1:]:
        if event[0] > t:
            break
        x, v = spring_at(active, x, to, v, event[0] - start_time)
        start_time, to = event[0], event[1]
        active = event[2] if len(event) > 2 else spring
    return spring_at(active, x, to, v, t - start_time)


def is_at_rest(spring, x, v, to, epsilon=0.1):
    """True once the value stays within `epsilon` of `to` for good."""
    return hypot(x - to, v * spring.response / (2 * pi)) < epsilon
