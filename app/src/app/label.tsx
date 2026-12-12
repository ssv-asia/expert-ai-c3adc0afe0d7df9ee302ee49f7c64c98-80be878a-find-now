import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Switch } from '@/components/switch';
import { SvgXml } from 'react-native-svg';

import { SymbolView } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, PressableScale, SectionHeader } from '@/components/ui';
import { useQuery } from '@/db';
import { getNode } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import {
  LABEL_LAYOUTS,
  LABEL_SIZES,
  labelSpecFor,
  labelSpecsForSubtree,
  printLabels,
  shareLabelsPdf,
  type LabelLayout,
  type LabelSize,
} from '@/lib/exchange';
import { nodeQrPayload, qrSvg } from '@/lib/qr';
import { dialog } from '@/lib/dialog';

export default function LabelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const all = id === 'all';
  const theme = useTheme();
  const { data: node } = useQuery(() => (all ? Promise.resolve(null) : getNode(id)), [id]);
  const { data: spec } = useQuery(() => (all ? Promise.resolve(null) : labelSpecFor(id)), [id]);
  const [size, setSize] = useState<LabelSize>('medium');
  const [layout, setLayout] = useState<LabelLayout>('grid');
  const [copies, setCopies] = useState(1);
  const [withItems, setWithItems] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: batch } = useQuery(() => labelSpecsForSubtree(all ? null : id, withItems), [id, withItems]);
  const xml = useMemo(() => qrSvg(nodeQrPayload(id), 8, 2), [id]);
  const opts = { size, copies, layout };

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

  const count = (batch?.length ?? 0) * copies;
  const stepBtn = { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.backgroundSelected, alignItems: 'center' as const, justifyContent: 'center' as const };

  // Opened from an old link or after the item was deleted: go home instead of showing an empty screen.
  if (!id || (!all && node === null)) return <Redirect href="/" />;
  return (
    <>
      <Stack.Screen
        options={{
          title: all ? 'Labels for All Boxes' : 'QR Label',
          headerLeft: () => (
            <PressableScale onPress={() => router.back()} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ color: theme.text, fontSize: 17 }}>Done</Text>
            </PressableScale>
          ),
        }}
      />
      <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 60 }}>
        {!all ? (
          <>
            <View style={{ backgroundColor: '#fff', padding: 18, borderRadius: 24, alignItems: 'center', gap: 10, borderWidth: 1, borderColor: theme.border }}>
              <SvgXml xml={xml} width={220} height={220} />
              {node?.code ? <Text style={{ fontSize: 28, fontWeight: '800', color: '#000', letterSpacing: 1 }}>{node.code}</Text> : null}
              <Text style={{ fontSize: 22, fontWeight: '800', color: '#000', textAlign: 'center' }}>{node?.name || 'Untitled'}</Text>
              {spec?.path ? <Text style={{ fontSize: 13, color: '#555', textAlign: 'center' }}>{spec.path}</Text> : null}
            </View>
            <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
              Stick this on the box or shelf. Scan it from the Scan tab to jump straight to it.
            </ThemedText>
          </>
        ) : (
          <ThemedText themeColor="textSecondary">
            Print a QR label for every place and box in your inventory, ready to stick on. Each one opens the right page when scanned.
          </ThemedText>
        )}

        <View>
          <View style={{ marginHorizontal: -16 }}>
            <SectionHeader title="Label size" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(LABEL_SIZES) as LabelSize[]).map((k) => (
              <Chip key={k} label={LABEL_SIZES[k].title} selected={size === k} onPress={() => setSize(k)} />
            ))}
          </View>
          <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 6 }}>{LABEL_SIZES[size].w} × {LABEL_SIZES[size].h} mm</Text>
        </View>

        <View>
          <View style={{ marginHorizontal: -16 }}>
            <SectionHeader title="Layout" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(LABEL_LAYOUTS) as LabelLayout[]).map((k) => (
              <Chip key={k} label={LABEL_LAYOUTS[k]} selected={layout === k} onPress={() => setLayout(k)} />
            ))}
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <ThemedText type="smallBold" themeColor="textSecondary">COPIES OF EACH</ThemedText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <PressableScale onPress={() => setCopies(Math.max(1, copies - 1))} style={stepBtn} accessibilityLabel="Fewer copies">
              <SymbolView name="minus" size={16} tintColor={theme.text} />
            </PressableScale>
            <ThemedText style={{ fontSize: 20, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>{copies}</ThemedText>
            <PressableScale onPress={() => setCopies(Math.min(20, copies + 1))} style={stepBtn} accessibilityLabel="More copies">
              <SymbolView name="plus" size={16} tintColor={theme.text} />
            </PressableScale>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <ThemedText style={{ flex: 1 }}>Include items too</ThemedText>
          <Switch value={withItems} onValueChange={setWithItems} />
        </View>

        <View style={{ gap: 12 }}>
          {!all && spec ? (
            <Button title="Print This Label" icon="printer" disabled={busy} onPress={() => run(() => printLabels([spec], opts))} />
          ) : null}
          <Button
            title={all ? `Print ${count} Label${count === 1 ? '' : 's'}` : `Print Everything Inside (${count})`}
            icon="printer.dotmatrix"
            kind={all ? 'primary' : 'secondary'}
            disabled={busy || !batch || batch.length === 0}
            onPress={() => run(() => printLabels(batch!, opts))}
          />
          <Button
            title="Share as PDF"
            icon="square.and.arrow.up"
            kind="secondary"
            disabled={busy || !batch || batch.length === 0}
            onPress={() => run(() => shareLabelsPdf(all || !spec ? batch! : [spec], opts))}
          />
        </View>
      </ScrollView>
    </>
  );
}
