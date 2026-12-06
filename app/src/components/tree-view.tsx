import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { CodeBadge, SmallThumb, useCountsText, useFlag } from '@/components/node-rows';
import { openNode } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { Chip, PressableScale } from '@/components/ui';
import { boxColor } from '@/constants/box-colors';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/lib/i18n';
import type { Inventory, InvNode } from '@/lib/inventory';

/** The whole inventory as one indented outline: places, then what is in them, then what is in those. */
export function TreeView({ inv, now, onPick, selectedId, compact, rootId }: { inv: Inventory; now: number; onPick?: (n: InvNode) => void; selectedId?: string | null; compact?: boolean; rootId?: string | null }) {
  const theme = useTheme();
  const t = useT();
  const flagFor = useFlag();
  const countsText = useCountsText();
  // Places open by default; deeper levels stay closed until tapped, so a big home is still readable.
  const [open, setOpen] = useState<Set<string>>(() => new Set((inv.children.get(rootId ?? null) ?? []).map((n) => n.id)));
  // Open the path to the selected item so it is always visible.
  const shownOpen = React.useMemo(() => {
    if (!selectedId) return open;
    const sel = inv.byId.get(selectedId);
    if (!sel) return open;
    const s = new Set(open);
    for (const a of sel.ancestors) s.add(a);
    return s;
  }, [open, selectedId, inv]);
  const toggle = (id: string) => setOpen((s) => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const openAll = () => setOpen(new Set(inv.list.filter((n) => n.child_count > 0).map((n) => n.id)));
  const closeAll = () => setOpen(new Set());

  const rows: { n: InvNode; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const n of inv.children.get(parent) ?? []) {
      rows.push({ n, depth });
      if (shownOpen.has(n.id)) walk(n.id, depth + 1);
    }
  };
  walk(rootId ?? null, 0);

  return (
    <View style={{ paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 8 }}>
        <Chip label={t('tree.expandAll')} dashed onPress={openAll} />
        <Chip label={t('tree.collapseAll')} dashed onPress={closeAll} />
      </View>
      {rows.map(({ n, depth }) => {
        const c = boxColor(n.color);
        const flag = flagFor(n, now);
        const counts = countsText(inv, n);
        const isOpen = shownOpen.has(n.id);
        return (
          <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: depth * 22, minHeight: compact ? 38 : 46, borderRadius: 10, backgroundColor: n.id === selectedId ? theme.backgroundSelected : 'transparent' }}>
            {depth > 0 ? <View style={{ position: 'absolute', left: depth * 22 - 12, top: 0, bottom: 0, width: 1, backgroundColor: theme.border }} /> : null}
            {n.child_count > 0 ? (
              <PressableScale onPress={() => toggle(n.id)} accessibilityLabel={isOpen ? t('tree.collapse') : t('tree.expand')} accessibilityState={{ expanded: isOpen }} hitSlop={8} style={{ width: 30, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name={isOpen ? 'chevron.down' : 'chevron.right'} size={14} tintColor={theme.textSecondary} />
              </PressableScale>
            ) : <View style={{ width: 30 }} />}
            <PressableScale onPress={() => (onPick ? onPick(n) : openNode(n.id))} accessibilityLabel={`${n.name || 'Untitled'}${counts ? ', ' + counts : ''}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
              <SmallThumb node={n} size={compact ? 26 : 34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <ThemedText type="smallBold" numberOfLines={1} style={{ fontSize: 15.5, flexShrink: 1, color: c ?? undefined }}>{n.name || 'Untitled'}</ThemedText>
                  <CodeBadge node={n} />
                </View>
                {flag ? <Text style={{ color: flag.color, fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{flag.text}</Text> : null}
              </View>
              {counts && !compact ? <ThemedText themeColor="textSecondary" style={{ fontSize: 12.5 }} numberOfLines={1}>{counts}</ThemedText> : null}
            </PressableScale>
          </View>
        );
      })}
    </View>
  );
}
