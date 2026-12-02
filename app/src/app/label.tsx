import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Button, PressableScale } from '@/components/ui';
import { useQuery } from '@/db';
import { getNode } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { labelSpecFor, labelSpecsForSubtree, printLabels, shareLabelsPdf } from '@/lib/exchange';
import { nodeQrPayload, qrSvg } from '@/lib/qr';
import { dialog } from '@/lib/dialog';

export default function LabelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { data: node } = useQuery(() => getNode(id), [id]);
  const { data: spec } = useQuery(() => labelSpecFor(id), [id]);
  const { data: subtree } = useQuery(() => labelSpecsForSubtree(id), [id]);
  const [busy, setBusy] = useState(false);
  const xml = useMemo(() => qrSvg(nodeQrPayload(id), 8, 2), [id]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      dialog('Label failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const inside = Math.max(0, (subtree?.length ?? 0) - 1);

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => (
            <PressableScale onPress={() => router.back()}>
              <Text style={{ color: theme.accent, fontSize: 17 }}>Done</Text>
            </PressableScale>
          ),
        }}
      />
      <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={{ padding: 16, gap: 18, alignItems: 'center' }}>
        <View style={{ backgroundColor: '#fff', padding: 18, borderRadius: 24, alignItems: 'center', gap: 12, width: '100%' }}>
          <SvgXml xml={xml} width={240} height={240} />
          <Text style={{ fontSize: 24, fontWeight: '800', color: '#000', textAlign: 'center' }}>{node?.name || 'Untitled'}</Text>
          {spec?.path ? <Text style={{ fontSize: 13, color: '#555', textAlign: 'center' }}>{spec.path}</Text> : null}
        </View>
        <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Stick this on the box or shelf. Scan it from the Scan tab to jump straight here.
        </ThemedText>
        <View style={{ alignSelf: 'stretch', gap: 12 }}>
          <Button title="Print This Label" icon="printer" disabled={busy || !spec} onPress={() => run(() => printLabels([spec!]))} />
          <Button title="Share as PDF" icon="square.and.arrow.up" kind="secondary" disabled={busy || !spec} onPress={() => run(() => shareLabelsPdf([spec!]))} />
          {inside > 0 ? (
            <Button
              title={`Print Labels for Everything Inside (${inside + 1})`}
              icon="printer.dotmatrix"
              kind="secondary"
              disabled={busy}
              onPress={() => run(() => printLabels(subtree!))}
            />
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}
