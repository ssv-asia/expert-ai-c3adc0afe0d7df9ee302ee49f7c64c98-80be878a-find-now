import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Chip, PressableScale, SectionHeader } from '@/components/ui';
import { describeEvent, getMeId, lendNode, listEvents, listPeople, markSeen, returnNode, setExpiry, setStatus } from '@/db/activity';
import { useT } from '@/lib/i18n';
import { useQuery } from '@/db';
import { NODE_STATUSES, STATUS_LABEL, type NodeRow, type NodeStatus } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { timeAgo, useNow } from '@/lib/time';

const DAY = 86400000;

function parseDate(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  return Number.isNaN(t) ? null : t;
}

/** "Last seen", status (here / lent / moved / expired / gone), expiry date and a history of changes. */
export function TrackingSection({ node }: { node: NodeRow }) {
  const theme = useTheme();
  const t = useT();
  const [lending, setLending] = useState(false);
  const [who, setWho] = useState('');
  const [due, setDue] = useState<number | null>(null);
  const { data: people } = useQuery(() => listPeople(), []);
  const { data: events } = useQuery(() => listEvents(node.id, 12), [node.id]);
  const [editExpiry, setEditExpiry] = useState(false);
  const [draft, setDraft] = useState('');
  const [showAll, setShowAll] = useState(false);
  const by = people?.find((p) => p.id === node.last_seen_by);
  const me = getMeId();
  const now = useNow();
  const expired = node.expires_at != null && node.expires_at < now;

  const seenNow = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    markSeen(node.id);
  };

  return (
    <View>
      <SectionHeader title="Tracking" />
      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <ThemedText type="smallBold">
              Last seen {node.last_seen_at ? timeAgo(node.last_seen_at) : 'never'}
            </ThemedText>
            <ThemedText themeColor="textSecondary" type="small">
              {by ? `by ${by.name}` : me ? '' : 'Add people in Settings to see who checked'}
            </ThemedText>
          </View>
          <PressableScale
            onPress={seenNow}
            accessibilityLabel="Mark as seen just now"
            style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: theme.accent, paddingHorizontal: 16, height: 42, borderRadius: 21 }}>
            <SymbolView name="checkmark" size={16} tintColor={theme.onAccent} />
            <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 15 }}>I saw it</Text>
          </PressableScale>
        </View>

        {node.status === 'lent' ? (
          <View style={{ borderRadius: 14, backgroundColor: '#F08A0018', borderWidth: 1, borderColor: '#F08A0055', padding: 12, gap: 10 }}>
            <ThemedText type="smallBold" style={{ color: '#C26E00' }}>
              {node.lent_to ? t('lent.to', { who: node.lent_to }) : t('lent.out')}{node.lent_at ? ` · ${timeAgo(node.lent_at)}` : ''}
            </ThemedText>
            {node.lent_due ? <ThemedText themeColor="textSecondary" type="small" style={node.lent_due < now ? { color: theme.danger } : undefined}>{node.lent_due < now ? t('lent.overdue') + ' · ' : ''}{t('lent.due', { date: new Date(node.lent_due).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })}</ThemedText> : null}
            <PressableScale onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); returnNode(node.id); }} accessibilityLabel={t('lent.back')} style={{ backgroundColor: theme.accent, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 16 }}>{t('lent.back')}</Text>
            </PressableScale>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {NODE_STATUSES.map((s: NodeStatus) => (
            <Chip key={s} label={s === 'lent' && node.status !== 'lent' ? t('lent.out') + '…' : STATUS_LABEL[s]} selected={node.status === s}
              onPress={() => (node.status === s ? undefined : s === 'lent' ? setLending((v) => !v) : setStatus(node.id, s))} />
          ))}
        </View>
        {lending && node.status !== 'lent' ? (
          <View style={{ gap: 10 }}>
            <TextInput value={who} onChangeText={setWho} placeholder={t('lent.who')} placeholderTextColor={theme.textSecondary} accessibilityLabel={t('lent.who')} autoFocus
              style={{ height: 46, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: theme.text, backgroundColor: theme.backgroundSelected, outlineStyle: 'none' } as any} />
            {people && people.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {people.map((p) => <Chip key={p.id} label={p.name} selected={who === p.name} onPress={() => setWho(p.name)} />)}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[['+1 week', 7], ['+2 weeks', 14], ['+1 month', 30]].map(([l, d]) => (
                <Chip key={l as string} label={l as string} dashed selected={due != null && Math.abs(due - (now + (d as number) * DAY)) < DAY} onPress={() => setDue(now + (d as number) * DAY)} />
              ))}
              {due ? <Chip label="Clear" dashed onPress={() => setDue(null)} /> : null}
            </View>
            <PressableScale onPress={() => { lendNode(node.id, who, due); setLending(false); setWho(''); setDue(null); }} accessibilityLabel={t('lent.save')} style={{ backgroundColor: theme.accent, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 16 }}>{t('lent.save')}</Text>
            </PressableScale>
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <ThemedText type="smallBold" style={expired ? { color: theme.danger } : undefined}>
              {node.expires_at ? `${expired ? 'Expired' : 'Expires'} ${new Date(node.expires_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'No expiry date'}
            </ThemedText>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label={node.expires_at ? 'Change' : 'Set expiry'} dashed onPress={() => { setEditExpiry((v) => !v); setDraft(node.expires_at ? new Date(node.expires_at).toISOString().slice(0, 10) : ''); }} />
              {node.expires_at ? <Chip label="Clear" dashed onPress={() => setExpiry(node.id, null)} /> : null}
            </View>
          </View>
          {editExpiry ? (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[['+1 week', 7], ['+1 month', 30], ['+6 months', 182], ['+1 year', 365]].map(([l, d]) => (
                  <Chip key={l as string} label={l as string} onPress={() => { setExpiry(node.id, now + (d as number) * DAY); setEditExpiry(false); }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="numbers-and-punctuation"
                  accessibilityLabel="Expiry date"
                  style={{ flex: 1, height: 42, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: theme.text, backgroundColor: theme.backgroundSelected, outlineStyle: 'none' } as any}
                />
                <Chip label="Save" selected onPress={() => { const t = parseDate(draft); if (t) { setExpiry(node.id, t); setEditExpiry(false); } }} />
              </View>
            </View>
          ) : null}
        </View>

        {events && events.length > 0 ? (
          <View style={{ gap: 8 }}>
            <ThemedText type="smallBold" themeColor="textSecondary">HISTORY</ThemedText>
            {events.slice(0, showAll ? events.length : 4).map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <ThemedText style={{ flex: 1, fontSize: 14 }}>{describeEvent(e, people ?? [])}</ThemedText>
                <ThemedText themeColor="textSecondary" style={{ fontSize: 13 }}>{timeAgo(e.at)}</ThemedText>
              </View>
            ))}
            {events.length > 4 && !showAll ? <Chip label={`Show ${events.length - 4} more`} dashed onPress={() => setShowAll(true)} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}
