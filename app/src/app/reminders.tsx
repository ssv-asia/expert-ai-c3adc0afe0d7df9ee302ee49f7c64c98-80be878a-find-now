import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { SmallThumb } from '@/components/node-rows';
import { openNode } from '@/components/node-views';
import { ScreenTop } from '@/components/screen-top';
import { Card, GroupLabel } from '@/components/sheet';
import { ThemedText } from '@/components/themed-text';
import { EmptyState, PressableScale } from '@/components/ui';
import { returnNode } from '@/db/activity';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/lib/i18n';
import { expiryState, lentList, useInventory } from '@/lib/inventory';
import { useNow } from '@/lib/time';

/** The bell: what is lent out and what is about to expire, in one calm list. */
export default function Reminders() {
  const theme = useTheme();
  const t = useT();
  const now = useNow();
  const { inv } = useInventory();
  const lent = useMemo(() => lentList(inv), [inv]);
  const expiring = useMemo(() => inv.list.filter((n) => expiryState(n, now)), [inv, now]);
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScreenTop title={t('rem.title')} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        {lent.length === 0 && expiring.length === 0 ? <EmptyState symbol="checkmark.circle" title={t('rem.title')} body={t('rem.empty')} /> : null}
        {lent.length > 0 ? (
          <>
            <GroupLabel>{t('rem.lent')}</GroupLabel>
            <Card style={{ marginHorizontal: 16, paddingHorizontal: 14 }}>
              {lent.map((n, i) => {
                const days = Math.max(0, Math.floor((now - (n.lent_at ?? n.updated_at)) / 86400000));
                return (
                  <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}>
                    <PressableScale onPress={() => openNode(n.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <SmallThumb node={n} size={46} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <ThemedText numberOfLines={1} style={{ fontWeight: '700', fontSize: 17 }}>{n.name || 'Untitled'}</ThemedText>
                        <ThemedText themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 14 }}>{n.lent_to ? t('lent.to', { who: n.lent_to }) : t('lent.out')} · {days === 0 ? 'today' : `${days} d`}{n.lent_due && n.lent_due < now ? ` · ${t('lent.overdue')}` : ''}</ThemedText>
                      </View>
                    </PressableScale>
                    <PressableScale onPress={() => returnNode(n.id)} accessibilityLabel={`${t('lent.back')}: ${n.name}`} style={{ backgroundColor: theme.accent, paddingHorizontal: 14, height: 38, borderRadius: 19, justifyContent: 'center' }}>
                      <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 14 }}>{t('lent.back')}</Text>
                    </PressableScale>
                  </View>
                );
              })}
            </Card>
          </>
        ) : null}
        {expiring.length > 0 ? (
          <>
            <GroupLabel>{t('rem.expiring')}</GroupLabel>
            <Card style={{ marginHorizontal: 16, paddingHorizontal: 14 }}>
              {expiring.map((n, i) => (
                <PressableScale key={n.id} onPress={() => openNode(n.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}>
                  <SmallThumb node={n} size={46} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <ThemedText numberOfLines={1} style={{ fontWeight: '700', fontSize: 17 }}>{n.name || 'Untitled'}</ThemedText>
                    <ThemedText numberOfLines={1} style={{ fontSize: 14, color: expiryState(n, now) === 'expired' ? theme.danger : '#F08A00' }}>{new Date(n.expires_at!).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</ThemedText>
                  </View>
                </PressableScale>
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
