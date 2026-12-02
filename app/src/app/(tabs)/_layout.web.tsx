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
  const theme = useTheme();
  return (
    <Tabs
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
      <Tabs.Screen name="index" options={{ title: 'Places', tabBarIcon: icon('house') }} />
      <Tabs.Screen name="search" options={{ title: 'Find', tabBarIcon: icon('magnifyingglass') }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan', tabBarIcon: icon('qrcode.viewfinder') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('gearshape') }} />
    </Tabs>
  );
}
