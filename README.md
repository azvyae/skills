# skills

Open source [Agent Skills](https://agentskills.io) for Claude Code, Codex, OpenCode, Antigravity and any other agent that reads `SKILL.md`.

## Install

```bash
npx skills add azvyae/skills -g
```

Leave out `-g` to install into the current project only. To install by hand, copy a folder from `skills/` into `~/.agents/skills/` (and link it from `~/.claude/skills/` for Claude Code).

## smooth-animation

Motion that feels like an iPhone, in any language. It is two pieces of math:

- **The UIKit rubber band**, `offset = (1 - 1 / (c*x/d + 1)) * d` with `c = 0.55`. A hyperbola with a ceiling of one screen, not a logarithm.
- **Springs that keep their velocity**, `m*x'' = -k*x - b*x'`, solved exactly. Grab or reverse something mid-flight and its speed carries on, where a timed animation drops to zero.

```js
import { rubberBand, presets, startMotion, retarget, motionAt } from './smooth.js';

rubberBand(844, 844);                                    // 299.48: pull one full screen, move about a third
let motion = startMotion(presets.smooth, 0, 300, 0, 0);  // go to 300
motion = retarget(motion, 0, 0.12);                      // change your mind after 0.12 s
motionAt(motion, 0.12).v;                                // 1258: still moving at full speed
```

| For | Files |
|---|---|
| Web: CSS, vanilla JS, React, Vue, Svelte, Motion, GSAP, three.js | [`smooth.js`](skills/smooth-animation/core/smooth.js), [`web.js`](skills/smooth-animation/core/web.js), [`smooth.css`](skills/smooth-animation/core/smooth.css), [guide](skills/smooth-animation/references/web.md) |
| React Native | [`reanimated.js`](skills/smooth-animation/core/reanimated.js), [guide](skills/smooth-animation/references/react-native.md) |
| SwiftUI, UIKit | [`Smooth.swift`](skills/smooth-animation/core/Smooth.swift), [guide](skills/smooth-animation/references/apple.md) |
| Android, Jetpack Compose | [`Smooth.kt`](skills/smooth-animation/core/Smooth.kt), [guide](skills/smooth-animation/references/android.md) |
| After Effects, Remotion, Blender, Manim | [`after-effects.js`](skills/smooth-animation/core/after-effects.js), [`smooth.py`](skills/smooth-animation/core/smooth.py), [guide](skills/smooth-animation/references/motion-graphics.md) |
| Flutter, game engines, anything else | [guide](skills/smooth-animation/references/other-platforms.md) |

The files work without an agent too. Copy the one you need.

The idea and the numbers come from a video by [@justinbuilds.mov](https://www.tiktok.com/@justinbuilds.mov), who read them out of UIKitCore in iOS 27. [Sources](skills/smooth-animation/references/source.md) lists what is measured and what is derived. Not affiliated with Apple.

## Tests

```bash
npm test
```

Needs Node 22.15 or newer and Python 3. The tests reproduce every number in the video, compare the exact solution with a numerical integration, and check that the Python and After Effects versions agree with the JavaScript.

## License

[MIT](LICENSE)
