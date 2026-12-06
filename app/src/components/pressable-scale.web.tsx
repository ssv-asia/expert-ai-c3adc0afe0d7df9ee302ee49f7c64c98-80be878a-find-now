import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

/** Pressable with a quick scale-down and a light haptic. On the web this is pure CSS (no animation library to download). */
export function PressableScale({
  children,
  style,
  haptic = true,
  scaleTo = 0.96,
  onPressIn,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; scaleTo?: number }) {
  return (
    <Pressable
      {...rest}
      style={(state) => [
        style as StyleProp<ViewStyle>,
        { transform: [{ scale: state.pressed ? scaleTo : 1 }], transitionProperty: 'transform', transitionDuration: state.pressed ? '70ms' : '160ms', transitionTimingFunction: 'cubic-bezier(.2,.8,.2,1)' } as ViewStyle,
      ]}
      onPressIn={(e) => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPressIn?.(e);
      }}>
      {children as React.ReactNode}
    </Pressable>
  );
}
