// A small message that slides up from the bottom, optionally with an action such as Undo. Disappears by itself.
import React, { useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';

type ToastState = { id: number; message: string; action?: { label: string; onPress: () => void } } | null;
let current: ToastState = null;
let counter = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());

export function toast(message: string, action?: { label: string; onPress: () => void }, ms = 6000) {
  if (timer) clearTimeout(timer);
  current = { id: ++counter, message, action };
  emit();
  timer = setTimeout(() => {
    current = null;
    emit();
  }, ms);
}

export function dismissToast() {
  if (timer) clearTimeout(timer);
  current = null;
  emit();
}

export function ToastHost() {
  const state = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
    () => null,
  );
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => () => { if (timer) clearTimeout(timer); }, []);
  if (!state) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 76 }]}>
      <View style={[styles.card, { backgroundColor: theme.text }]} accessibilityLiveRegion="polite" role="status">
        <Text style={{ color: theme.background, fontSize: 15, flexShrink: 1 }} numberOfLines={2}>{state.message}</Text>
        {state.action ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              const a = state.action!;
              dismissToast();
              a.onPress();
            }}>
            <Text style={{ color: theme.accent === theme.text ? theme.background : theme.accent, fontSize: 15, fontWeight: '700' }}>{state.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 50 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 16, maxWidth: 520, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
});
