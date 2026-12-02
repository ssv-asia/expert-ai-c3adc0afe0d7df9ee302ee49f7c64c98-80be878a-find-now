import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { NodeKind } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { dialog } from '@/lib/dialog';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable with a springy scale-down and a light haptic: the "tactile" feel. */
export function PressableScale({
  children,
  style,
  haptic = true,
  scaleTo = 0.96,
  onPressIn,
  onPressOut,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; scaleTo?: number }) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      style={[style, anim]}
      onPressIn={(e) => {
        scale.set(withSpring(scaleTo, { damping: 18, stiffness: 400 }));
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, { damping: 14, stiffness: 300 }));
        onPressOut?.(e);
      }}>
      {children as React.ReactNode}
    </AnimatedPressable>
  );
}

export const KIND_SYMBOL: Record<NodeKind, SFSymbol> = {
  room: 'house',
  furniture: 'square.grid.2x2',
  container: 'shippingbox',
  item: 'tag',
};

export function KindIcon({ kind, size = 22, color }: { kind: NodeKind; size?: number; color?: string }) {
  const theme = useTheme();
  return <SymbolView name={KIND_SYMBOL[kind]} size={size} tintColor={color ?? theme.textSecondary} />;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  icon?: SFSymbol;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const bg = kind === 'primary' ? theme.accent : kind === 'danger' ? theme.danger : theme.backgroundSelected;
  const fg = kind === 'secondary' ? theme.text : kind === 'danger' ? '#fff' : theme.onAccent;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.5 : 1 }, style]}>
      {icon ? <SymbolView name={icon} size={18} tintColor={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </PressableScale>
  );
}

export function Chip({
  label,
  selected,
  dashed,
  onPress,
  onRemove,
}: {
  label: string;
  selected?: boolean;
  /** Dashed outline: BoxRay's tag-chip look. */
  dashed?: boolean;
  onPress?: () => void;
  onRemove?: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress ?? onRemove}
      haptic={!!(onPress ?? onRemove)}
      scaleTo={0.94}
      style={[
        styles.chip,
        dashed && !selected
          ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: theme.textSecondary, paddingVertical: 5.5, paddingHorizontal: 10.5 }
          : { backgroundColor: selected ? theme.accent : theme.backgroundSelected },
      ]}>
      <Text style={{ color: selected ? theme.onAccent : theme.text, fontSize: 14, fontWeight: '500' }}>{label}</Text>
      {onRemove ? <SymbolView name="xmark" size={10} tintColor={selected ? theme.onAccent : theme.textSecondary} /> : null}
    </PressableScale>
  );
}

export function EmptyState({
  symbol,
  title,
  body,
  children,
}: {
  symbol: SFSymbol;
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
        <SymbolView name={symbol} size={40} tintColor={theme.accent} />
      </View>
      <ThemedText type="subtitle" style={{ textAlign: 'center', fontSize: 24, lineHeight: 30 }}>
        {title}
      </ThemedText>
      {body ? (
        <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {body}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

export function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <ThemedText themeColor="textSecondary" type="smallBold" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
        {title}
      </ThemedText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: 14,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.md,
  },
  buttonText: { fontSize: 17, fontWeight: '600' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
  },
  empty: { alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.five, paddingVertical: Spacing.six },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.two,
  },
});

export type SortMode = string; // 'manual' | 'name' | 'recent' | `field:<id>:n|t`
const SORT_LABEL: Record<string, string> = { manual: 'Manual', name: 'Name A–Z', recent: 'Recently edited' };

/** Small "Sort: …" control that opens a choice dialog. `extra` adds per-field sort options. */
export function SortButton({
  value,
  onChange,
  extra = [],
}: {
  value: SortMode;
  onChange: (v: SortMode) => void;
  extra?: { key: string; label: string }[];
}) {
  const theme = useTheme();
  const options = [
    ...Object.entries(SORT_LABEL).map(([key, label]) => ({ key, label })),
    ...extra,
  ];
  const current = options.find((o) => o.key === value)?.label ?? 'Manual';
  return (
    <PressableScale
      onPress={() =>
        dialog('Sort by', undefined, [
          ...options.map((o) => ({ text: (o.key === value ? '✓ ' : '') + o.label, onPress: () => onChange(o.key) })),
          { text: 'Cancel', style: 'cancel' as const },
        ])
      }
      accessibilityLabel="Sort"
      scaleTo={0.96}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <SymbolView name="arrow.up.arrow.down" size={13} tintColor={theme.textSecondary} />
      <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600' }}>{current}</Text>
    </PressableScale>
  );
}
