import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { KindIcon, PressableScale } from '@/components/ui';
import { openNode } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { boxColor } from '@/constants/box-colors';
import { useTheme } from '@/hooks/use-theme';
import { contentStats, expiryState, pathOf, previewNames, type Inventory, type InvNode } from '@/lib/inventory';
import { useT } from '@/lib/i18n';
import { useLayout } from '@/lib/layout';
import { usePhotoUri } from '@/lib/photos';
import { timeAgo } from '@/lib/time';

const LENT = '#F08A00';

/** Small square picture: the cut-out if there is one, else the photo, else the kind icon. */
export function SmallThumb({ node, size }: { node: InvNode; size: number }) {
  const theme = useTheme();
  const cut = usePhotoUri(node.cutout_uri);
  const photo = usePhotoUri(node.photo_uri);
  const uri = cut ?? photo;
  const c = boxColor(node.color);
  return (
    <View style={{ width: size, height: size, borderRadius: Math.max(6, size * 0.2), overflow: 'hidden', backgroundColor: theme.backgroundElement, alignItems: 'center', justifyContent: 'center', borderWidth: c ? 2 : 0, borderColor: c ?? 'transparent' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit={cut ? 'contain' : 'cover'} /> : <KindIcon kind={node.kind} size={Math.round(size * 0.48)} color={c ?? theme.textSecondary} />}
    </View>
  );
}

/** The short code (A05, KITCHEN-1) in the box's colour: the quickest way to recognise a box. */
export function CodeBadge({ node }: { node: InvNode }) {
  const theme = useTheme();
  if (!node.code) return null;
  const c = boxColor(node.color);
  return (
    <View style={{ backgroundColor: c ?? theme.backgroundSelected, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 6 }}>
      <Text style={{ color: c ? '#fff' : theme.text, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 }} numberOfLines={1}>{node.code}</Text>
    </View>
  );
}

/** What needs attention on a row: lent to whom, expired, expiring. */
export function useFlag() {
  const t = useT();
  return (n: InvNode, now: number): { text: string; color: string } | null => {
    if (n.status === 'lent') return { text: n.lent_to ? t('lent.to', { who: n.lent_to }) : t('lent.out'), color: LENT };
    const e = expiryState(n, now);
    if (e === 'expired') return { text: 'Expired', color: '#E5484D' };
    if (e === 'soon') return { text: `Expires ${new Date(n.expires_at!).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`, color: LENT };
    if (n.status === 'moved') return { text: 'Moved', color: LENT };
    if (n.status === 'gone') return { text: 'Used up', color: '#8A8A90' };
    return null;
  };
}

export function useCountsText() {
  const t = useT();
  return (inv: Inventory, n: InvNode): string => {
    if (n.kind === 'item') return n.qty > 1 ? t('row.qty', { n: n.qty }) : '';
    const s = contentStats(inv, n);
    const parts: string[] = [];
    if (s.boxes) parts.push(s.boxes === 1 ? t('count.box') : t('count.boxes', { n: s.boxes }));
    if (s.items) parts.push(s.items === 1 ? t('count.item') : t('count.items', { n: s.items }));
    return parts.length ? parts.join(' · ') : t('count.empty');
  };
}

type Mode = 'list' | 'detailed' | 'compact';

/** One row in the list, detailed and compact views. */
export function NodeRowView({ node, inv, mode, now }: { node: InvNode; inv: Inventory; mode: Mode; now: number }) {
  const theme = useTheme();
  const t = useT();
  const flagFor = useFlag();
  const countsText = useCountsText();
  const flag = flagFor(node, now);
  const counts = countsText(inv, node);
  const path = node.ancestors.length ? pathOf(inv, node).slice(0, -1).map((p) => p.name).join(' › ') : '';
  const size = mode === 'compact' ? 32 : mode === 'detailed' ? 76 : 56;
  const prev = mode === 'detailed' && node.kind !== 'item' ? previewNames(inv, node, 4) : null;
  return (
    <PressableScale
      onPress={() => openNode(node.id)}
      scaleTo={0.99}
      accessibilityLabel={`${node.name || 'Untitled'}${node.code ? ', ' + node.code : ''}${counts ? ', ' + counts : ''}`}
      style={[styles.row, { paddingVertical: mode === 'compact' ? 6 : 9, borderBottomColor: theme.border }]}>
      <SmallThumb node={node} size={size} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ThemedText type="smallBold" numberOfLines={1} style={{ fontSize: mode === 'compact' ? 15 : 16.5, lineHeight: 21, flexShrink: 1 }}>{node.name || 'Untitled'}</ThemedText>
          <CodeBadge node={node} />
        </View>
        {mode !== 'compact' && path ? <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 13, lineHeight: 17 }}>{path}</ThemedText> : null}
        {mode === 'detailed' ? (
          <>
            {prev && prev.names.length ? (
              <ThemedText themeColor="textSecondary" numberOfLines={2} style={{ fontSize: 13, lineHeight: 17 }}>
                {prev.names.join(', ')}{prev.more ? `, ${t('row.more', { n: prev.more })}` : ''}
              </ThemedText>
            ) : null}
            <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16 }}>
              {[node.kind === 'item' ? '' : counts, node.tags.slice(0, 3).map((g) => '#' + g).join(' '), node.last_seen_at ? t('row.seen', { when: timeAgo(node.last_seen_at) }) : ''].filter(Boolean).join('  ·  ')}
            </ThemedText>
          </>
        ) : null}
        {flag ? <Text style={{ color: flag.color, fontSize: 12.5, fontWeight: '700' }} numberOfLines={1}>{flag.text}</Text> : null}
      </View>
      {mode !== 'detailed' && counts ? <ThemedText themeColor="textSecondary" style={{ fontSize: 13 }} numberOfLines={1}>{counts}</ThemedText> : null}
      <SymbolView name="chevron.right" size={12} tintColor={theme.textSecondary} />
    </PressableScale>
  );
}

export function NodeRowList({ nodes, inv, mode, now }: { nodes: InvNode[]; inv: Inventory; mode: Mode; now: number }) {
  return (
    <View style={{ paddingHorizontal: 16 }}>
      {nodes.map((n) => <NodeRowView key={n.id} node={n} inv={inv} mode={mode} now={now} />)}
    </View>
  );
}

/** Small thumbnails, 3 across on a phone and more on wide screens, with the name and the box code underneath. */
export function SmallGrid({ nodes, inv, now }: { nodes: InvNode[]; inv: Inventory; now: number }) {
  const { content } = useLayout();
  const theme = useTheme();
  const flagFor = useFlag();
  const countsText = useCountsText();
  const avail = content - 32;
  const cols = content >= 900 ? 8 : content >= 600 ? 6 : 4;
  const gap = 10;
  const w = Math.floor((avail - gap * (cols - 1)) / cols);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap, paddingHorizontal: 16 }}>
      {nodes.map((n) => {
        const flag = flagFor(n, now);
        const counts = countsText(inv, n);
        return (
          <PressableScale key={n.id} onPress={() => openNode(n.id)} accessibilityLabel={`${n.name || 'Untitled'}${counts ? ', ' + counts : ''}`} style={{ width: w, gap: 4 }}>
            <SmallThumb node={n} size={w} />
            {flag ? <View style={{ position: 'absolute', top: 4, left: 4, right: 4 }}><Text numberOfLines={1} style={{ alignSelf: 'flex-start', backgroundColor: flag.color, color: '#fff', fontSize: 10.5, fontWeight: '800', paddingHorizontal: 5, borderRadius: 5, overflow: 'hidden' }}>{flag.text}</Text></View> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <ThemedText type="smallBold" numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 15, flexShrink: 1 }}>{n.name || 'Untitled'}</ThemedText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <CodeBadge node={n} />
              {counts ? <Text style={{ color: theme.textSecondary, fontSize: 11 }} numberOfLines={1}>{counts}</Text> : null}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
});
