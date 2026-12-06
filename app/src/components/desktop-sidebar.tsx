import { router, usePathname } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { openNode } from '@/components/node-views';
import { TreeView } from '@/components/tree-view';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';
import { useT } from '@/lib/i18n';
import { searchInventory, useInventory } from '@/lib/inventory';
import { SIDEBAR_W } from '@/lib/layout';
import { useNow } from '@/lib/time';

function NavItem({ icon, label, to, active }: { icon: 'house' | 'gearshape' | 'person'; label: string; to: string; active: boolean }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={() => router.navigate(to as never)} accessibilityRole="link" accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, height: 40, borderRadius: 10, backgroundColor: active ? theme.backgroundSelected : 'transparent' }}>
      <SymbolView name={icon} size={18} tintColor={active ? theme.text : theme.textSecondary} />
      <Text style={{ color: active ? theme.text : theme.textSecondary, fontWeight: '600', fontSize: 15 }}>{label}</Text>
    </PressableScale>
  );
}

/** Computer layout: the whole inventory is always on the left; click anything to open it on the right. */
export function DesktopSidebar() {
  const theme = useTheme();
  const t = useT();
  const { inv } = useInventory();
  const now = useNow();
  const path = usePathname();
  const [q, setQ] = useState('');
  const selected = /^\/node\/([^/]+)/.exec(path)?.[1] ?? null;
  const hits = useMemo(() => (q.trim() ? searchInventory(inv, q, 'all', 40) : []), [inv, q]);
  return (
    <View style={[styles.wrap, { width: SIDEBAR_W, backgroundColor: theme.backgroundElement, borderRightColor: theme.border }]} accessibilityRole="navigation">
      <View style={{ padding: 16, gap: 12 }}>
        <ThemedText style={{ fontFamily: Fonts.serif, fontSize: 36, lineHeight: 40, fontWeight: '400' }}>Boxy</ThemedText>
        <View style={[styles.search, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <SymbolView name="magnifyingglass" size={16} tintColor={theme.textSecondary} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('search.here')} placeholderTextColor={theme.textSecondary} accessibilityLabel="Search sidebar" autoCapitalize="none" autoCorrect={false}
            style={{ flex: 1, minWidth: 0, fontSize: 15, height: 38, color: theme.text, outlineStyle: 'none' } as any} />
          {q ? <PressableScale onPress={() => setQ('')} accessibilityLabel="Clear search"><SymbolView name="xmark.circle.fill" size={16} tintColor={theme.textSecondary} /></PressableScale> : null}
        </View>
        <PressableScale onPress={() => showAddMenu(selected, null)} accessibilityLabel="Add" style={{ height: 42, borderRadius: 21, backgroundColor: theme.accent, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
          <SymbolView name="plus" size={16} tintColor={theme.onAccent} />
          <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 15 }}>{t('add.title')}</Text>
        </PressableScale>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
        {q.trim() ? (
          <View style={{ paddingHorizontal: 12 }}>
            {hits.map(({ node }) => (
              <PressableScale key={node.id} onPress={() => { openNode(node.id); }} style={{ paddingVertical: 8, paddingHorizontal: 6 }}>
                <ThemedText type="smallBold" numberOfLines={1}>{node.name || 'Untitled'}{node.code ? `  ·  ${node.code}` : ''}</ThemedText>
                <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 12.5 }}>{node.ancestors.map((id) => inv.byId.get(id)?.name).filter(Boolean).join(' › ')}</ThemedText>
              </PressableScale>
            ))}
          </View>
        ) : (
          <TreeView inv={inv} now={now} selectedId={selected} compact />
        )}
      </ScrollView>
      <View style={{ padding: 12, gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }}>
        <NavItem icon="house" label={t('tabs.places')} to="/" active={path === '/' || path === '/index'} />
        <NavItem icon="gearshape" label={t('tabs.settings')} to="/settings" active={path === '/settings'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRightWidth: StyleSheet.hairlineWidth, height: '100%' },
  search: { height: 40, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
});
