import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { SymbolView, type SFSymbol } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { RadioRow, Sheet, WideButton } from '@/components/sheet';
import { BOX_COLORS, BOX_COLOR_KEYS } from '@/constants/box-colors';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/lib/i18n';
import type { ViewFilter } from '@/lib/inventory';

export type Status = 'lent' | 'expiring' | null;
export type Filters = { view: ViewFilter | null; tag: string | null; color: string | null; status: Status };
type Page = 'menu' | 'type' | 'tag' | 'color' | 'status';

const ROWS: { page: Exclude<Page, 'menu'>; icon: SFSymbol; bg: string }[] = [
  { page: 'type', icon: 'shippingbox', bg: '#5B5961' },
  { page: 'tag', icon: 'tag', bg: '#FF9A2E' },
  { page: 'color', icon: 'paintpalette', bg: '#8E5BE0' },
  { page: 'status', icon: 'arrow.triangle.swap', bg: '#3478F6' },
];

/** "Search Filters": pick what to narrow the list by (type, tag, colour, lent or expiring). */
export function FilterSheet({ visible, onClose, value, onChange, tags, counts }: { visible: boolean; onClose: () => void; value: Filters; onChange: (f: Filters) => void; tags: { tag: string; count: number }[]; counts: Record<ViewFilter, number> }) {
  const theme = useTheme();
  const t = useT();
  const [page, setPage] = useState<Page>('menu');
  const close = () => { setPage('menu'); onClose(); };
  const set = (p: Partial<Filters>) => { onChange({ ...value, ...p }); close(); };
  const summary = (p: Page): string => {
    if (p === 'type') return value.view ? ({ areas: 'Areas', storage: 'Storage', items: 'Items', all: 'All' } as Record<string, string>)[value.view]! : '';
    if (p === 'tag') return value.tag ?? '';
    if (p === 'color') return value.color ? t('color.' + value.color) : '';
    if (p === 'status') return value.status ? t('filter.' + value.status) : '';
    return '';
  };
  const any = !!(value.view || value.tag || value.color || value.status);
  return (
    <Sheet visible={visible} onClose={close} title={t(page === 'menu' ? 'filter.title' : 'filter.' + page)}>
      {page !== 'menu' ? (
        <PressableScale onPress={() => setPage('menu')} accessibilityLabel={t('filter.back')} style={{ alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 4 }}>
          <Text style={{ color: theme.text, fontSize: 17 }}>{t('filter.back')}</Text>
        </PressableScale>
      ) : null}
      {page === 'menu' ? (
        <View style={{ gap: 10, paddingTop: 6 }}>
          {ROWS.map((r) => (
            <PressableScale key={r.page} onPress={() => setPage(r.page)} accessibilityLabel={t('filter.' + r.page)} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14, borderRadius: 16, backgroundColor: theme.backgroundElement }}>
              <View style={{ width: 42, height: 42, borderRadius: 8, backgroundColor: r.bg, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name={r.icon} size={22} tintColor="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontSize: 18, fontWeight: '600' }}>{t('filter.' + r.page)}</Text>
                {summary(r.page) ? <Text style={{ color: theme.textSecondary, fontSize: 14 }}>{summary(r.page)}</Text> : null}
              </View>
              <SymbolView name="chevron.right" size={14} tintColor={theme.textSecondary} />
            </PressableScale>
          ))}
          {any ? <WideButton title={t('filter.clear')} onPress={() => { onChange({ view: null, tag: null, color: null, status: null }); close(); }} /> : null}
        </View>
      ) : null}
      {page === 'type' ? (['areas', 'storage', 'items', 'all'] as ViewFilter[]).map((v) => (
        <RadioRow key={v} label={`${({ areas: 'Areas', storage: 'Storage', items: 'Items', all: 'All' } as Record<string, string>)[v]} (${counts[v]})`} selected={value.view === v} onPress={() => set({ view: value.view === v ? null : v })} />
      )) : null}
      {page === 'tag' ? (tags.length ? tags.map((g) => (
        <RadioRow key={g.tag} label={`${g.tag} (${g.count})`} selected={value.tag === g.tag} onPress={() => set({ tag: value.tag === g.tag ? null : g.tag })} />
      )) : <Text style={{ color: theme.textSecondary, fontSize: 16, paddingVertical: 16 }}>{t('filter.noTags')}</Text>) : null}
      {page === 'color' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingVertical: 12 }}>
          {BOX_COLOR_KEYS.map((k) => (
            <PressableScale key={k} onPress={() => set({ color: value.color === k ? null : k })} accessibilityRole="radio" accessibilityState={{ selected: value.color === k }} accessibilityLabel={t('color.' + k)}
              style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: BOX_COLORS[k], borderWidth: 3, borderColor: value.color === k ? theme.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {value.color === k ? <SymbolView name="checkmark" size={18} tintColor="#fff" /> : null}
            </PressableScale>
          ))}
        </View>
      ) : null}
      {page === 'status' ? (['lent', 'expiring'] as const).map((s) => (
        <RadioRow key={s} label={t('filter.' + s)} selected={value.status === s} onPress={() => set({ status: value.status === s ? null : s })} />
      )) : null}
    </Sheet>
  );
}
