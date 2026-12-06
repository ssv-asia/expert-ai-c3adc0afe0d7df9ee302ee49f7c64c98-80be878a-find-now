import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { KindIcon, PressableScale } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import type { NodeRow, NodeWithCount } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { useCutoutBusy } from '@/lib/cutout-busy';
import { usePhotoUri } from '@/lib/photos';

export const GRID_GAP = 14;
export const GRID_PADDING = 16;

export function openNode(id: string) {
  router.push({ pathname: '/node/[id]', params: { id } });
}

/**
 * Visual tile, BoxRay style: no card chrome. The picture (or a background-removed
 * cut-out) sits directly on the page with rounded corners, the name underneath.
 */
export function NodeTile({ node, width, aspect = 1, subtitle, flag }: { node: NodeWithCount; width: number; aspect?: number; subtitle?: string; flag?: string | null }) {
  const theme = useTheme();
  const cut = usePhotoUri(node.cutout_uri);
  const photo = usePhotoUri(node.photo_uri);
  const working = useCutoutBusy(node.id);
  const [ratio, setRatio] = React.useState(aspect);
  const height = width * ratio;
  return (
    <PressableScale onPress={() => openNode(node.id)} style={{ width, marginBottom: 18 }} accessibilityLabel={node.name || 'Untitled'}>
      <View style={[styles.media, { height, backgroundColor: cut ? 'transparent' : theme.backgroundElement }]}>
        {cut ? (
          <Image source={{ uri: cut }} style={StyleSheet.absoluteFill} contentFit="contain" transition={120} />
        ) : photo ? (
          <Image
            source={{ uri: photo }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={120}
            onLoad={(e) => {
              const { width: w, height: h } = e.source;
              if (w && h) setRatio(Math.min(1.35, Math.max(0.8, h / w)));
            }}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <KindIcon kind={node.kind} size={44} color={theme.textSecondary} />
          </View>
        )}
        {working ? (
          <View style={[styles.badge, { backgroundColor: theme.backgroundElement, left: 8, right: 'auto', top: 'auto', bottom: 8, minWidth: 28, height: 28 }]} accessibilityLabel="Cutting out">
            <ActivityIndicator size="small" />
          </View>
        ) : null}
        {node.child_count > 0 ? (
          <View style={[styles.badge, { backgroundColor: theme.accent }]}>
            <Text style={{ color: theme.onAccent, fontSize: 12, fontWeight: '700' }}>{node.child_count}</Text>
          </View>
        ) : null}
        {node.kind === 'item' && node.qty > 1 ? (
          <View style={[styles.badge, { backgroundColor: theme.accent, left: 8, right: 'auto' }]}>
            <Text style={{ color: theme.onAccent, fontSize: 12, fontWeight: '700' }}>×{node.qty}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.tileText}>
        {node.code ? (
          <ThemedText themeColor="textSecondary" type="smallBold" style={{ fontSize: 12, letterSpacing: 0.6 }}>
            {node.code}
          </ThemedText>
        ) : null}
        <ThemedText type="smallBold" numberOfLines={2} style={{ fontSize: 15, lineHeight: 19 }}>
          {node.name || 'Untitled'}
        </ThemedText>
        {subtitle ? (
          <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16 }}>
            {subtitle}
          </ThemedText>
        ) : null}
        {flag ? (
          <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>{flag}</Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** Two- or three-column masonry: tiles keep their own picture's proportions. */
export function NodeGrid<T extends NodeWithCount>({ nodes, subtitleFor, flagFor }: { nodes: T[]; subtitleFor?: (n: T) => string | undefined; flagFor?: (n: T) => string | null }) {
  const { width: screen } = useWindowDimensions();
  const columns = screen >= 700 ? 3 : 2;
  const avail = Math.min(screen, 640);
  const tileW = (avail - GRID_PADDING * 2 - GRID_GAP * (columns - 1)) / columns;
  const cols: T[][] = Array.from({ length: columns }, () => []);
  nodes.forEach((n, i) => cols[i % columns].push(n));
  return (
    <View style={styles.grid}>
      {cols.map((col, ci) => (
        <View key={ci} style={{ width: tileW }}>
          {col.map((n) => (
            <NodeTile key={n.id} node={n} width={tileW} subtitle={subtitleFor?.(n)} flag={flagFor?.(n)} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function Thumb({ node, size = 52 }: { node: NodeRow; size?: number }) {
  const theme = useTheme();
  const cutUri = usePhotoUri(node.cutout_uri);
  const photoUri = usePhotoUri(node.photo_uri);
  const uri = cutUri ?? photoUri;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Radius.sm,
        overflow: 'hidden',
        backgroundColor: theme.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit={node.cutout_uri ? 'contain' : 'cover'} />
      ) : (
        <KindIcon kind={node.kind} color={theme.accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: GRID_GAP, paddingHorizontal: GRID_PADDING, alignItems: 'flex-start' },
  media: { borderRadius: Radius.md, overflow: 'hidden' },
  tileText: { paddingTop: 8, paddingHorizontal: 2, gap: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
