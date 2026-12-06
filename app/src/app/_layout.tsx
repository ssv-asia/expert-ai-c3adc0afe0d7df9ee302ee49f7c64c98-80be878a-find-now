import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { DesktopSidebar } from '@/components/desktop-sidebar';
import { useLayout } from '@/lib/layout';
import { GestureRoot } from '@/components/gesture-root';
import { Colors } from '@/constants/theme';
import { getDb } from '@/db';
import { DialogHost } from '@/lib/dialog';
import { ToastHost } from '@/lib/toast';
import { countNodes } from '@/db/nodes';
import { maybeLoadDemoFromUrl } from '@/lib/demo';
import { requestPersistentStorage } from '@/lib/settings';
import { startAutoSync } from '@/lib/account';
import { prefetchSmartFeatures } from '@/lib/prefetch';

export default function RootLayout() {
  const scheme = useColorScheme();
  const colors = Colors[scheme];
  const [ready, setReady] = useState(false);
  const { wide } = useLayout();

  useEffect(() => {
    getDb()
      .then(() => maybeLoadDemoFromUrl(async () => (await countNodes()) === 0))
      .then(() => {
        setReady(true);
        requestPersistentStorage();
        startAutoSync();
        prefetchSmartFeatures();
      })
      .catch((e) => {
        console.error('DB init failed', e);
        setReady(true);
      });
  }, []);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.background,
      card: colors.backgroundElement,
      text: colors.text,
      primary: colors.accent,
      border: colors.border,
    },
  };

  if (!ready) return null;

  return (
    <GestureRoot style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <StatusBar style="auto" />
        <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flex: 1, flexDirection: 'row' }}>
        {wide ? <DesktopSidebar /> : null}
        <View style={{ flex: 1 }}>
        <View style={Platform.OS === 'web' ? { flex: 1, width: '100%', maxWidth: wide ? 1000 : 640, alignSelf: wide ? 'flex-start' : 'center' } : { flex: 1 }}>
        <Stack screenOptions={{
          headerBackButtonDisplayMode: 'minimal',
          headerTitleAlign: 'center',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerShadowVisible: false,
        }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="node/[id]" options={{ title: '' }} />
          <Stack.Screen name="n/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="reminders" options={{ headerShown: false }} />
          <Stack.Screen name="search" options={{ title: 'Search', headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="capture" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
          <Stack.Screen name="edit" options={{ presentation: 'modal', title: 'Edit' }} />
          <Stack.Screen name="fields" options={{ presentation: 'modal', title: 'Fields' }} />
          <Stack.Screen name="move" options={{ presentation: 'modal', title: 'Move to…' }} />
          <Stack.Screen name="account" options={{ presentation: 'modal', title: 'Account' }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="cutout" options={{ presentation: 'modal', title: 'Edit cut-out' }} />
          <Stack.Screen name="label" options={{ presentation: 'modal', title: 'QR Label' }} />
        </Stack>
        </View>
        </View>
        </View>
        </View>
        <DialogHost />
        <ToastHost />
      </ThemeProvider>
    </GestureRoot>
  );
}
