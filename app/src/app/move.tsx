import { useT } from '@/lib/i18n';
import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from '@/components/icon';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Thumb } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { Button, PressableScale } from '@/components/ui';
import { useQuery } from '@/db';
import { getNode, getPath, listChildren, moveNode, pathLabel, subtreeIds } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { dialog } from '@/lib/dialog';
import { selection } from '@/lib/selection';

/** Pick a destination by drilling down; "Move Here" confirms the current level. */
export default function MoveScreen() {
  const t = useT();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const ids = (rawId ?? '').split(',').filter(Boolean);
  const id = ids[0];
  const theme = useTheme();
  const [dest, setDest] = useState<string | null>(null);

  const { data: node } = useQuery(() => getNode(id), [id]);
  const { data: blocked } = useQuery(async () => (await Promise.all(ids.map((x) => subtreeIds(x)))).flat(), [rawId]);
  const { data: here } = useQuery(() => listChildren(dest), [dest]);
  const { data: destPath } = useQuery(() => (dest ? getPath(dest) : Promise.resolve([])), [dest]);

  const options = (here ?? []).filter((n) => n.kind !== 'item' && !(blocked ?? []).includes(n.id));
  const alreadyHere = node ? node.parent_id === dest : false;

  const confirm = async () => {
    try {
      for (const x of ids) await moveNode(x, dest);
      selection.clear();
      router.back();
    } catch (e) {
      dialog('Cannot move', e instanceof Error ? e.message : String(e));
    }
  };

  // Opened from an old link or after the item was deleted: go home instead of showing an empty screen.
  if (!id || node === null) return <Redirect href="/" />;
  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <PressableScale onPress={() => router.back()} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ color: theme.accent, fontSize: 17 }}>{t('common.cancel')}</Text>
            </PressableScale>
          ),
        }}
      />
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={{ padding: 16, gap: 4 }}>
          <ThemedText themeColor="textSecondary" type="small">
            {ids.length > 1 ? `MOVING ${ids.length} ENTRIES TO` : `MOVING “${node?.name || 'Untitled'}” TO`}
          </ThemedText>
          <ThemedText type="smallBold" style={{ fontSize: 17 }}>
            {dest ? pathLabel(destPath ?? []) : 'Top level'}
          </ThemedText>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          {dest !== null ? (
            <PressableScale
              onPress={() => setDest(destPath && destPath.length > 1 ? destPath[destPath.length - 2].id : null)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 }}>
              <SymbolView name="chevron.left" size={16} tintColor={theme.accent} />
              <Text style={{ color: theme.accent, fontSize: 17 }}>{t('common.back')}</Text>
            </PressableScale>
          ) : null}
          {options.length === 0 ? (
            <ThemedText themeColor="textSecondary" style={{ padding: 16 }}>
              No places to go deeper here.
            </ThemedText>
          ) : (
            options.map((n) => (
              <PressableScale
                key={n.id}
                onPress={() => setDest(n.id)}
                scaleTo={0.985}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  marginHorizontal: 16,
                  marginBottom: 10,
                  borderRadius: 16,
                  backgroundColor: theme.backgroundElement,
                }}>
                <Thumb node={n} />
                <ThemedText type="smallBold" style={{ flex: 1, fontSize: 16 }} numberOfLines={1}>
                  {n.name || 'Untitled'}
                </ThemedText>
                <SymbolView name="chevron.right" size={14} tintColor={theme.textSecondary} />
              </PressableScale>
            ))
          )}
        </ScrollView>
        <View style={{ padding: 16 }}>
          <Button title={alreadyHere ? 'Already Here' : 'Move Here'} icon="arrow.down.to.line" disabled={alreadyHere} onPress={confirm} />
        </View>
      </View>
    </>
  );
}
