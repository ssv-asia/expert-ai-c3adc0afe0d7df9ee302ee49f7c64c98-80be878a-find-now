import { useT } from '@/lib/i18n';
import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, Keyboard, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SymbolView } from '@/components/icon';
import { openNode } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { Chip, EmptyState, KindIcon, PressableScale } from '@/components/ui';
import { useQuery } from '@/db';
import { getAllTagsWithCounts, getNode, pathLabel, search, type SearchHit } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { usePhotoUri } from '@/lib/photos';
import { timeAgo } from '@/lib/time';

function Highlight({ text, q, style }: { text: string; q: string; style?: object }) {
  const theme = useTheme();
  const needle = q.trim().toLowerCase();
  const i = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (i < 0) return <Text style={style}>{text}</Text>;
  return (
    <Text style={style}>
      {text.slice(0, i)}
      <Text style={{ backgroundColor: theme.backgroundSelected, fontWeight: '800' }}>{text.slice(i, i + needle.length)}</Text>
      {text.slice(i + needle.length)}
    </Text>
  );
}

function ResultRow({ hit, q }: { hit: SearchHit; q: string }) {
  const theme = useTheme();
  const { node, path } = hit;
  const cut = usePhotoUri(node.cutout_uri);
  const photo = usePhotoUri(node.photo_uri);
  const uri = cut ?? photo;
  return (
    <PressableScale onPress={() => openNode(node.id)} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8 }}>
      <View style={{ width: 56, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: theme.backgroundElement, alignItems: 'center', justifyContent: 'center' }}>
        {uri ? <Image source={{ uri }} style={{ width: 56, height: 56 }} contentFit={cut ? 'contain' : 'cover'} /> : <KindIcon kind={node.kind} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Highlight text={node.name || 'Untitled'} q={q} style={{ color: theme.text, fontSize: 17, fontWeight: '600' }} />
        <ThemedText themeColor="textSecondary" type="small" numberOfLines={2}>
          {path.length > 1 ? pathLabel(path, false) : 'Top level'} · {timeAgo(node.updated_at)}
        </ThemedText>
      </View>
      {node.code ? (
        <Highlight text={node.code} q={q} style={{ color: theme.textSecondary, fontSize: 15, fontWeight: '700', letterSpacing: 0.6 }} />
      ) : null}
    </PressableScale>
  );
}

type Row = { type: 'header'; title: string } | { type: 'hit'; hit: SearchHit };

export default function SearchScreen() {
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { scopeId } = useLocalSearchParams<{ scopeId?: string }>();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const [everywhere, setEverywhere] = useState(false);
  const scope = scopeId && !everywhere ? scopeId : null;

  const { data: scopeNode } = useQuery(() => (scopeId ? getNode(scopeId) : Promise.resolve(null)), [scopeId]);
  const { data: tags } = useQuery(getAllTagsWithCounts, []);
  const { data: hits } = useQuery(() => search(q, tag, scope), [q, tag, scope]);
  const searching = q.trim().length > 0 || tag !== null;

  const rows: Row[] = [];
  if (hits) {
    const places = hits.filter((h) => h.node.kind !== 'item');
    const items = hits.filter((h) => h.node.kind === 'item');
    if (places.length) rows.push({ type: 'header', title: 'Boxes & places' }, ...places.map((hit) => ({ type: 'hit' as const, hit })));
    if (items.length) rows.push({ type: 'header', title: 'Items' }, ...items.map((hit) => ({ type: 'hit' as const, hit })));
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top + 8 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.backgroundSelected, borderRadius: 14, paddingHorizontal: 12, height: 46 }}>
          <SymbolView name="magnifyingglass" size={17} tintColor={theme.textSecondary} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder={scope && scopeNode ? `Search in ${scopeNode.name || 'here'}` : 'Search'}
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[{ flex: 1, minWidth: 0, fontSize: 17, color: theme.text }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
            accessibilityLabel="Search"
          />
          {q ? (
            <PressableScale onPress={() => setQ('')} accessibilityLabel="Clear" haptic={false}>
              <SymbolView name="xmark.circle.fill" size={18} tintColor={theme.textSecondary} />
            </PressableScale>
          ) : null}
        </View>
        <PressableScale onPress={() => router.back()} accessibilityLabel="Cancel" haptic={false} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
          <Text style={{ color: theme.text, fontSize: 17, fontWeight: '500' }}>{t('common.cancel')}</Text>
        </PressableScale>
      </View>

      {scopeId ? (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
          <Chip label={`In ${scopeNode?.name || 'here'}`} selected={!everywhere} onPress={() => setEverywhere(false)} />
          <Chip label={t('search.whole')} selected={everywhere} onPress={() => setEverywhere(true)} />
        </View>
      ) : null}

      {tags && tags.length > 0 ? (
        <View style={{ flexGrow: 0 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 16, alignItems: 'center' }}>
            {tags.map((t) => (
              <Chip key={t.tag} dashed label={`${t.tag} · ${t.count}`} selected={tag === t.tag} onPress={() => setTag(tag === t.tag ? null : t.tag)} />
            ))}
          </ScrollView>
        </View>
      ) : (
        <View style={{ height: 12 }} />
      )}

      {!searching ? (
        <EmptyState symbol="magnifyingglass" title={t('search.findTitle')} body="Search by name, notes, tag or box code (like A05). Each result shows exactly where it lives." />
      ) : hits === undefined ? null : hits.length === 0 ? (
        <EmptyState symbol="questionmark.circle" title={t('search.noMatches')} body="Try a different word, clear the tag filter, or search the whole inventory." />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r, i) => (r.type === 'hit' ? r.hit.node.id : `h${i}`)}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={Keyboard.dismiss}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <ThemedText themeColor="textSecondary" type="smallBold" style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                {item.title}
              </ThemedText>
            ) : (
              <ResultRow hit={item.hit} q={q} />
            )
          }
        />
      )}
    </View>
  );
}
