import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SymbolView } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** A back arrow, optional buttons on the right and a big serif title: the top of a full page. */
export function ScreenTop({ title, right, back = true }: { title: string; right?: React.ReactNode; back?: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 6, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
        {back ? (
          <PressableScale onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back" style={{ width: 44, height: 44, justifyContent: 'center' }}>
            <SymbolView name="chevron.left" size={24} tintColor={theme.text} />
          </PressableScale>
        ) : null}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      <Text accessibilityRole="header" style={{ color: theme.text, fontFamily: Fonts.serif, fontSize: 44, lineHeight: 50, fontWeight: '700', letterSpacing: -0.3 }}>{title}</Text>
    </View>
  );
}
