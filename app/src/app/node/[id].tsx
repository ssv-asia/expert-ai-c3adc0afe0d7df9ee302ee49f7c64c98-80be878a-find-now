import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React, { useCallback } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { NodeGrid, openNode } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, EmptyState, KindIcon, PressableScale, SectionHeader } from '@/components/ui';
import { useQuery } from '@/db';
import { deleteNode, getNode, getPath, getTags, listChildren, updateNode } from '@/db/nodes';
import { KIND_LABEL } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';
import { shareInventoryCsv, shareInventoryJson } from '@/lib/exchange';
import { usePhotoUri } from '@/lib/photos';
import { dialog } from '@/lib/dialog';

function Action({ icon, label, onPress, danger }: { icon: SFSymbol; label: string; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  return (
    <PressableScale onPress={onPress} style={{ alignItems: 'center', gap: 6, width: 72 }} accessibilityLabel={label}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: theme.backgroundElement,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <SymbolView name={icon} size={22} tintColor={danger ? theme.danger : theme.accent} />
      </View>
      <Text style={{ fontSize: 12, color: danger ? theme.danger : theme.text }}>{label}</Text>
    </PressableScale>
  );
}

export default function NodeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { data: node } = useQuery(() => getNode(id), [id]);
  const { data: path } = useQuery(() => getPath(id), [id]);
  const { data: children } = useQuery(() => listChildren(id), [id]);
  const { data: tags } = useQuery(() => getTags(id), [id]);
  const cut = usePhotoUri(node?.cutout_uri);
  const photo = usePhotoUri(node?.photo_uri);

  const confirmDelete = useCallback(() => {
    if (!node) return;
    const n = children?.length ?? 0;
    dialog(
      `Delete “${node.name || 'Untitled'}”?`,
      n > 0 ? `This also deletes everything inside it (${n} directly inside).` : 'This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteNode(node.id);
            router.back();
          },
        },
      ],
    );
  }, [node, children]);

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
    <>
      <Stack.Screen
        options={{
          title: node.name || 'Untitled',
          headerRight: () => (
            <PressableScale onPress={() => showAddMenu(node.id, node.kind)} accessibilityLabel="Add inside">
              <SymbolView name="plus.circle.fill" size={26} tintColor={theme.accent} />
            </PressableScale>
          ),
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 80 }}>
        {cut || photo ? (
          <View style={{ height: 280, backgroundColor: cut ? theme.accentSoft : theme.backgroundSelected }}>
            <Image
              source={{ uri: (cut ?? photo)! }}
              style={{ flex: 1, margin: cut ? 16 : 0 }}
              contentFit={cut ? 'contain' : 'cover'}
              transition={150}
            />
          </View>
        ) : null}

        <View style={{ padding: 16, gap: 10 }}>
          {ancestors.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
              {ancestors.map((a, i) => (
                <React.Fragment key={a.id}>
                  {i > 0 ? <SymbolView name="chevron.right" size={10} tintColor={theme.textSecondary} /> : null}
                  <PressableScale onPress={() => openNode(a.id)} scaleTo={0.95}>
                    <Text style={{ color: theme.accent, fontSize: 14, fontWeight: '500' }}>{a.name || 'Untitled'}</Text>
                  </PressableScale>
                </React.Fragment>
              ))}
            </ScrollView>
          ) : null}

          <ThemedText style={{ fontSize: 30, lineHeight: 36, fontWeight: '800' }}>{node.name || 'Untitled'}</ThemedText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <KindIcon kind={node.kind} size={16} />
            <ThemedText themeColor="textSecondary" type="small">
              {KIND_LABEL[node.kind]}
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
                <Chip key={t} label={t} onPress={() => router.navigate('/search')} />
              ))}
            </View>
          ) : null}

          {node.notes ? <ThemedText themeColor="textSecondary">{node.notes}</ThemedText> : null}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8, paddingBottom: 8 }}>
          <Action icon="pencil" label="Edit" onPress={() => router.push({ pathname: '/edit', params: { id: node.id } })} />
          <Action icon="arrow.up.right.square" label="Move" onPress={() => router.push({ pathname: '/move', params: { id: node.id } })} />
          <Action icon="qrcode" label="Label" onPress={() => router.push({ pathname: '/label', params: { id: node.id } })} />
          <Action icon="square.and.arrow.up" label="Share" onPress={shareMenu} />
          <Action icon="trash" label="Delete" danger onPress={confirmDelete} />
        </View>

        <SectionHeader title={children && children.length > 0 ? `Inside · ${children.length}` : 'Inside'} />
        {children === undefined ? null : children.length === 0 ? (
          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            <ThemedText themeColor="textSecondary">Nothing inside yet.</ThemedText>
            <Button title="Add Something Here" icon="camera" onPress={() => showAddMenu(node.id, node.kind)} />
          </View>
        ) : (
          <NodeGrid nodes={children} />
        )}
      </ScrollView>
    </>
  );
}
