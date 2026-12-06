import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackupReminder } from '@/components/backup-reminder';
import { SymbolView } from '@/components/icon';
import { NodeGrid, openNode } from '@/components/node-views';
import { NodeRowList, SmallGrid, SmallThumb } from '@/components/node-rows';
import { TreeView } from '@/components/tree-view';
import { returnNode } from '@/db/activity';
import { useLayout } from '@/lib/layout';
import { usePrefs } from '@/lib/prefs';
import { ViewSwitcher } from '@/components/view-switcher';
import { GroupLabel, RadioRow, Sheet, SquareButton, WideButton } from '@/components/sheet';
import { useAccount } from '@/lib/account-hook';
import { FilterSheet, type Filters } from '@/components/filter-sheet';
import { setPref, type SortKey } from '@/lib/prefs';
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
  VIEW_KEY,
  VIEW_LABEL,
  expiryState,
  hitsToOutline,
  lentList,
  matchesView,
  pathOf,
  searchInventory,
  sortNodes,
  useInventory,
  type Inventory,
  type ViewFilter,
} from '@/lib/inventory';
import { timeAgo, useNow } from '@/lib/time';

const VIEWS: ViewFilter[] = ['areas', 'storage', 'items', 'all'];

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  const { inv, ready } = useInventory();
  const prefs = usePrefs();
  const { wide } = useLayout();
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
  const [filters, setFilters] = useState<Filters>({ view: null, tag: null, color: null, status: null });
  const chosenView = filters.view;
  const setView = (v: ViewFilter | null) => setFilters((c) => ({ ...c, view: v }));
  const sort = prefs.sortKey;
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const expiringOnly = filters.status === 'expiring';
  const setExpiringOnly = (f: (x: boolean) => boolean) => setFilters((c) => ({ ...c, status: f(c.status === 'expiring') ? 'expiring' : null }));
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
    if (filters.status === 'expiring') list = list.filter((n) => expiryState(n, now));
    if (filters.status === 'lent') list = list.filter((n) => n.status === 'lent');
    if (filters.tag) list = list.filter((n) => n.tags.includes(filters.tag!));
    if (filters.color) list = list.filter((n) => n.color === filters.color);
    const sorted = sortNodes(list, expiringOnly ? 'expiry' : sort);
    return prefs.sortRev && !expiringOnly ? sorted.reverse() : sorted;
  }, [inv, view, sort, prefs.sortRev, expiringOnly, filters, now]);

  const listKey = `${view}|${sort}|${prefs.sortRev}|${filters.status}|${filters.tag}|${filters.color}|${inv.loadedAt}`;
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

  const tagList = useMemo(() => { const m = new Map<string, number>(); for (const n of inv.list) for (const g of n.tags) m.set(g, (m.get(g) ?? 0) + 1); return [...m].map(([tag, count]) => ({ tag, count })).sort((a, b) => a.tag.localeCompare(b.tag)); }, [inv]);
  const activeFilters = (filters.tag ? 1 : 0) + (filters.color ? 1 : 0) + (filters.status ? 1 : 0);
  const acct = useAccount();
  const initials = ((acct.user as { name?: string; email?: string } | null)?.name || (acct.user as { email?: string } | null)?.email || '·').trim().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·';
  const reminders = useMemo(() => lentList(inv).length + inv.list.filter((n) => expiryState(n, now)).length, [inv, now]);
  const bottomSearch = !wide && prefs.searchPos === 'bottom';
  const searchRow = (
    <SearchRow query={query} setQuery={setQuery} placeholder={t('home.search')} onSort={() => setSortOpen(true)} onAdd={() => showAddMenu(null, null)} onFilter={() => setFilterOpen(true)} filterLabel={t('filter.open')} filterCount={activeFilters} sortLabel={t('sort.title')} addLabel="Add" />
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}>
        {wide ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <PressableScale onPress={() => router.push('/scan')} accessibilityLabel={t('top.scan')} style={styles.bare}><SymbolView name="camera" size={24} tintColor={theme.textSecondary} /></PressableScale>
            <PressableScale onPress={() => router.push('/onboarding')} accessibilityLabel={t('top.help')} style={styles.bare}><SymbolView name="questionmark.circle" size={24} tintColor={theme.textSecondary} /></PressableScale>
            <View style={{ flex: 1 }} />
            <PressableScale onPress={() => router.push('/reminders')} accessibilityLabel={t('top.reminders') + (reminders ? ` (${reminders})` : '')} style={styles.bare}>
              <SymbolView name="bell" size={24} tintColor={theme.textSecondary} />
              {reminders > 0 ? <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#F08A00', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{reminders > 9 ? '9+' : reminders}</Text></View> : null}
            </PressableScale>
            <PressableScale onPress={() => router.push('/settings')} accessibilityLabel={t('top.account')} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: theme.backgroundElement, alignItems: 'center', justifyContent: 'center' }}>
              {acct.user ? <Text style={{ color: theme.textSecondary, fontSize: 15, fontWeight: '800' }}>{initials}</Text> : <SymbolView name="person.crop.circle" size={24} tintColor={theme.textSecondary} />}
            </PressableScale>
          </View>
        )}
        {wide ? <ThemedText style={styles.titleSmall} accessibilityRole="header">{t('tabs.places')}</ThemedText> : <ThemedText style={styles.title} accessibilityRole="header">Boxy</ThemedText>}
        {bottomSearch ? null : searchRow}
        {inv.list.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }} keyboardShouldPersistTaps="handled">
            {VIEWS.map((v) => (
              <Chip key={v} label={`${t(VIEW_KEY[v])} ${counts[v]}`} selected={view === v} onPress={() => setView(chosenView === v && v !== 'all' ? null : v)} />
            ))}
            {expiringCount > 0 ? <Chip label={`Expiring ${expiringCount}`} selected={expiringOnly} onPress={() => setExpiringOnly((x) => !x)} /> : null}
            {filters.status === 'lent' ? <Chip label={t('filter.lent')} selected onRemove={() => setFilters((c) => ({ ...c, status: null }))} /> : null}
            {filters.tag ? <Chip label={`#${filters.tag}`} selected onRemove={() => setFilters((c) => ({ ...c, tag: null }))} /> : null}
            {filters.color ? <Chip label={t('color.' + filters.color)} selected onRemove={() => setFilters((c) => ({ ...c, color: null }))} /> : null}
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
            <LentStrip inv={inv} now={now} />
            <BackupReminder />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 }}>
              <GroupLabel>{t('home.content')}</GroupLabel>
              <ViewSwitcher mode={prefs.view} />
            </View>
            {prefs.view === 'cards' ? <NodeGrid nodes={visible} subtitleFor={subtitleFor} flagFor={flagFor} />
              : prefs.view === 'grid' ? <SmallGrid nodes={visible} inv={inv} now={now} />
              : prefs.view === 'tree' ? <TreeView inv={inv} now={now} />
              : <NodeRowList nodes={visible} inv={inv} mode={prefs.view} now={now} />}
            <ThemedText themeColor="textSecondary" style={{ textAlign: 'center', fontSize: 12, paddingTop: 4 }}>
              {nodes.length} {nodes.length === 1 ? 'entry' : 'entries'}{nodes[0] && sort === 'modified' ? ` · latest edit ${timeAgo(nodes[0].updated_at)}` : ''}
            </ThemedText>
          </>
        )}
      </ScrollView>
      {bottomSearch ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 12, paddingTop: 14, paddingHorizontal: 16, backgroundColor: theme.background + 'EE' }}>{searchRow}</View>
      ) : null}
      <FilterSheet visible={filterOpen} onClose={() => setFilterOpen(false)} value={filters} onChange={setFilters} tags={tagList} counts={counts} />
      <SortSheet visible={sortOpen} onClose={() => setSortOpen(false)} />
    </View>
  );
}

/** Everything that is out on loan, at the top of the home screen, with a one-tap "got it back". */
function LentStrip({ inv, now }: { inv: Inventory; now: number }) {
  const theme = useTheme();
  const t = useT();
  const list = lentList(inv);
  if (!list.length) return null;
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 12, borderRadius: 16, backgroundColor: '#F08A0018', borderWidth: 1, borderColor: '#F08A0055', padding: 12, gap: 8 }} accessibilityLabel={t('lent.title')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SymbolView name="arrow.triangle.swap" size={16} tintColor="#C26E00" />
        <ThemedText type="smallBold" style={{ color: '#C26E00' }}>{t('lent.title')} · {list.length}</ThemedText>
      </View>
      {list.slice(0, 6).map((n) => {
        const days = Math.max(0, Math.floor((now - (n.lent_at ?? n.updated_at)) / 86400000));
        const overdue = n.lent_due != null && n.lent_due < now;
        return (
          <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PressableScale onPress={() => openNode(n.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }} accessibilityLabel={`${n.name}, ${n.lent_to ? t('lent.to', { who: n.lent_to }) : t('lent.out')}`}>
              <SmallThumb node={n} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText type="smallBold" numberOfLines={1}>{n.name || 'Untitled'}</ThemedText>
                <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 13 }}>
                  {n.lent_to ? t('lent.to', { who: n.lent_to }) : t('lent.out')} · {days === 0 ? 'today' : `${days} d`}{overdue ? ` · ${t('lent.overdue')}` : ''}
                </ThemedText>
              </View>
            </PressableScale>
            <PressableScale onPress={() => returnNode(n.id)} accessibilityLabel={`${t('lent.back')}: ${n.name}`} style={{ backgroundColor: theme.accent, paddingHorizontal: 12, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 13 }}>{t('lent.back')}</Text>
            </PressableScale>
          </View>
        );
      })}
    </View>
  );
}

function SearchRow({ query, setQuery, placeholder, onSort, onAdd, onFilter, filterLabel, filterCount, sortLabel, addLabel }: { query: string; setQuery: (s: string) => void; placeholder: string; onSort: () => void; onAdd: () => void; onFilter: () => void; filterLabel: string; filterCount: number; sortLabel: string; addLabel: string }) {
  const theme = useTheme();
  const searching = query.trim().length > 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <SquareButton icon="arrow.up.arrow.down" label={sortLabel} onPress={onSort} />
      <View style={[styles.search, { flex: 1, backgroundColor: theme.backgroundElement }]}>
        <SymbolView name="magnifyingglass" size={20} tintColor={theme.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder}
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
        <PressableScale onPress={onFilter} accessibilityLabel={filterLabel} hitSlop={8}>
          <SymbolView name="line.3.horizontal.decrease" size={22} tintColor={filterCount ? '#F08A00' : theme.textSecondary} />
          {filterCount ? <View style={{ position: 'absolute', top: -6, right: -8, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#F08A00', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>{filterCount}</Text></View> : null}
        </PressableScale>
      </View>
      <SquareButton icon="plus.app" label={addLabel} onPress={onAdd} />
    </View>
  );
}

/** "Sort Elements": what to sort by, and which way, then Apply. */
function SortSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const prefs = usePrefs();
  const [key, setKey] = useState<SortKey>(prefs.sortKey);
  const [rev, setRev] = useState(prefs.sortRev);
  const theme = useTheme();
  // Start from the saved choice each time the sheet opens.
  const [wasOpen, setWasOpen] = useState(false);
  if (visible !== wasOpen) { setWasOpen(visible); if (visible) { setKey(prefs.sortKey); setRev(prefs.sortRev); } }
  const dateLike = key !== 'name';
  const keys: SortKey[] = ['name', 'added', 'modified', 'seen'];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('sort.title')}>
      {keys.map((k) => <RadioRow key={k} label={t('sort.' + k)} hint={t('sort.' + k + '.h')} selected={key === k} onPress={() => { setKey(k); setRev(false); }} />)}
      <View style={{ height: 1, backgroundColor: theme.text, opacity: 0.9, marginVertical: 10 }} />
      <RadioRow label={dateLike ? t('sort.new') : t('sort.az')} selected={!rev} onPress={() => setRev(false)} />
      <RadioRow label={dateLike ? t('sort.old') : t('sort.za')} selected={rev} onPress={() => setRev(true)} />
      <WideButton title={t('sort.apply')} onPress={() => { setPref('sortKey', key); setPref('sortRev', rev); onClose(); }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  titleSmall: { fontFamily: Fonts.serif, fontSize: 38, lineHeight: 44, fontWeight: '700', letterSpacing: -0.3 },
  title: { fontFamily: Fonts.serif, fontSize: 52, lineHeight: 58, fontWeight: '700', letterSpacing: -0.5 },
  search: { height: 52, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  bare: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minWidth: 0, fontSize: 17, height: 52, outlineStyle: 'none' } as any,
});
