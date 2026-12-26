# React Native

Copy `core/smooth.js`, `core/ios.js` and `core/reanimated.js` into the project. The functions carry the `'worklet'` directive, so they run on the UI thread. Needs `react-native-reanimated` 3 or 4 and, for drags, `react-native-gesture-handler` 2 or newer.

**Use `withSmoothSpring`, not `withSpring`, for anything that can be interrupted.** Reanimated's `withSpring` sets the speed to 0 when it points away from the new target (`spring.ts`, `onStart`, seen in 4.9.0). Tapping "close" while a sheet is still opening then stops it dead for a frame.

## Bottom sheet

```jsx
import { useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { boundedPosition, unboundedPosition, boundedVelocity } from './smooth';
import { withSmoothSpring } from './reanimated';

export function Sheet({ children, min = 0, max = 420 }) {
  const { height } = useWindowDimensions(); // d: the screen, not the sheet
  const y = useSharedValue(max);
  const grabbed = useSharedValue(0);
  const raw = useSharedValue(0);

  const pan = Gesture.Pan()
    .onBegin(() => {
      cancelAnimation(y); // freeze where it is now
      grabbed.value = unboundedPosition(y.value, min, max, height);
      raw.value = grabbed.value;
    })
    .onUpdate((e) => {
      raw.value = grabbed.value + e.translationY;
      y.value = boundedPosition(raw.value, min, max, height);
    })
    .onFinalize((e) => {
      const velocity = boundedVelocity(e.velocityY || 0, raw.value, min, max, height);
      const nearest = y.value > (min + max) / 2 ? max : min;
      const target = Math.abs(velocity) > 500 ? (velocity > 0 ? max : min) : nearest;
      y.value = withSmoothSpring(target, { velocity });
    });

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
  );
}
```

`onFinalize` runs even if the pan never became active, so a tap on a moving sheet still lets it finish.

For pages, alerts, menus and sheets, pass a row of `core/ios.js` as the spring and draw it as `ios-interactions.md` describes: `p.value = withSmoothSpring(1, { spring: ios.alert, epsilon: 0.001 })`. React Navigation's native stack already plays the real iOS push.

Opening or closing from a button, at any moment: `y.value = withSmoothSpring(max)`. It keeps the current speed.

Other presets: `withSmoothSpring(1, { spring: presets.bouncy, epsilon: 0.001 })`. Use the small `epsilon` for scale and opacity. If the system asks for reduced motion, Reanimated skips straight to the target.

## Lists and scroll views

Leave them alone. iOS already uses this rubber band and Android has its own stretch, which is what its users expect.

## Without Reanimated

`Animated.spring(value, { toValue, stiffness: 157.91, damping: 25.13, mass: 1, useNativeDriver: false })` is the same spring and keeps its speed when interrupted. With `useNativeDriver: true` it does not: the speed stays on the native side, so pass `velocity` yourself or use Reanimated.
