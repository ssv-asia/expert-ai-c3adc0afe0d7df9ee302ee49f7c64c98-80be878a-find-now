import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SymbolView } from '@/components/icon';
import { PressableScale } from '@/components/ui';
import type { NodeKind } from '@/db/types';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';

/**
 * BoxRay-style floating bar: a blurred search pill plus a round "+" button.
 * `scopeId` limits search to what is inside the current place.
 */
export function FloatingBar({
  parentId,
  parentKind,
  scopeId,
  placeholder = 'Search',
  bottom = 16,
  safeBottom = false,
  hideSearch = false,
}: {
  parentId: string | null;
  parentKind: NodeKind | null;
  scopeId?: string | null;
  placeholder?: string;
  bottom?: number;
  safeBottom?: boolean;
  hideSearch?: boolean;
}) {
  const theme = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const insets = useSafeAreaInsets();
  const offset = bottom + (safeBottom ? insets.bottom : 0);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: offset }]}>
      {hideSearch ? <View style={{ flex: 1 }} pointerEvents="none" /> : <PressableScale
        onPress={() => router.push({ pathname: '/search', params: scopeId ? { scopeId } : {} })}
        accessibilityLabel="Search"
        accessibilityRole="search"
        scaleTo={0.98}
        style={[styles.pillShadow, { shadowColor: theme.shadow }]}>
        <BlurView
          intensity={Platform.OS === 'web' ? 40 : 70}
          tint={scheme === 'dark' ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
          style={[styles.pill, { backgroundColor: scheme === 'dark' ? 'rgba(40,40,42,0.82)' : 'rgba(255,255,255,0.88)' }]}>
          <SymbolView name="magnifyingglass" size={18} tintColor={theme.textSecondary} />
          <Text style={{ color: theme.textSecondary, fontSize: 17 }}>{placeholder}</Text>
        </BlurView>
      </PressableScale>}
      <PressableScale
        onPress={() => showAddMenu(parentId, parentKind)}
        accessibilityLabel="Add"
        style={[styles.plus, { backgroundColor: theme.accent, shadowColor: theme.shadow }]}>
        <SymbolView name="plus" size={26} tintColor={theme.onAccent} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pillShadow: {
    flex: 1,
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  pill: {
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
  },
  plus: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
