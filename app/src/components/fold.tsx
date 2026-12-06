import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/hooks/use-theme';

const KEY = 'boxy.folds';
const read = (): Record<string, boolean> => { try { return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') || {}; } catch { return {}; } };
const write = (id: string, open: boolean) => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...read(), [id]: open })); } catch { /* ignore */ } };

/**
 * A section that folds away behind a header with an arrow, so long screens stay short.
 * It remembers whether you left it open. `summary` is a short grey hint shown while it is closed.
 */
export function Fold({ id, title, summary, defaultOpen = false, children }: { id: string; title: string; summary?: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const theme = useTheme();
  const [open, setOpen] = useState<boolean>(() => read()[id] ?? defaultOpen);
  return (
    <View style={{ marginHorizontal: 16, marginTop: 10 }}>
      <PressableScale
        onPress={() => setOpen((o) => { write(id, !o); return !o; })}
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={title}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, borderRadius: 18, backgroundColor: theme.backgroundElement }}>
        <View style={{ flex: 1, paddingVertical: 10 }}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '700' }}>{title}</Text>
          {summary && !open ? <Text numberOfLines={1} style={{ color: theme.textSecondary, fontSize: 14, marginTop: 2 }}>{summary}</Text> : null}
        </View>
        <SymbolView name={open ? 'chevron.up' : 'chevron.down'} size={16} tintColor={theme.textSecondary} />
      </PressableScale>
      {open ? <View style={{ marginHorizontal: -16, paddingTop: 4, paddingBottom: 4 }}>{children}</View> : null}
    </View>
  );
}
