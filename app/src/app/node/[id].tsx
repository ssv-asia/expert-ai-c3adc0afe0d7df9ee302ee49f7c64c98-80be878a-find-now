import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { boxColor } from '@/constants/box-colors';
import { Card } from '@/components/sheet';
import { Fold } from '@/components/fold';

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

/** A card with a coloured square icon and a title, like an attribute in the apps people already know. */
function AttrCard({ kind, title, children }: { kind: 'text' | 'number'; title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Card style={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 40, height: 40, borderRadius: 6, backgroundColor: kind === 'number' ? '#3478F6' : '#00B400', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: kind === 'number' ? 15 : 17 }}>{kind === 'number' ? '123' : 'Tт'}</Text>
        </View>
        <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600', flex: 1 }} numberOfLines={1}>{title}</Text>
      </View>
      {children}
    </Card>
  );
}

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
  const insets = useSafeAreaInsets();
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
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 200 }}>
        {cut || photo ? (
          <View style={{ height: 280, backgroundColor: theme.backgroundElement }}>
            <Image source={{ uri: (cut ?? photo)! }} style={{ flex: 1 }} contentFit={cut ? 'contain' : 'cover'} transition={150} />
          </View>
        ) : null}
        <View style={{ position: cut || photo ? 'absolute' : 'relative', top: 0, left: 0, right: 0, paddingTop: insets.top + 8, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 + insets.top }}>
          <PressableScale onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Back" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: cut || photo ? '#00000066' : 'transparent' }}>
            <SymbolView name="chevron.left" size={24} tintColor={cut || photo ? '#fff' : theme.text} />
          </PressableScale>
          <PressableScale onPress={() => router.push({ pathname: '/edit', params: { id: node.id } })} accessibilityLabel={t('node.edit')} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: cut || photo ? '#00000066' : 'transparent' }}>
            <SymbolView name="pencil" size={22} tintColor={cut || photo ? '#fff' : theme.text} />
          </PressableScale>
        </View>

        <View style={{ padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {boxColor(node.color) ? <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: boxColor(node.color)! }} /> : null}
            <ThemedText style={{ flexShrink: 1, fontFamily: Fonts.serif, fontSize: 40, lineHeight: 46, fontWeight: '700', letterSpacing: -0.3 }}>
              {node.name || 'Untitled'}
            </ThemedText>
          </View>
          {node.code ? (
            <ThemedText themeColor="textSecondary" style={{ fontSize: 14, fontWeight: '800', letterSpacing: 1.4 }}>{node.code}</ThemedText>
          ) : null}

          {node.kind === 'item' ? (
            <AttrCard kind="number" title={t('attr.amount')}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, paddingVertical: 4 }}>
                <PressableScale
                  onPress={() => updateNode(node.id, { qty: Math.max(0, node.qty - 1) })}
                  style={{ width: 90, height: 90, borderRadius: 14, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}
                  accessibilityLabel="Decrease quantity">
                  <SymbolView name="minus" size={30} tintColor={theme.text} />
                </PressableScale>
                <ThemedText style={{ fontSize: 48, lineHeight: 56, fontWeight: '800', minWidth: 56, textAlign: 'center' }}>{node.qty}</ThemedText>
                <PressableScale
                  onPress={() => updateNode(node.id, { qty: node.qty + 1 })}
                  style={{ width: 90, height: 90, borderRadius: 14, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}
                  accessibilityLabel="Increase quantity">
                  <SymbolView name="plus" size={30} tintColor={theme.text} />
                </PressableScale>
              </View>
            </AttrCard>
          ) : null}

          {node.kind === 'item' || node.notes ? (
            <AttrCard kind="text" title={t('attr.description')}>
              <ThemedText themeColor="textSecondary" style={{ fontSize: 17, lineHeight: 25, fontStyle: node.notes ? 'normal' : 'italic', minHeight: node.notes ? undefined : 40 }}>{node.notes || t('attr.none')}</ThemedText>
            </AttrCard>
          ) : null}

          {(defs ?? []).filter((d) => fieldValues?.[d.id] !== undefined).map((d) => (
            <AttrCard key={d.id} kind={d.type === 'number' ? 'number' : 'text'} title={d.name}>
              <ThemedText style={{ fontSize: 17, lineHeight: 25, fontWeight: '600' }}>{displayValue(d.type, fieldValues![d.id])}</ThemedText>
            </AttrCard>
          ))}

          {tags && tags.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {tags.map((g) => (
                <Chip key={g} dashed label={g} onPress={() => router.push('/search')} />
              ))}
            </View>
          ) : null}

          {ancestors.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center', paddingVertical: 10 }}>
              <Text style={{ color: theme.textSecondary, fontSize: 15 }}>{t('node.located')}</Text>
              {ancestors.map((a, i) => (
                <React.Fragment key={a.id}>
                  {i > 0 ? <SymbolView name="chevron.right" size={10} tintColor={theme.textSecondary} /> : null}
                  <PressableScale onPress={() => openNode(a.id)} scaleTo={0.95} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {boxColor(a.color) ? <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: boxColor(a.color)! }} /> : null}
                    <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{a.name || 'Untitled'}</Text>
                  </PressableScale>
                </React.Fragment>
              ))}
            </ScrollView>
          ) : null}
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
          <Action icon="arrow.up.right.square" label={t('node.move')} onPress={() => router.push({ pathname: '/move', params: { id: node.id } })} />
        </View>

        <Fold id="tracking" title={t('node.tracking')} summary={`${node.status === 'lent' ? t('lent.out') + ' · ' : ''}${node.last_seen_at ? 'Last seen ' + timeAgo(node.last_seen_at) : 'Not checked yet'}`} defaultOpen>
          <TrackingSection node={node} />
        </Fold>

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
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom, flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.background }}>
        {([['trash', t('node.delete'), confirmDelete], ['printer', t('node.label'), () => router.push({ pathname: '/label', params: { id: node.id } })], ['square.and.arrow.up', t('node.share'), shareMenu], ['pencil', t('node.edit'), () => router.push({ pathname: '/edit', params: { id: node.id } })]] as const).map(([ic, label, fn]) => (
          <PressableScale key={ic} onPress={fn} accessibilityLabel={label} style={{ height: 60, flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <SymbolView name={ic} size={26} tintColor={theme.text} />
          </PressableScale>
        ))}
      </View>
      <FloatingBar
        parentId={node.id}
        parentKind={node.kind}
        scopeId={node.id}
        placeholder={`Search in ${node.name || 'here'}`}
        bottom={insets.bottom + 68}
      />
    </View>
  );
}
