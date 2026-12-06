import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { StyleProp, ViewStyle } from 'react-native';

export function GestureRoot({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <GestureHandlerRootView style={style}>{children}</GestureHandlerRootView>;
}
