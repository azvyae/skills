// smooth-animation for React Native Reanimated 3 and 4.
// Reanimated's own withSpring sets the speed to 0 when it points away from the new target
// (spring.ts, onStart, seen in 4.9.0), so reversing something mid-flight stops it dead.
// withSmoothSpring keeps the speed, whatever the direction.
import { defineAnimation } from 'react-native-reanimated';
import { presets, springAt } from './smooth.js';

/**
 * x.value = withSmoothSpring(300)                       continues at the current speed
 * x.value = withSmoothSpring(0, { velocity: e.velocityY })  after a drag
 * `epsilon` is the distance that counts as arrived: 0.1 for px, about 0.001 for opacity or scale.
 */
export function withSmoothSpring(to, options, callback) {
  'worklet';
  const { spring = presets.smooth, velocity, epsilon = 0.1 } = options || {};
  return defineAnimation(to, () => {
    'worklet';
    const setStartTime = (animation, now) => {
      animation.lastTimestamp = now;
      animation.startTimestamp = now;
    };
    const onStart = (animation, value, now, previous) => {
      animation.current = value;
      const carried = previous && !previous.finished ? previous.velocity : undefined;
      animation.velocity = velocity ?? carried ?? (spring.impulse ?? 0) * (to - value);
      setStartTime(animation, now);
    };
    const onFrame = (animation, now) => {
      const dt = Math.min(Math.max(now - animation.lastTimestamp, 0), 64) / 1000;
      const { x, v } = springAt(spring, animation.current, to, animation.velocity, dt);
      animation.lastTimestamp = now;
      const done = Math.hypot(x - to, (v * spring.response) / (2 * Math.PI)) < epsilon;
      animation.current = done ? to : x;
      animation.velocity = done ? 0 : v;
      return done;
    };
    // `current` stays undefined until onStart, as in Reanimated's withDecay. If it were `to`,
    // throwing something that already sits on its target would be skipped.
    return { onFrame, onStart, setStartTime, callback, toValue: to, current: undefined, velocity: 0, lastTimestamp: 0, startTimestamp: 0 };
  });
}
