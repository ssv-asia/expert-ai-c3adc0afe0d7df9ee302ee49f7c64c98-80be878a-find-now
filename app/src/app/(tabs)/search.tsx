import { SymbolView } from '@/components/icon';
import React, { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import { NodeRowItem } from '@/components/node-views';
import { TabScreen } from '@/components/screen';
import { Chip, EmptyState } from '@/components/ui';
import { useQuery } from '@/db';
import { getAllTagsWithCounts, search } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';

export default function FindScreen() {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);

  const { data: tags } = useQuery(getAllTagsWithCounts, []);
  const { data: hits } = useQuery(() => search(q, tag), [q, tag]);
  const searching = q.trim().length > 0 || tag !== null;

  return (
    <TabScreen title="Find">
      <View
        style={{
          marginHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: theme.backgroundSelected,
          borderRadius: 12,
          paddingHorizontal: 12,
          height: 44,
        }}>
        <SymbolView name="magnifyingglass" size={16} tintColor={theme.textSecondary} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Where is my…"
          placeholderTextColor={theme.textSecondary}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={{ flex: 1, fontSize: 17, color: theme.text }}
          accessibilityLabel="Search"
        />
      </View>

      {tags && tags.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16 }}>
          {tags.map((t) => (
            <Chip
              key={t.tag}
              label={`${t.tag} · ${t.count}`}
              selected={tag === t.tag}
              onPress={() => setTag(tag === t.tag ? null : t.tag)}
            />
          ))}
        </ScrollView>
      ) : (
        <View style={{ height: 16 }} />
      )}

      {!searching ? (
        <EmptyState
          symbol="magnifyingglass"
          title="Find anything"
          body="Search by name, notes or tag. Each result shows exactly where it lives."
        />
      ) : hits === undefined ? null : hits.length === 0 ? (
        <EmptyState symbol="questionmark.circle" title="No matches" body="Try a different word, or clear the tag filter." />
      ) : (
        hits.map((h) => <NodeRowItem key={h.node.id} node={h.node} path={h.path} />)
      )}
    </TabScreen>
  );
}
