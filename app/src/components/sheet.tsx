import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SymbolView, type SFSymbol } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/hooks/use-theme';

/** A bottom sheet with a grab handle and a centred title, like the sheets people already know. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end', alignItems: 'center' }} onPress={onClose} accessibilityLabel="Close">
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 560, maxHeight: '88%', backgroundColor: theme.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: insets.bottom + 12 }}>
          <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 6 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: theme.textSecondary, opacity: 0.7 }} />
          </View>
          {title ? <Text accessibilityRole="header" style={{ color: theme.text, fontSize: 17, fontWeight: '700', textAlign: 'center', paddingVertical: 12 }}>{title}</Text> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8 }}>{children}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** One radio line: a bold label, a grey explanation and a round dot on the right. */
export function RadioRow({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} scaleTo={0.99} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 4 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 18, fontWeight: '600' }}>{label}</Text>
        {hint ? <Text style={{ color: theme.textSecondary, fontSize: 15, marginTop: 2 }}>{hint}</Text> : null}
      </View>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: selected ? theme.text : theme.textSecondary, alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: theme.text }} /> : null}
      </View>
    </PressableScale>
  );
}

/** The big white pill button at the bottom of a sheet. */
export function WideButton({ title, onPress }: { title: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={title} style={{ backgroundColor: theme.accent, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 8 }}>
      <Text style={{ color: theme.onAccent, fontSize: 18, fontWeight: '700' }}>{title}</Text>
    </PressableScale>
  );
}

/** A rounded group card: rows inside it, like a settings list. */
export function Card({ children, style }: { children: React.ReactNode; style?: object }) {
  const theme = useTheme();
  return <View style={[{ backgroundColor: theme.backgroundElement, borderRadius: 20, overflow: 'hidden' }, style]}>{children}</View>;
}

/** A square rounded icon button (sort, add, filter) used beside the search field. */
export function SquareButton({ icon, label, onPress, size = 52 }: { icon: SFSymbol; label: string; onPress: () => void; size?: number }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={label} style={{ width: size, height: size, borderRadius: 16, backgroundColor: theme.backgroundElement, alignItems: 'center', justifyContent: 'center' }}>
      <SymbolView name={icon} size={22} tintColor={theme.text} />
    </PressableScale>
  );
}

/** A small label above a card ("Content", "Preferences"). */
export function GroupLabel({ children }: { children: string }) {
  const theme = useTheme();
  return <Text style={{ color: theme.textSecondary, fontSize: 16, fontWeight: '500', paddingHorizontal: 22, paddingTop: 18, paddingBottom: 8 }}>{children}</Text>;
}
