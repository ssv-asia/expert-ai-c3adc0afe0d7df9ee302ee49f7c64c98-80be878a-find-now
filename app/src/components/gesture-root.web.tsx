// The browser needs no gesture engine, so the app does not download one (about 1 MB less JavaScript).
import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export function GestureRoot({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}
