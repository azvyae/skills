# How iOS moves, interaction by interaction

The springs are ready to use in `core/ios.js`. This file adds what a spring alone cannot say: which properties move, from where, what the finger does, and how a release is judged. Getting the spring right and the choreography wrong still looks foreign: an alert that *grows* in reads as web, because iOS alerts *shrink* in.

Values are for a phone about 402 points wide. One point is one CSS pixel. Sure = how well the number is known:

- **A** Apple says it (docs or WWDC)
- **M2** read from UIKit in the simulator by two independent projects
- **M1** read from UIKit in the simulator by one project
- **E** judged by eye, tune freely

Contents: [Rules](#rules-apple-gives) · [Fingers](#fingers) · [Scrolling](#scrolling) · [Pages](#moving-between-pages) · [Zoom](#zoom-from-a-tile) · [Sheets](#sheets) · [Alerts](#alerts) · [Popovers and menus](#popovers-menus-context-menus) · [Swipe actions](#swipe-actions) · [Controls](#switch-segmented-control-slider) · [Press](#press-feedback) · [Reduced motion](#reduced-motion) · [Sources](#sources)

## Rules Apple gives

From "Designing Fluid Interfaces" (WWDC18, 803), all **A**:

- **Respond on touch down.** Highlight at once. Confirm on lift. Sliding off cancels, sliding back re-arms.
- **Everything can be interrupted and redirected,** at any moment, including a page that is still arriving. Never ignore input "because a transition is running" (repeated in WWDC24, 10145).
- **1:1 under the finger,** from the point where it was grabbed, never from the center.
- **Start with damping 1.** Overshoot only rewards momentum: a tap opens Now Playing with 100% damping, a swipe closes it with 80%.
- **Aim at the projected point,** not the nearest one: `project(position, velocity)`.
- **Same path both ways.** What came from the right leaves to the right. What grew out of a button returns into it.
- Avoid the word duration. Use damping and response.

## Fingers

| What | Value | Sure |
|---|---|---|
| Travel before a drag begins, per axis. The content then starts from zero, it does not catch up | 10 pt | A, M1 |
| Swipe back: anywhere in the content since iOS 26, not only the edge | 30 pt before it starts | A, M1 |
| Long press | 500 ms, may drift 10 pt | A, M1 |
| Tap may wander | 45 pt, up to 1.5 s | M1 |
| Double tap | within 350 ms and 45 pt | M1 |
| A pressed button stays pressed outside its edge by | 70 pt (alert buttons: 0) | M1 |
| Pinch begins after | 8 pt | M1 |

Release velocity in UIKit is 0.2 x the newest sample + 0.8 x the one before, and it does not fade while the finger rests. On other platforms average the last 100 ms, so a finger that stopped releases at 0.

## Scrolling

| What | Value | Sure |
|---|---|---|
| Slowing down after a throw | velocity x 0.998 per ms. `.fast` is 0.99 | M1 |
| Where a throw ends | `from + v/1000 * 0.998/0.002`, about half the velocity in points | A |
| Past the edge | rubber band, c = 0.55, d = the scroll view's size, x counted after the 10 pt | M2 |
| Coming back from the edge | about 0.5 s, no overshoot. The exact curve is unknown: no single spring fits | M1 |
| A throw that hits the edge | the remaining speed goes into the bounce | M1 |
| Touching a moving list | stops it and is not a tap. Counts until 150 ms after it moved | M1 |
| Status bar tap | `1 - e^(-9.7t)`, about 1.6 s for any distance | M1 |

**Paging and carousels:** `ios.pageTurn`. A release at 300 px/s or more turns the page in that direction from anywhere, a slower one goes to the nearer page, and one gesture never moves more than one page. This is a threshold, not a projection (M1).

**Nested scroll views:** the direction is decided once, at 10 to 15 pt of travel, by the larger axis.

## Moving between pages

A push slides the new page over the old one. Both move.

| | New page | Old page | Dim on the old page |
|---|---|---|---|
| Push, `ios.push` | x from 100% to 0 | x from 0 to **-30%** | black, 0 to 0.1 |
| Pop, `ios.pop` | 0 to 100% | -30% to 0 | 0.1 to 0 |

- The spring does not start from rest. It leaves at 8.773 widths per second (`impulse`), which is why an iOS push feels immediate. Starting from 0 feels sluggish even with the right spring. **M2**
- New page shadow: black 0.04, blur 24, all the way. No fading, no scaling. **M1**
- Titles travel with their page. Shared bar buttons stay in place and cross-fade (`scale 1.2 to 1`, blur 10 to 0). **M1**
- **Swipe back:** the page follows the finger 1:1, the old page moves 0.3 as fast. On release it goes back if `progress + 0.35 * velocity > 0.5`, both measured in widths, then settles on `ios.popRelease` with the finger's speed. **M2** (threshold read as 0.5 and 0.4665)
- Pulling the other way rubber-bands with d = half the width. **M1**
- A push inside a sheet is the same push. The grabber belongs to the sheet and stays still. **M1**
- A push can be reversed while it runs, by the back button or a swipe. **A** (iOS 26)

## Zoom from a tile

For large tiles, cards and photos (`.navigationTransition(.zoom)`, iOS 18). The tile itself becomes the page.

1. The box goes from the tile's rectangle to the full page: width, center, and corner radius together, on `ios.zoomIn` with its impulse.
2. The tile's picture sits at the top of the box and fills its width. The page fades in over it: opacity `min(1, p / 0.65)`.
3. The tile in the list is hidden while it is "out".
4. The page behind shrinks by **8.6%** and darkens to **0.15**. Shadow grows to black 0.4, blur 80.
5. Closing plays `ios.zoomOut`, from rest, back to wherever the tile is now.

**Drag to dismiss:** starts after 10 pt, downward or toward the back direction. The page follows the finger and shrinks around it: `scale = 1 - 0.4 * progress`, progress = distance / (0.6 x screen size on that axis). Dismiss if `distance + 0.1 * velocity >= 150 pt`. Then the shape closes on `ios.zoomRelease` while the position chases the tile on `ios.zoomChase`. Otherwise return on `ios.zoomCancel`. **M1** for this section, the behavior itself is **A**.

## Sheets

| What | Value | Sure |
|---|---|---|
| Present, dismiss, change detent | `ios.sheet`, y only. No fade, no scale | M2 |
| Dim behind | black 0.2 light, 0.48 dark. Same for all detents | M1 |
| Large sheet and the page behind | iOS 26 no longer scales the page behind. iOS 13 to 18 scaled it to 0.92 | M1, E |
| Medium detent since iOS 26 | a floating card, 8 pt from the sides and bottom. Becomes edge to edge as it grows | A, M1 |

**Release rules (M1):**

1. Slower than 250 px/s: the detent nearest to where it was let go.
2. Up to 1008 px/s: the detent nearest to `y + 0.1 * velocity`.
3. From 1008 px/s: at least the next detent in the direction of the flick, further if the projection passes it, and the spring becomes `ios.sheetFlick`. "Gone" counts as a detent.
4. The finger's speed carries over only when it points at the chosen detent. Otherwise start from 0.

**Scrolling inside a sheet:** dragging up at medium grows the sheet, and once it is large the *same gesture* goes on scrolling the content. Dragging down scrolls the content back first. Above the top detent it gives very little: rubber band with d = 100.

## Alerts

This is the one most often drawn wrong.

- **In:** scale **1.2 to 1** and opacity 0 to 1, together, on `ios.alert` (0.4 s). It lands on the screen from the viewer's side. **M2**
- **Out:** opacity only. **No scaling.** **M2**
- Dim behind: 0.2 light, 0.48 dark, fading with it.
- Buttons highlight on touch down, and the finger can slide from one to the other before lifting.
- iOS 26 shape: 320 wide, radius 34, text left-aligned, 48 high capsule buttons side by side, cancel on the left. **M1**

A centered action sheet uses the same motion.

## Popovers, menus, context menus

These come *out of the thing that was tapped* and go back into it. Never fade them in at their final place.

- **Popover, and an action sheet with a source (iOS 26):** scale 0.01 to 1 around the point where it touches its source, height growing from 100 pt to full, opacity alongside. `ios.popoverIn`, `ios.popoverOut`. There is no cancel button: a tap outside cancels. **M1**
- **Menu from a button (iOS 26):** the button itself opens up. The box grows from the button's circle to the menu, covering the button. Contents go from blur 4 and opacity 0 to sharp. `ios.menuIn` overshoots by about 2%. `ios.menuOut` shrinks it back into the button. **M2** for the spring, **M1** for the shape
- A finger still down after opening can slide straight to a row and lift to choose, after 10 pt of travel. **M1**
- **Submenu:** opens in place from its row, the parent's rows fade to 0.5.
- **Context menu:** 500 ms long press. The pressed item grows slowly under the finger, then lifts on `ios.menuIn` with a shadow while the rest dims, and the menu grows beside it on `ios.contextMenu`. Everything returns on `ios.menuOut`. **M1**. How much the item grows is **E**, about 1.03 for a row. Inset a full-width row by 8 pt first, or it grows off the screen.

## Swipe actions

| What | Value | Sure |
|---|---|---|
| Row under the finger | 1:1 | M1 |
| Release, slower than about 50 px/s | opens past half the button width, else closes | M1 |
| Release, faster | goes the way it moves. A flick never fires the action | M1 |
| Full swipe | arms at about 70% of the way across. The row then runs ahead of the finger to 29 pt from the far edge, and lifting performs it | M1 |
| Spring | `ios.swipeRow`, slower than you would guess | M1 |

## Switch, segmented control, slider

**Switch (iOS 26):** track 63 x 28, thumb 37 x 24. On touch the thumb *lifts* into clear glass, 58 x 38, larger than its track (`switchLift`), and settles back on `switchSettle`. Even a quick tap shows the lift for 235 ms. The thumb travels on `switchTravel`. The color has its own, slower spring: `switchColorOn` 0.68, `switchColorOff` 0.4. A drag flips it after 26 pt of finger travel. No haptic. **M1**

**Segmented control:** the selection slides on `segment`, a hint of overshoot. Pressing the *selected* segment lifts it by 24 x 16 pt (`segmentLift`) and it can be dragged. Pressing another one fades its label to 0.2 and nothing moves until the finger lifts. Release picks the segment under the finger and ignores speed. **M1**, spring **M2**

**Slider:** the thumb grows 1.55x on touch (`sliderLift`), shrinks on `sliderSettle`, and coasts a little after release (`sliderRelease`). **M1**

## Press feedback

| What | In | Out | Sure |
|---|---|---|---|
| List row | gray fill, at once. Inside a scroll view after 150 ms, never if a scroll starts | fades 0.3 s, `cubic-bezier(0.25, 0.1, 0.25, 1)` | M2 |
| Quick tap on a row | fill flashes for 100 ms on lift | same fade | M1 |
| Filled button | opacity 0.75, at once, **no scaling** | 0.25 s ease-in-out | M2 |
| Glass button (iOS 26) | grows and brightens, springs back | springs | A for the behavior, amount **E** |

Shrinking buttons on press is a web and Android habit. iOS dims, or grows if it is glass.

## Reduced motion

UIKit replaces page pushes with a cross-fade when "Prefer Cross-Fade Transitions" is on, and menus lose their overshoot (response 0.4, damping 1). Dragging still follows the finger. On the web, a cross-fade of up to 200 ms or a direct jump is enough.

## Not known

The exact bounce curve at a scroll edge, SpringBoard's app launch springs, and how far a pressed context menu item grows. Do not present guesses for these as iOS values.

## Sources

- Apple: [Designing Fluid Interfaces, WWDC18 803](https://developer.apple.com/videos/play/wwdc2018/803/) · [Animate with springs, WWDC23 10158](https://developer.apple.com/videos/play/wwdc2023/10158/) · [Enhance your UI animations and transitions, WWDC24 10145](https://developer.apple.com/videos/play/wwdc2024/10145/) · [Build a UIKit app with the new design, WWDC25 284](https://developer.apple.com/videos/play/wwdc2025/284/) · [Build a SwiftUI app with the new design, WWDC25 323](https://developer.apple.com/videos/play/wwdc2025/323/) · [UISpringTimingParameters](https://developer.apple.com/documentation/uikit/uispringtimingparameters)
- Measured, iOS 26.2: [meta/astryx, `packages/core/src/motion/uikit`](https://github.com/meta/astryx/tree/main/packages/core/src/motion/uikit) (MIT). Reads UIKit's own animation objects and logs every frame.
- Measured, iOS 27: [FlClash, `ios-measurements.md`](https://github.com/concord-net/FlClash/blob/main/.agents/ios-measurements.md). Independent of the above. Where both cover a value, they agree.
- Earlier work that agrees: [Flutter Cupertino](https://github.com/flutter/flutter/tree/stable/packages/flutter/lib/src/cupertino) (alert spring 522.35 / 45.71), [React Navigation](https://github.com/react-navigation/react-navigation/tree/main/packages/stack/src/TransitionConfigs) (-30% parallax), [How UIScrollView works](https://teletype.in/@swift-discipline/how-uiscrollview-works).

**A trap in the older numbers.** UIKit's default spring is often quoted as mass 3, stiffness 1000, damping 500. On paper that is heavily overdamped (ratio 4.56) and would take over two seconds. Core Animation silently clamps it to critical damping, which makes it response 0.344, damping ratio 1. React Native does the same clamp. Motion and most other libraries do not, so pasting 1000 / 500 / 3 there gives a slow crawl. Use `ios.sheet`.
