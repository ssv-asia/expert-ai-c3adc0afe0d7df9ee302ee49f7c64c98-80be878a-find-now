import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { FloatingBar } from '@/components/floating-bar';
import { NodeGrid, openNode } from '@/components/node-views';
import { NodeRowList, SmallGrid } from '@/components/node-rows';
import { TreeView } from '@/components/tree-view';
import { ViewSwitcher } from '@/components/view-switcher';
import { usePrefs } from '@/lib/prefs';
import { useInventory } from '@/lib/inventory';
import { TrackingSection } from '@/components/tracking';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, EmptyState, KindIcon, PressableScale, SectionHeader, SortButton, type SortMode } from '@/components/ui';
import { useQuery } from '@/db';
import { displayValue, getFieldValues, listFieldsForNode } from '@/db/fields';
import { deleteNode, getChildTagCounts, getNode, getPath, getTags, listChildren, restoreNodes, updateNode } from '@/db/nodes';
import { KIND_LABEL } from '@/db/types';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';
import { shareInventoryCsv, shareInventoryJson } from '@/lib/exchange';
import { usePhotoUri } from '@/lib/photos';
import { dialog } from '@/lib/dialog';
import { useT } from '@/lib/i18n';
import { toast } from '@/lib/toast';
import { makeCutoutNow, removeCutout } from '@/lib/cutout-job';
import { localMlSupported } from '@/lib/ml';
import { timeAgo, useNow } from '@/lib/time';

function Action({ icon, label, onPress, danger }: { icon: SFSymbol; label: string; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} style={{ alignItems: 'center', gap: 6, width: '25%', paddingVertical: 6 }} accessibilityLabel={label}>
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: theme.backgroundElement,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <SymbolView name={icon} size={22} tintColor={danger ? theme.danger : theme.text} />
      </View>
      <Text style={{ fontSize: 11, color: danger ? theme.danger : theme.text }} numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

export default function NodeDetail() {
  const t = useT();
  const prefs = usePrefs();
  const { inv, ready: invReady } = useInventory();
  const now = useNow();
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { data: node } = useQuery(() => getNode(id), [id]);
  const { data: path } = useQuery(() => getPath(id), [id]);
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>('manual');
  const [cutting, setCutting] = useState(false);
  const { data: allChildren } = useQuery(() => listChildren(id), [id]);
  const { data: children } = useQuery(() => listChildren(id, { tag: filterTag, sort }), [id, filterTag, sort]);
  const { data: childTags } = useQuery(() => getChildTagCounts(id), [id]);
  const { data: defs } = useQuery(() => listFieldsForNode(id), [id]);
  const { data: fieldValues } = useQuery(() => getFieldValues(id), [id]);
  const sortExtra = (defs ?? []).map((d) => ({ key: `field:${d.id}:${d.type === 'number' ? 'n' : 't'}`, label: `By ${d.name}` }));
  const { data: tags } = useQuery(() => getTags(id), [id]);
  const cut = usePhotoUri(node?.cutout_uri);
  const photo = usePhotoUri(node?.photo_uri);

  const confirmDelete = useCallback(() => {
    if (!node) return;
    const n = allChildren?.length ?? 0;
    const name = node.name || 'Untitled';
    const doDelete = async () => {
      const ids = await deleteNode(node.id);
      router.back();
      toast(t('toast.deleted', { name }), { label: t('toast.undo'), onPress: () => restoreNodes(ids) });
    };
    // Something with things inside it asks first; a single item is removed at once and can be brought back.
    if (n > 0) {
      dialog(`Delete “${name}”?`, `This also deletes everything inside it (${n} directly inside). You can undo this right after.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    } else {
      doDelete();
    }
  }, [node, allChildren, t]);

  const shareMenu = useCallback(() => {
    if (!node) return;
    dialog('Share', `Send “${node.name || 'Untitled'}” and everything inside it.`, [
      { text: 'Inventory file (with photos)', onPress: () => shareInventoryJson(node.id, true).catch((e) => dialog('Share failed', String(e?.message ?? e))) },
      { text: 'Spreadsheet (CSV)', onPress: () => shareInventoryCsv(node.id).catch((e) => dialog('Share failed', String(e?.message ?? e))) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [node]);

  if (node === undefined) return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  if (node === null) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center' }}>
        <EmptyState symbol="questionmark.circle" title="Not found" body="This item no longer exists." />
      </View>
    );
  }

  const ancestors = (path ?? []).slice(0, -1);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen
        options={{
          title: node.code ?? '',
          headerShadowVisible: false,
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 120 }}>
        {cut || photo ? (
          <View style={{ height: 240, marginHorizontal: 16, marginTop: 4, borderRadius: 22, overflow: 'hidden', backgroundColor: theme.backgroundElement }}>
            <Image source={{ uri: (cut ?? photo)! }} style={{ flex: 1 }} contentFit={cut ? 'contain' : 'cover'} transition={150} />
          </View>
        ) : null}

        <View style={{ padding: 16, gap: 10 }}>
          {ancestors.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
              {ancestors.map((a, i) => (
                <React.Fragment key={a.id}>
                  {i > 0 ? <SymbolView name="chevron.right" size={10} tintColor={theme.textSecondary} /> : null}
                  <PressableScale onPress={() => openNode(a.id)} scaleTo={0.95}>
                    <Text style={{ color: theme.textSecondary, fontSize: 14, fontWeight: '500' }}>{a.name || 'Untitled'}</Text>
                  </PressableScale>
                </React.Fragment>
              ))}
            </ScrollView>
          ) : null}

          {node.code ? (
            <ThemedText themeColor="textSecondary" style={{ fontSize: 14, fontWeight: '700', letterSpacing: 1.4 }}>{node.code}</ThemedText>
          ) : null}
          <ThemedText style={{ fontFamily: Fonts.serif, fontSize: node.code ? 34 : 42, lineHeight: node.code ? 38 : 46, fontWeight: '400', letterSpacing: -0.3 }}>
            {node.name || 'Untitled'}
          </ThemedText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <KindIcon kind={node.kind} size={16} />
            <ThemedText themeColor="textSecondary" type="small">
              {KIND_LABEL[node.kind]} · edited {timeAgo(node.updated_at)}
            </ThemedText>
          </View>

          {node.kind === 'item' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 }}>
              <ThemedText type="smallBold" themeColor="textSecondary">QUANTITY</ThemedText>
              <PressableScale
                onPress={() => updateNode(node.id, { qty: Math.max(1, node.qty - 1) })}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }}
                accessibilityLabel="Decrease quantity">
                <SymbolView name="minus" size={16} tintColor={theme.text} />
              </PressableScale>
              <ThemedText style={{ fontSize: 20, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>{node.qty}</ThemedText>
              <PressableScale
                onPress={() => updateNode(node.id, { qty: node.qty + 1 })}
                style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }}
                accessibilityLabel="Increase quantity">
                <SymbolView name="plus" size={16} tintColor={theme.text} />
              </PressableScale>
            </View>
          ) : null}

          {tags && tags.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {tags.map((t) => (
                <Chip key={t} dashed label={t} onPress={() => router.push('/search')} />
              ))}
            </View>
          ) : null}

          {(defs ?? []).filter((d) => fieldValues?.[d.id] !== undefined).map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
              <ThemedText themeColor="textSecondary">{d.name}</ThemedText>
              <ThemedText style={{ fontWeight: '600', flexShrink: 1, textAlign: 'right' }}>{displayValue(d.type, fieldValues![d.id])}</ThemedText>
            </View>
          ))}

          {node.notes ? <ThemedText themeColor="textSecondary">{node.notes}</ThemedText> : null}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingBottom: 8 }}>
          {localMlSupported && node.photo_uri ? (
            node.cutout_uri ? (
              <>
                <Action icon="pencil.tip" label={t('node.refine')} onPress={() => router.push({ pathname: '/cutout', params: { id: node.id } })} />
                <Action icon="photo.badge.checkmark" label={t('node.original')} onPress={() => removeCutout(node.id, node.cutout_uri!)} />
              </>
            ) : (
              <Action
                icon="scissors"
                label={cutting ? 'Working…' : 'Cut out'}
                onPress={async () => {
                  if (cutting) return;
                  setCutting(true);
                  try {
                    const done = await makeCutoutNow(node.id, node.photo_uri!, node.cutout_uri);
                    if (!done) dialog('No cut-out', 'Could not find a clear object in this photo.');
                  } catch (e) {
                    dialog('Cut-out failed', e instanceof Error ? e.message : String(e));
                  } finally {
                    setCutting(false);
                  }
                }}
              />
            )
          ) : null}
          <Action icon="pencil" label={t('node.edit')} onPress={() => router.push({ pathname: '/edit', params: { id: node.id } })} />
          <Action icon="arrow.up.right.square" label={t('node.move')} onPress={() => router.push({ pathname: '/move', params: { id: node.id } })} />
          <Action icon="qrcode" label={t('node.label')} onPress={() => router.push({ pathname: '/label', params: { id: node.id } })} />
          <Action icon="square.and.arrow.up" label={t('node.share')} onPress={shareMenu} />
          <Action icon="trash" label={t('node.delete')} danger onPress={confirmDelete} />
        </View>

        <TrackingSection node={node} />

        <SectionHeader
          title={allChildren && allChildren.length > 0 ? `Inside · ${allChildren.length}` : 'Inside'}
          right={allChildren && allChildren.length > 1 ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><ViewSwitcher mode={prefs.view} /><SortButton value={sort} onChange={setSort} extra={sortExtra} /></View> : undefined}
        />
        {childTags && childTags.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 14 }}>
            {childTags.map((t) => (
              <Chip key={t.tag} dashed label={`${t.tag} · ${t.count}`} selected={filterTag === t.tag} onPress={() => setFilterTag(filterTag === t.tag ? null : t.tag)} />
            ))}
          </ScrollView>
        ) : null}
        {children === undefined ? null : children.length === 0 && !filterTag ? (
          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            <ThemedText themeColor="textSecondary">Nothing inside yet.</ThemedText>
            <Button title={t('node.addHere')} icon="camera" onPress={() => showAddMenu(node.id, node.kind)} />
          </View>
        ) : children.length === 0 ? (
          <View style={{ paddingHorizontal: 16 }}>
            <ThemedText themeColor="textSecondary">Nothing with that tag here.</ThemedText>
          </View>
        ) : (() => {
          const kids = invReady ? children.map((c) => inv.byId.get(c.id)).filter((x): x is NonNullable<typeof x> => !!x) : [];
          if (!kids.length) return <NodeGrid nodes={children} />;
          if (prefs.view === 'cards') return <NodeGrid nodes={children} />;
          if (prefs.view === 'grid') return <SmallGrid nodes={kids} inv={inv} now={now} />;
          if (prefs.view === 'tree') return <TreeView inv={inv} now={now} rootId={node.id} />;
          return <NodeRowList nodes={kids} inv={inv} mode={prefs.view} now={now} />;
        })()}
      </ScrollView>
      <FloatingBar
        parentId={node.id}
        parentKind={node.kind}
        scopeId={node.id}
        placeholder={`Search in ${node.name || 'here'}`}
        safeBottom
        bottom={8}
      />
    </View>
  );
}
