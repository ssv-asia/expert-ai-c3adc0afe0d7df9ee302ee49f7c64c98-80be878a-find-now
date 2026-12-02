import React from 'react';
import { Text, View } from 'react-native';

import { KindIcon, PressableScale } from '@/components/ui';
import { Thumb, openNode } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import type { TreeRow } from '@/lib/inventory';
import { timeAgo } from '@/lib/time';

/** Split a name around the matched words so they can be shown in bold. */
function Highlighted({ text, tokens, bold }: { text: string; tokens: string[]; bold: boolean }) {
  const theme = useTheme();
  if (!tokens.length) return <Text style={{ color: theme.text, fontWeight: bold ? '700' : '500' }}>{text}</Text>;
  const re = new RegExp(`(${tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  const parts = text.split(re);
  return (
    <Text style={{ color: theme.text, fontWeight: bold ? '700' : '500' }}>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <Text key={i} style={{ backgroundColor: theme.backgroundSelected, fontWeight: '800' }}>{p}</Text>
        ) : (
          <Text key={i}>{p}</Text>
        ),
      )}
    </Text>
  );
}

/**
 * Search results as an outline: every hit sits under the places and boxes that hold it,
 * indented one step per level, so "where is it" reads at a glance.
 */
export function OutlineResults({ rows, query }: { rows: TreeRow[]; query: string }) {
  const theme = useTheme();
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      {rows.map(({ node, depth, hit }) => (
        <PressableScale
          key={node.id}
          onPress={() => openNode(node.id)}
          scaleTo={0.99}
          accessibilityLabel={`${node.name}${depth ? `, level ${depth + 1}` : ''}`}
          style={{ marginLeft: depth * 22, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: hit ? 8 : 6 }}>
          {depth > 0 ? <View style={{ position: 'absolute', left: -12, top: 0, bottom: 0, width: 1, backgroundColor: theme.border }} /> : null}
          {hit ? <Thumb node={node} size={hit ? 46 : 28} /> : <KindIcon kind={node.kind} size={18} color={theme.textSecondary} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Highlighted text={node.name || 'Untitled'} tokens={hit ? tokens : []} bold={hit} />
            {hit ? (
              <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 12.5 }}>
                {[node.code, node.last_seen_at ? `seen ${timeAgo(node.last_seen_at)}` : null].filter(Boolean).join(' · ')}
              </ThemedText>
            ) : null}
          </View>
        </PressableScale>
      ))}
    </View>
  );
}
