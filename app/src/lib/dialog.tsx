import React, { useSyncExternalStore } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

let current: DialogState = null;
const subs = new Set<() => void>();
const set = (d: DialogState) => {
  current = d;
  subs.forEach((s) => s());
};

/**
 * Alert.alert replacement. Native uses the system alert; web (where Alert.alert does nothing)
 * shows an in-app modal with the same buttons.
 */
export function dialog(title: string, message?: string, buttons?: DialogButton[]) {
  const btns = buttons?.length ? buttons : [{ text: 'OK' }];
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, btns);
    return;
  }
  set({ title, message, buttons: btns });
}

export function DialogHost() {
  const state = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => current,
    () => null,
  );
  const theme = useTheme();
  if (Platform.OS !== 'web' || !state) return null;
  const close = (b?: DialogButton) => {
    set(null);
    b?.onPress?.();
  };
  const cancel = state.buttons.find((b) => b.style === 'cancel');
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => close(cancel)}>
      <Pressable style={styles.backdrop} onPress={() => close(cancel)}>
        <Pressable
          style={[styles.card, { backgroundColor: theme.backgroundElement }]}
          onPress={(e) => e.stopPropagation()}>
          <Text style={[styles.title, { color: theme.text }]}>{state.title}</Text>
          {state.message ? <Text style={[styles.msg, { color: theme.textSecondary }]}>{state.message}</Text> : null}
          <View style={{ marginTop: 14 }}>
            {state.buttons.map((b, i) => (
              <Pressable
                key={i}
                onPress={() => close(b)}
                style={[styles.btn, { borderTopColor: theme.border }]}
                accessibilityRole="button">
                <Text
                  style={{
                    fontSize: 17,
                    textAlign: 'center',
                    fontWeight: b.style === 'cancel' ? '700' : '500',
                    color: b.style === 'destructive' ? Colors.light.danger : theme.text,
                  }}>
                  {b.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 340, borderRadius: 18, paddingTop: 20, overflow: 'hidden' },
  title: { fontSize: 17, fontWeight: '700', textAlign: 'center', paddingHorizontal: 20 },
  msg: { fontSize: 14, textAlign: 'center', marginTop: 6, paddingHorizontal: 20 },
  btn: { paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
});
