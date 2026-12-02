import React from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Tab screen scaffold: large title, safe-area aware, room for the tab bar. */
export function TabScreen({
  title,
  right,
  children,
  ...rest
}: { title: string; right?: React.ReactNode; children: React.ReactNode } & ScrollViewProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ paddingTop: insets.top + Spacing.two, paddingBottom: 140 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      {...rest}>
      <View style={styles.titleRow}>
        <ThemedText style={styles.title} accessibilityRole="header">
          {title}
        </ThemedText>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  title: { fontFamily: Fonts.serif, fontSize: 44, lineHeight: 50, fontWeight: '400', letterSpacing: -0.5 },
});
