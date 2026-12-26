# Motion graphics and rendered video

Nobody touches a video, so why keep velocity? Because a camera or object that changes its mind mid-move is where easy-ease looks fake: it stops, then leaves again. Script the *targets* and let the spring connect them.

A timeline is a list of moments when the target changes. The first entry is the starting value:

```js
const events = [
  { at: 0, to: 0 },
  { at: 1.0, to: 300 },
  { at: 1.2, to: 100, spring: presets.bouncy }, // interrupts the first move, no stop
];
const { x, v } = timelineAt(events, frame / fps);
```

`timelineAt` depends only on time, so scrubbing, out-of-order and multi-machine rendering all agree. `v` is there for motion blur, stretch or lean.

- A move lasts about 0.75 s with `smooth`. For slower film pacing raise `response` to 0.8 - 1.2, keep zeta.
- Offset related elements by 2 - 4 frames each, all with the same spring.
- For something that strains against a limit, feed the pull through `rubberBand(x, d)`, then release it with a spring.

## After Effects

Paste `core/after-effects.js` as an expression on Position, Scale, Rotation, Opacity or a slider, with the JavaScript engine (File > Project Settings > Expressions). Each keyframe then means "the target changes to this value now", so set keyframes where a move should *start*. Interpolation between keyframes is ignored. Change `response` and `dampingRatio` at the top.

## Remotion

```jsx
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { timelineAt, presets } from './smooth';

const { fps } = useVideoConfig();
const { x } = timelineAt(events, useCurrentFrame() / fps);
return <div style={{ transform: `translateX(${x}px)` }} />;
```

For a single move from rest, Remotion's own `spring({ frame, fps, config: { stiffness: 157.91, damping: 25.13, mass: 1 } })` gives identical numbers. It cannot be interrupted, which is when to use `timelineAt`. CSS transitions do not render in Remotion.

## Blender

```python
import sys
import bpy
sys.path.append("/path/to/smooth-animation/core")
from smooth import timeline_at, BOUNCY

scene, obj = bpy.context.scene, bpy.context.object
fps = scene.render.fps / scene.render.fps_base
events = [(0, 0.0), (1.0, 3.0), (1.2, 1.0, BOUNCY)]
for frame in range(scene.frame_start, scene.frame_end + 1):
    obj.location.x = timeline_at(events, (frame - scene.frame_start) / fps)[0]
    obj.keyframe_insert("location", index=0, frame=frame)
```

One key per frame, so the interpolation mode does not matter.

## Manim

```python
from smooth import SMOOTH, spring_at, timeline_at

# One move
self.play(dot.animate.shift(RIGHT * 3), run_time=0.76, rate_func=lambda p: spring_at(SMOOTH, 0, 1, 0, p * 0.76)[0])

# Interrupted moves
clock = ValueTracker(0)
dot.add_updater(lambda m: m.set_x(timeline_at(events, clock.get_value())[0]))
self.play(clock.animate.set_value(3), run_time=3, rate_func=linear)
```

## Anything else

If the tool runs a script per frame, call `timelineAt(events, frame / fps)`. If it only takes keyframes (Lottie, DaVinci, Premiere), write one keyframe per frame from the same call.
