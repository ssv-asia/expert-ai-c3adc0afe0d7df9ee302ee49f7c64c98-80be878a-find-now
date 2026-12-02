import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { KindIcon, PressableScale } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { pathLabel } from '@/db/nodes';
import type { NodeRow, NodeWithCount } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { usePhotoUri } from '@/lib/photos';

export const GRID_GAP = 14;
export const GRID_PADDING = 16;

export function openNode(id: string) {
  router.push({ pathname: '/node/[id]', params: { id } });
}

/**
 * Visual tile. If a background-removed cut-out exists it floats on a soft tinted
 * backdrop (the BoxRay-style look); otherwise the photo fills the tile.
 */
export function NodeTile({ node, width }: { node: NodeWithCount; width: number }) {
  const theme = useTheme();
  const cut = usePhotoUri(node.cutout_uri);
  const photo = usePhotoUri(node.photo_uri);
  const hasChildren = node.child_count > 0;
  return (
    <PressableScale
      onPress={() => openNode(node.id)}
      style={[
        styles.tile,
        { width, height: width * 1.08, backgroundColor: theme.backgroundElement, shadowColor: theme.shadow },
      ]}>
      <View style={styles.tileMedia}>
        {cut ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.accentSoft, padding: 12 }]}>
            <Image source={{ uri: cut }} style={StyleSheet.absoluteFill} contentFit="contain" transition={120} />
          </View>
        ) : photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={120} />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: theme.accentSoft }]}>
            <KindIcon kind={node.kind} size={44} color={theme.accent} />
          </View>
        )}
        {hasChildren ? (
          <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>{node.child_count}</Text>
          </View>
        ) : null}
        {node.kind === 'item' && node.qty > 1 ? (
          <View style={[styles.badge, { backgroundColor: theme.accent, left: 8, right: undefined }]}>
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>×{node.qty}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.tileText}>
        <ThemedText type="smallBold" numberOfLines={2} style={{ fontSize: 15, lineHeight: 19 }}>
          {node.name || 'Untitled'}
        </ThemedText>
      </View>
    </PressableScale>
  );
}

export function NodeGrid({ nodes }: { nodes: NodeWithCount[] }) {
  const { width: screen } = useWindowDimensions();
  const columns = screen >= 700 ? 3 : 2;
  const tileW = (screen - GRID_PADDING * 2 - GRID_GAP * (columns - 1)) / columns;
  return (
    <View style={styles.grid}>
      {nodes.map((n) => (
        <NodeTile key={n.id} node={n} width={tileW} />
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

export function NodeRowItem({ node, path }: { node: NodeRow; path: NodeRow[] }) {
  const theme = useTheme();
  return (
    <PressableScale
      onPress={() => openNode(node.id)}
      scaleTo={0.985}
      style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
      <Thumb node={node} />
      <View style={{ flex: 1, gap: 2 }}>
        <ThemedText type="smallBold" style={{ fontSize: 16 }} numberOfLines={1}>
          {node.name || 'Untitled'}
        </ThemedText>
        <ThemedText themeColor="textSecondary" type="small" numberOfLines={2}>
          {path.length > 1 ? pathLabel(path, false) : 'Top level'}
        </ThemedText>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, paddingHorizontal: GRID_PADDING },
  tile: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  tileMedia: { flex: 1 },
  tileText: { paddingHorizontal: 12, paddingVertical: 10, minHeight: 52, justifyContent: 'center' },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: 12,
    marginHorizontal: GRID_PADDING,
    marginBottom: 10,
    borderRadius: Radius.md,
  },
});
