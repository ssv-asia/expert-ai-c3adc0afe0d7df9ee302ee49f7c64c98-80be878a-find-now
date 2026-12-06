import React from 'react';
import { Switch as RNSwitch, View, type SwitchProps } from 'react-native';

/** Switch that keeps its thumb correct in right-to-left layouts (react-native-web positions it in LTR). */
export function Switch(props: SwitchProps) {
  return (
    <View style={{ direction: 'ltr' } as any}>
      <RNSwitch {...props} />
    </View>
  );
}
