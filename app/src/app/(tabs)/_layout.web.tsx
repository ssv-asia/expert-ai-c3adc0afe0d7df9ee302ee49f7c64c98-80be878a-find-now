import { useT } from '@/lib/i18n';
import { useLayout } from '@/lib/layout';
import { Tabs } from 'expo-router';
import React from 'react';

import { SymbolView, type SFSymbol } from '@/components/icon';
import { useTheme } from '@/hooks/use-theme';

const icon = (name: SFSymbol) =>
  function TabIcon({ color }: { color: unknown }) {
    return <SymbolView name={name} size={22} tintColor={color as string} />;
  };

// Web: a regular bottom tab bar (NativeTabs renders as a floating top pill in browsers).
export default function TabsLayoutWeb() {
  const t = useT();
  const theme = useTheme();
  const { wide } = useLayout();
  return (
    <Tabs
      tabBar={wide ? () => null : undefined}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.backgroundElement,
          borderTopColor: theme.border,
          height: 58,
          paddingBottom: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.places'), tabBarIcon: icon('house') }} />
      <Tabs.Screen name="scan" options={{ title: t('tabs.scan'), tabBarIcon: icon('qrcode.viewfinder') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings'), tabBarIcon: icon('gearshape') }} />
    </Tabs>
  );
}
