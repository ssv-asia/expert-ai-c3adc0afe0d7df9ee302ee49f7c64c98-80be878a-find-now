import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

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
import { dialog } from '@/lib/dialog';
import { toast } from '@/lib/toast';
import { selection, useSelection } from '@/lib/selection';
import { deleteNode, duplicateNode, restoreNodes, updateNode } from '@/db/nodes';

const LENT = '#F08A00';

/**
 * Small picture: the cut-out if there is one, else the photo. With no picture it is a plain coloured tile
 * (the box colour, or a soft grey) with the kind icon, so a name and a colour are enough.
 */
export function SmallThumb({ node, size }: { node: InvNode; size: number }) {
  const theme = useTheme();
  const cut = usePhotoUri(node.cutout_uri);
  const photo = usePhotoUri(node.photo_uri);
  const uri = cut ?? photo;
  const c = boxColor(node.color);
  const radius = uri ? Math.max(8, size * 0.2) : node.kind === 'item' ? Math.max(8, size * 0.2) : size / 2;
  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: uri ? theme.backgroundSelected : (c ?? theme.backgroundSelected), alignItems: 'center', justifyContent: 'center' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} contentFit={cut ? 'contain' : 'cover'} /> : <KindIcon kind={node.kind} size={Math.round(size * 0.5)} color={c ? '#FFFFFF' : theme.textSecondary} />}
      {uri && c ? <View style={{ position: 'absolute', right: 3, bottom: 3, width: Math.max(8, size * 0.2), height: Math.max(8, size * 0.2), borderRadius: 99, backgroundColor: c, borderWidth: 1.5, borderColor: theme.backgroundElement }} /> : null}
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

/** The "…" menu on a row: the things you do most, one tap away (also the quick way to manage things on a computer). */
export function nodeMenu(node: InvNode, t: (k: string, v?: Record<string, string | number>) => string, onRename?: () => void) {
  const name = node.name || 'Untitled';
  dialog(name, undefined, [
    { text: t('menu.open'), onPress: () => openNode(node.id) },
    ...(onRename ? [{ text: t('menu.rename'), onPress: onRename }] : []),
    { text: t('menu.select'), onPress: () => selection.start(node.id) },
    { text: t('menu.duplicate'), onPress: async () => { await duplicateNode(node.id); toast(t('toast.duplicated', { name })); } },
    { text: t('node.edit'), onPress: () => router.push({ pathname: '/edit', params: { id: node.id } }) },
    { text: t('node.move'), onPress: () => router.push({ pathname: '/move', params: { id: node.id } }) },
    { text: t('node.label'), onPress: () => router.push({ pathname: '/label', params: { id: node.id } }) },
    {
      text: t('node.delete'),
      style: 'destructive',
      onPress: async () => {
        const ids = await deleteNode(node.id);
        toast(t('toast.deleted', { name }), { label: t('toast.undo'), onPress: () => restoreNodes(ids) });
      },
    },
    { text: t('menu.cancel'), style: 'cancel' },
  ]);
}

/** One row in the list, detailed and compact views. */
export function NodeRowView({ node, inv, mode, now, last }: { node: InvNode; inv: Inventory; mode: Mode; now: number; last?: boolean }) {
  const theme = useTheme();
  const t = useT();
  const [renaming, setRenaming] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const startRename = () => { setDraft(node.name); setRenaming(true); };
  const finishRename = (save: boolean) => {
    setRenaming(false);
    const v = draft.trim();
    if (save && v && v !== node.name) updateNode(node.id, { name: v });
  };
  const sel = useSelection();
  const selecting = sel.active;
  const picked = sel.ids.includes(node.id);
  const flagFor = useFlag();
  const countsText = useCountsText();
  const flag = flagFor(node, now);
  const counts = countsText(inv, node);
  const path = node.ancestors.length ? pathOf(inv, node).slice(0, -1).map((p) => p.name).join(' › ') : '';
  const size = mode === 'compact' ? 30 : mode === 'detailed' ? 76 : 46;
  const prev = mode === 'detailed' && node.kind !== 'item' ? previewNames(inv, node, 4) : null;
  return (
    <View style={[styles.row, { paddingVertical: mode === 'compact' ? 8 : 14, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
      {selecting ? (picked ? <SymbolView name="checkmark.circle.fill" size={24} tintColor={theme.accent} /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: theme.textSecondary }} />) : null}
      <PressableScale
        onPress={() => (selecting ? selection.toggle(node.id) : openNode(node.id))}
        onLongPress={() => (selecting ? selection.toggle(node.id) : selection.start(node.id))}
        scaleTo={0.99}
        accessibilityLabel={`${node.name || 'Untitled'}${node.code ? ', ' + node.code : ''}${counts ? ', ' + counts : ''}`}
        style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <SmallThumb node={node} size={size} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {renaming ? (
              <TextInput
                value={draft}
                onChangeText={setDraft}
                autoFocus
                selectTextOnFocus
                onSubmitEditing={() => finishRename(true)}
                onBlur={() => finishRename(true)}
                onKeyPress={(e: any) => { if (e.nativeEvent?.key === 'Escape') finishRename(false); }}
                accessibilityLabel={t('menu.rename')}
                style={{ flex: 1, minWidth: 0, color: theme.text, fontSize: mode === 'compact' ? 16 : 18, fontWeight: '700', paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8, backgroundColor: theme.backgroundSelected, outlineStyle: 'none' } as any}
              />
            ) : (
              <ThemedText numberOfLines={1} style={{ fontSize: mode === 'compact' ? 16 : 18, lineHeight: 23, fontWeight: '700', flexShrink: 1 }}>{node.name || 'Untitled'}</ThemedText>
            )}
            <CodeBadge node={node} />
          </View>
          {mode !== 'compact' ? (
            <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 19 }}>
              {t('row.modified', { when: timeAgo(node.updated_at) })}
            </ThemedText>
          ) : null}
          {counts && mode === 'list' ? <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 19 }}>{counts}</ThemedText> : null}
          {mode === 'detailed' ? (
            <>
              {path ? <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 13, lineHeight: 17 }}>{path}</ThemedText> : null}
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
          {flag ? <Text style={{ color: flag.color, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>{flag.text}</Text> : null}
        </View>
        {mode === 'compact' && counts ? <ThemedText themeColor="textSecondary" style={{ fontSize: 13 }} numberOfLines={1}>{counts}</ThemedText> : null}
      </PressableScale>
      {selecting ? null : node.kind !== 'item' ? <SymbolView name="shippingbox" size={22} tintColor={theme.textSecondary} /> : null}
      {selecting ? null : <PressableScale onPress={() => nodeMenu(node, t, () => setTimeout(startRename, 220))} accessibilityLabel={t('menu.more', { name: node.name || 'Untitled' })} hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
        <SymbolView name="ellipsis" size={20} tintColor={theme.text} />
      </PressableScale>}
    </View>
  );
}

/** Rows grouped in one rounded card, like the lists people are used to. */
export function NodeRowList({ nodes, inv, mode, now }: { nodes: InvNode[]; inv: Inventory; mode: Mode; now: number }) {
  const theme = useTheme();
  return (
    <View style={{ marginHorizontal: 16, borderRadius: 22, backgroundColor: theme.backgroundElement, paddingLeft: 16, paddingRight: 6, overflow: 'hidden' }}>
      {nodes.map((n, i) => <NodeRowView key={n.id} node={n} inv={inv} mode={mode} now={now} last={i === nodes.length - 1} />)}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
