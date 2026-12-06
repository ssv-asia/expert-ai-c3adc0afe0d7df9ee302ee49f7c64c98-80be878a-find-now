import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackupReminder } from '@/components/backup-reminder';
import { FloatingBar } from '@/components/floating-bar';
import { SymbolView } from '@/components/icon';
import { NodeGrid } from '@/components/node-views';
import { OutlineResults } from '@/components/outline';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, EmptyState, PressableScale } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';
import { demoSupported, loadDemo } from '@/lib/demo';
import { dialog } from '@/lib/dialog';
import { markOnboardingSeen, onboardingSeen, useT } from '@/lib/i18n';
import { router } from 'expo-router';
import {
  HOME_SORT_LABEL,
  VIEW_KEY,
  VIEW_LABEL,
  expiryState,
  hitsToOutline,
  matchesView,
  pathOf,
  searchInventory,
  sortNodes,
  useInventory,
  type HomeSort,
  type ViewFilter,
} from '@/lib/inventory';
import { timeAgo, useNow } from '@/lib/time';

const VIEWS: ViewFilter[] = ['areas', 'storage', 'items', 'all'];

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  const { inv, ready } = useInventory();
  // First visit on an empty library: show the welcome guide once. Existing users and automated browsers skip it.
  const onboardChecked = React.useRef(false);
  React.useEffect(() => {
    if (!ready || onboardChecked.current) return;
    onboardChecked.current = true;
    if (onboardingSeen()) return;
    const force = typeof location !== 'undefined' && /[?&]onboarding=1/.test(location.search);
    const automated = typeof navigator !== 'undefined' && (navigator as any).webdriver === true;
    if (inv.list.length > 0 || (automated && !force)) { markOnboardingSeen(); return; }
    router.push('/onboarding');
  }, [ready, inv.list.length]);
  const [query, setQuery] = useState('');
  const [chosenView, setView] = useState<ViewFilter | null>(null);
  const [sort, setSort] = useState<HomeSort>('added');
  const [expiringOnly, setExpiringOnly] = useState(false);
  // Big libraries: draw the first screens of tiles at once and more as you scroll, so filters stay instant.
  const PAGE = 48;
  const [shownFor, setShownFor] = useState({ key: '', n: PAGE });
  const now = useNow();

  const counts = useMemo(() => {
    const c: Record<ViewFilter, number> = { all: inv.list.length, areas: 0, storage: 0, items: 0 };
    for (const n of inv.list) {
      if (n.kind === 'room') c.areas++;
      else if (n.kind === 'item') c.items++;
      else c.storage++;
    }
    return c;
  }, [inv]);
  const expiringCount = useMemo(() => inv.list.filter((n) => expiryState(n, now)).length, [inv, now]);

  // With no areas yet (e.g. only loose items), fall back to everything so the page is never empty.
  const browseView: ViewFilter = chosenView ?? (counts.areas > 0 ? 'areas' : 'all');
  // A search looks everywhere unless you picked a type yourself.
  const view: ViewFilter = query.trim() ? (chosenView ?? 'all') : browseView;

  const searching = query.trim().length > 0;
  const outline = useMemo(() => (searching ? hitsToOutline(inv, searchInventory(inv, query, view)) : []), [inv, query, view, searching]);
  const hitCount = outline.filter((r) => r.hit).length;

  const nodes = useMemo(() => {
    let list = inv.list.filter((n) => matchesView(n, view));
    if (expiringOnly) list = list.filter((n) => expiryState(n, now));
    return sortNodes(list, expiringOnly && sort === 'added' ? 'expiry' : sort);
  }, [inv, view, sort, expiringOnly, now]);

  const listKey = `${view}|${sort}|${expiringOnly}|${inv.loadedAt}`;
  const shown = shownFor.key === listKey ? shownFor.n : PAGE;
  const visible = useMemo(() => nodes.slice(0, shown), [nodes, shown]);
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number }; contentSize: { height: number }; layoutMeasurement: { height: number } } }) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    if (shown < nodes.length && contentSize.height - layoutMeasurement.height - contentOffset.y < 900) {
      setShownFor({ key: listKey, n: Math.min(nodes.length, shown + PAGE) });
    }
  };

  const subtitleFor = (n: (typeof nodes)[number]) => (n.ancestors.length ? pathOf(inv, n).slice(0, -1).map((p) => p.name).join(' › ') : undefined);
  const flagFor = (n: (typeof nodes)[number]) => {
    const e = expiryState(n, now);
    if (e === 'expired') return 'Expired';
    if (e === 'soon') return `Expires ${new Date(n.expires_at!).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
    if (n.status !== 'active') return n.status === 'lent' ? 'Lent out' : n.status === 'moved' ? 'Moved' : n.status === 'gone' ? 'Used up' : null;
    return null;
  };

  const pickSort = () =>
    dialog('Sort by', undefined, [
      ...(Object.keys(HOME_SORT_LABEL) as HomeSort[]).filter((k) => k !== 'manual').map((k) => ({ text: (k === sort ? '✓ ' : '') + HOME_SORT_LABEL[k], onPress: () => setSort(k) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}>
        <ThemedText style={styles.title} accessibilityRole="header">Find Now</ThemedText>
        <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView name="magnifyingglass" size={18} tintColor={theme.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('home.search')}
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search inventory"
            style={[styles.input, { color: theme.text }]}
          />
          {searching ? (
            <PressableScale onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={10}>
              <SymbolView name="xmark.circle.fill" size={18} tintColor={theme.textSecondary} />
            </PressableScale>
          ) : null}
        </View>
        {inv.list.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }} keyboardShouldPersistTaps="handled">
            {VIEWS.map((v) => (
              <Chip key={v} label={`${t(VIEW_KEY[v])} ${counts[v]}`} selected={view === v} onPress={() => setView(chosenView === v && v !== 'all' ? null : v)} />
            ))}
            {expiringCount > 0 ? <Chip label={`Expiring ${expiringCount}`} selected={expiringOnly} onPress={() => setExpiringOnly((x) => !x)} /> : null}
            {!searching ? <Chip label={`Sort: ${HOME_SORT_LABEL[sort]}`} dashed onPress={pickSort} /> : null}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 140, paddingTop: 4 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onScroll={onScroll} scrollEventThrottle={64}>
        {!ready ? null : inv.list.length === 0 ? (
          <EmptyState
            symbol="camera"
            title={t('home.emptyTitle')}
            body={t('home.emptyBody')}>
            <View style={{ gap: 12, alignSelf: 'stretch' }}>
              <Button title={t('home.addFirst')} icon="camera" onPress={() => showAddMenu(null, null)} />
              {demoSupported ? <Button title={t('home.demo')} kind="secondary" onPress={() => loadDemo().catch((e) => dialog('Demo failed', String(e?.message ?? e)))} /> : null}
            </View>
          </EmptyState>
        ) : searching ? (
          outline.length === 0 ? (
            <EmptyState symbol="magnifyingglass" title="Nothing found" body={`No ${view === 'all' ? 'place, box or item' : VIEW_LABEL[view].toLowerCase()} matches "${query.trim()}".`} />
          ) : (
            <>
              <ThemedText themeColor="textSecondary" style={{ paddingHorizontal: 16, paddingBottom: 6, fontSize: 13 }}>
                {hitCount} {hitCount === 1 ? 'match' : 'matches'}
              </ThemedText>
              <OutlineResults rows={outline} query={query} />
            </>
          )
        ) : nodes.length === 0 ? (
          <EmptyState symbol="checkmark.circle" title="Nothing here" body={expiringOnly ? 'Nothing is expiring soon.' : 'No entries of this kind yet.'} />
        ) : (
          <>
            <BackupReminder />
            <NodeGrid nodes={visible} subtitleFor={subtitleFor} flagFor={flagFor} />
            <ThemedText themeColor="textSecondary" style={{ textAlign: 'center', fontSize: 12, paddingTop: 4 }}>
              {nodes.length} {nodes.length === 1 ? 'entry' : 'entries'}{nodes[0] && sort === 'modified' ? ` · latest edit ${timeAgo(nodes[0].updated_at)}` : ''}
            </ThemedText>
          </>
        )}
      </ScrollView>
      <FloatingBar parentId={null} parentKind={null} hideSearch />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: Fonts.serif, fontSize: 46, lineHeight: 50, fontWeight: '400', letterSpacing: -0.5 },
  search: { height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  input: { flex: 1, minWidth: 0, fontSize: 17, height: 48, outlineStyle: 'none' } as any,
});
