import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Switch } from '@/components/switch';

import { TabScreen } from '@/components/screen';
import { PressableScale, SectionHeader } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { RadioRow } from '@/components/sheet';
import { Fold } from '@/components/fold';
import { THEMES, THEME_KEYS } from '@/constants/themes';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { addPerson, describeEvent, getMeId, listPeople, recentActivity, removePerson, setMeId } from '@/db/activity';
import { openNode } from '@/components/node-views';
import { timeAgo } from '@/lib/time';
import { countNodes, wipeAll } from '@/db/nodes';
import { useQuery } from '@/db';
import { useTheme } from '@/hooks/use-theme';
import { exportBackupZip, importBackupFile } from '@/lib/bundle';
import { shareInventoryCsv, shareInventoryJson } from '@/lib/exchange';
import { getAutoCutout, getLastBackup, getLocalAi, getSharpCutouts, requestPersistentStorage, setAutoCutout, setLocalAi, setSharpCutouts } from '@/lib/settings';
import { dialog } from '@/lib/dialog';
import { demoSupported, loadDemo } from '@/lib/demo';
import { localMlSupported } from '@/lib/ml';
import { accountSupported } from '@/lib/account';
import { useAccount } from '@/lib/account-hook';
import { LanguagePicker } from '@/components/language-picker';
import { APP_COLORS, setPref, usePrefs } from '@/lib/prefs';
import { useT } from '@/lib/i18n';
import { promptInstall, useInstallState } from '@/lib/install';

function Row({
  icon,
  title,
  subtitle,
  onPress,
  danger,
  right,
}: {
  icon: SFSymbol;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  danger?: boolean;
  right?: React.ReactNode;
}) {
  const theme = useTheme();
  const tint = danger ? theme.danger : theme.accent;
  const content = (
    <>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          backgroundColor: tint,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <SymbolView name={icon} size={17} tintColor={danger ? '#fff' : theme.onAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? theme.danger : theme.text, fontSize: 17 }}>{title}</Text>
        {subtitle ? <ThemedText themeColor="textSecondary" type="small">{subtitle}</ThemedText> : null}
      </View>
      {right}
    </>
  );
  const rowStyle = { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 } as const;
  // A row with no action is a plain view: a disabled button would mark its switch as disabled too.
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <PressableScale onPress={onPress} scaleTo={0.99} style={rowStyle}>
      {content}
    </PressableScale>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ marginHorizontal: 16, borderRadius: 20, backgroundColor: theme.backgroundElement, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const prefs = usePrefs();
  const t = useT();
  const { data: total } = useQuery(countNodes, []);
  const [busy, setBusy] = useState(false);
  const [lastBackup, setLastBackupState] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [localAi, setLocalAiState] = useState(true);
  const [sharp, setSharp] = useState(true);
  const [autoCut, setAutoCut] = useState(true);
  const [personDraft, setPersonDraft] = useState('');
  const { data: people } = useQuery(() => listPeople(), []);
  const { data: activity } = useQuery(() => recentActivity(12), []);
  const theme = useTheme();
  const isDark = useColorScheme() === 'dark';
  const acct = useAccount();
  const install = useInstallState();
  const addDraftPerson = useCallback(async () => {
    if (!personDraft.trim()) return;
    await addPerson(personDraft);
    setPersonDraft('');
  }, [personDraft]);

  useEffect(() => {
    getLastBackup().then(setLastBackupState);
    getLocalAi().then(setLocalAiState);
    getSharpCutouts().then(setSharp);
    getAutoCutout().then(setAutoCut);
    requestPersistentStorage().then(setPersisted);
  }, []);

  const run = useCallback(async (label: string, fn: () => Promise<string | void>) => {
    if (busy) return;
    setBusy(true);
    try {
      const msg = await fn();
      if (msg) dialog(label, msg);
    } catch (e) {
      dialog(`${label} failed`, e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy]);

  return (
    <TabScreen title={t('tabs.settings')}>
      <PressableScale onPress={() => router.push('/account')} accessibilityLabel={t('set.account')} style={{ marginHorizontal: 16, marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, borderRadius: 20, backgroundColor: theme.backgroundElement }}>
        <View style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
          {!acct.user ? <SymbolView name="person.crop.circle" size={32} tintColor="#131215" /> : <Text style={{ color: '#131215', fontWeight: '800', fontSize: 20 }}>{(acct.user?.name || acct.user?.email || '·').trim().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·'}</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 19, fontWeight: '700' }} numberOfLines={1}>{acct.user ? acct.user.name : t('set.signIn')}</Text>
          <ThemedText themeColor="textSecondary" numberOfLines={2} style={{ fontSize: 15 }}>{acct.user ? (acct.user.demo ? 'Read-only demo library' : acct.user.email) : t('set.signInSub')}</ThemedText>
        </View>
        <SymbolView name="chevron.right" size={14} tintColor={theme.textSecondary} />
      </PressableScale>
      <SectionHeader title={t('set.guide')} />
      <Group>
        <Row icon="questionmark.circle" title={t('set.tutorial')} subtitle={t('set.tutorialSub')} onPress={() => router.push('/onboarding')} />
      </Group>
      <Fold id="looks" title={t('set.looks')} summary={t('set.looksSub')}>
      <SectionHeader title={t('set.appearance')} />
      <Group>
        {(['dark', 'light', 'system'] as const).map((a, i) => (
          <View key={a} style={{ paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}>
            <RadioRow label={t('set.appearance.' + a)} selected={prefs.appearance === a} onPress={() => setPref('appearance', a)} />
          </View>
        ))}
      </Group>
      <SectionHeader title={t('set.searchPos')} />
      <Group>
        {(['bottom', 'top'] as const).map((a, i) => (
          <View key={a} style={{ paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}>
            <RadioRow label={t('set.searchPos.' + a)} hint={a === 'bottom' ? t('set.searchPos.bottomHint') : undefined} selected={prefs.searchPos === a} onPress={() => setPref('searchPos', a)} />
          </View>
        ))}
      </Group>
      <SectionHeader title={t('set.theme')} />
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 6 }}>
        {THEME_KEYS.map((k) => {
          const tint = THEMES[k]![isDark ? 'dark' : 'light'];
          const on = prefs.theme === k;
          return (
            <PressableScale key={k} onPress={() => setPref('theme', k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={t('theme.' + k)}
              style={{ width: 96, borderRadius: 16, padding: 8, gap: 6, backgroundColor: tint.background, borderWidth: 3, borderColor: on ? theme.text : tint.border }}>
              <View style={{ height: 34, borderRadius: 8, backgroundColor: tint.backgroundElement, justifyContent: 'center', paddingHorizontal: 8, gap: 4 }}>
                <View style={{ height: 5, width: '70%', borderRadius: 3, backgroundColor: tint.backgroundSelected }} />
                <View style={{ height: 5, width: '45%', borderRadius: 3, backgroundColor: tint.backgroundSelected }} />
              </View>
              <Text numberOfLines={1} style={{ color: isDark ? '#fff' : '#131215', fontSize: 12.5, fontWeight: '700', textAlign: 'center' }}>{t('theme.' + k)}</Text>
            </PressableScale>
          );
        })}
      </View>
      <SectionHeader title={t('set.appColor')} />
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 16, paddingVertical: 8 }}>
        {Object.keys(APP_COLORS).map((k) => {
          const hex = APP_COLORS[k] ?? theme.text;
          const on = prefs.appColor === k;
          return (
            <PressableScale key={k} onPress={() => setPref('appColor', k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={t('color.' + k)}
              style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: hex, borderWidth: 3, borderColor: on ? theme.background : 'transparent', alignItems: 'center', justifyContent: 'center', outlineWidth: 0, boxShadow: on ? `0 0 0 2px ${hex}` : 'none' } as any}>
              {on ? <SymbolView name="checkmark" size={18} tintColor={k === 'ink' ? theme.background : '#fff'} /> : null}
            </PressableScale>
          );
        })}
      </View>
      </Fold>
      <Fold id="language" title={t('set.language')}>
      <ThemedText themeColor="textSecondary" type="small" style={{ paddingHorizontal: 16 }}>{t('set.languageSub')}</ThemedText>
      <LanguagePicker />
      </Fold>

      {accountSupported ? (
        <>
          <Fold id="set.account" title={t('set.account')}>
          <Group>
            <Row
              icon="person"
              title={acct.user ? acct.user.name : 'Sign in or create an account'}
              subtitle={
                acct.user
                  ? acct.user.demo
                    ? 'Read-only demo library'
                    : acct.syncing ? 'Syncing…' : acct.error ? 'Needs attention' : `${acct.user.email} · ${acct.lastSyncAt ? `synced ${timeAgo(acct.lastSyncAt)}` : 'not synced yet'}`
                  : 'Optional. Back up online, use more than one device, share with family.'
              }
              onPress={() => router.push('/account')}
            />
          </Group></Fold>
        </>
      ) : null}

      {localMlSupported ? (
        <>
          <Fold id="set.smart" title={t('set.smart')}>
          <Group>
            <Row
              icon="sparkles"
              title={t('s.names')}
              subtitle={t('s.namesSub')}
              right={
                <Switch
                  trackColor={{ true: theme.accent, false: theme.backgroundSelected }}
                  thumbColor={theme.onAccent === '#FFFFFF' ? '#FFFFFF' : '#000000'}
                  value={localAi}
                  onValueChange={(v) => {
                    setLocalAiState(v);
                    setLocalAi(v);
                  }}
                />
              }
            />
            <Row
              icon="scissors"
              title={t('s.auto')}
              subtitle={t('s.autoSub')}
              right={
                <Switch
                  trackColor={{ true: theme.accent, false: theme.backgroundSelected }}
                  thumbColor={theme.onAccent === '#FFFFFF' ? '#FFFFFF' : '#000000'}
                  value={autoCut}
                  onValueChange={(v) => {
                    setAutoCut(v);
                    setAutoCutout(v);
                  }}
                />
              }
            />
            <Row
              icon="scissors"
              title={t('s.sharp')}
              subtitle={t('s.sharpSub')}
              right={
                <Switch
                  trackColor={{ true: theme.accent, false: theme.backgroundSelected }}
                  thumbColor={theme.onAccent === '#FFFFFF' ? '#FFFFFF' : '#000000'}
                  value={sharp}
                  onValueChange={(v) => {
                    setSharp(v);
                    setSharpCutouts(v);
                  }}
                />
              }
            />
          </Group></Fold>
        </>
      ) : null}

      <Fold id="set.people" title={t('set.people')}>
      <Group>
        {(people ?? []).map((p) => (
          <Row
            key={p.id}
            icon="person"
            title={p.name}
            subtitle={getMeId() === p.id ? 'This is you. Your checks are signed with this name.' : 'Tap to make this you on this device. Long names are fine.'}
            onPress={() => setMeId(p.id)}
            right={
              <PressableScale onPress={() => dialog(`Remove ${p.name}?`, 'Past history keeps working.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => removePerson(p.id) }])} accessibilityLabel={`Remove ${p.name}`}>
                <SymbolView name="xmark.circle.fill" size={20} tintColor={theme.textSecondary} />
              </PressableScale>
            }
          />
        ))}
        <View style={{ flexDirection: 'row', gap: 10, padding: 12, alignItems: 'center' }}>
          <TextInput
            value={personDraft}
            onChangeText={setPersonDraft}
            placeholder={(people ?? []).length ? 'Add another person' : 'Your name, to sign what you check'}
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="Person name"
            onSubmitEditing={addDraftPerson}
            style={{ flex: 1, height: 42, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, color: theme.text, backgroundColor: theme.backgroundSelected, outlineStyle: 'none' } as any}
          />
          <PressableScale onPress={addDraftPerson} disabled={!personDraft.trim()} style={{ backgroundColor: theme.accent, paddingHorizontal: 16, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', opacity: personDraft.trim() ? 1 : 0.4 }}>
            <Text style={{ color: theme.onAccent, fontWeight: '700' }}>Add</Text>
          </PressableScale>
        </View>
        <ThemedText themeColor="textSecondary" type="small" style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
          Everyone you add is recorded in each item&apos;s history. Sharing one inventory live across phones needs an online service and is not switched on yet; for now, pass the backup file around.
        </ThemedText>
      </Group></Fold>

      {activity && activity.length > 0 ? (
        <>
          <Fold id="s.activity" title={t('s.activity')}>
          <Group>
            {activity.map((e) => (
              <Row key={e.id} icon="clock" title={e.name || 'Untitled'} subtitle={`${describeEvent(e, people ?? [])} · ${timeAgo(e.at)}`} onPress={() => openNode(e.node_id)} />
            ))}
          </Group></Fold>
        </>
      ) : null}

      <Fold id="s.backupHdr" title={t('s.backupHdr')}>
      <Group>
        <Row
          icon="square.and.arrow.down"
          title={t('s.backup')}
          subtitle={
            lastBackup
              ? `Zip with photos as real files. Last backup ${new Date(lastBackup).toLocaleDateString()}.`
              : 'Zip with your photos as real files. Never backed up yet.'
          }
          onPress={() =>
            run('Backup', async () => {
              const n = await exportBackupZip(null);
              setLastBackupState(await getLastBackup());
              return `Backed up ${n} entries. Save the file to Files, iCloud Drive or Google Drive.`;
            })
          }
        />
        <Row
          icon="square.and.arrow.up"
          title={t('s.json')}
          subtitle={t('s.jsonSub')}
          onPress={() => run('Export', async () => `Exported ${await shareInventoryJson(null, true)} items.`)}
        />
        <Row
          icon="tablecells"
          title={t('s.csv')}
          subtitle={t('s.csvSub')}
          onPress={() => run('Export', async () => `Exported ${await shareInventoryCsv(null)} rows.`)}
        />
        <Row
          icon="arrow.down.to.line"
          title={t('s.restore')}
          subtitle={t('s.restoreSub')}
          onPress={() =>
            run('Import', async () => {
              const n = await importBackupFile(null);
              return n ? `Imported ${n} entries.` : undefined;
            })
          }
        />
        <Row
          icon="qrcode"
          title={t('s.labels')}
          subtitle={t('s.labelsSub')}
          onPress={() => router.push({ pathname: '/label', params: { id: 'all' } })}
        />
      </Group></Fold>

      {install === 'prompt' || install === 'ios' ? (
        <>
          <Fold id="s.install" title={t('s.install')}>
          <Group>
            <Row
              icon="square.and.arrow.down"
              title={t('s.addHome')}
              subtitle={install === 'ios' ? 'Opens full screen like an app, and Safari keeps your data safe. Tap for the steps.' : 'Opens full screen like an app and works offline.'}
              onPress={() =>
                install === 'ios'
                  ? dialog('Add to Home Screen', 'In Safari, tap the Share button (the square with an arrow), scroll down and choose “Add to Home Screen”, then tap Add. If you are using another browser on iPhone, open find.ssv.asia in Safari first.')
                  : promptInstall()
              }
            />
          </Group></Fold>
        </>
      ) : null}

      {persisted !== null ? (
        <>
          <Fold id="s.storage" title={t('s.storage')}>
          <Group>
            <Row
              icon="shippingbox"
              title={persisted ? 'Browser storage is protected' : 'Browser storage may be cleared'}
              subtitle={
                persisted
                  ? 'Your data lives on this device only.'
                  : 'Safari can clear unused sites after about a week. Add Boxy to your Home Screen and back up regularly.'
              }
            />
          </Group></Fold>
        </>
      ) : null}

      {demoSupported && !acct.user ? (
        <>
          <Fold id="s.tryFull" title={t('s.tryFull')}>
          <Group>
            <Row
              icon="sparkles"
              title={t('s.loadDemo')}
              subtitle={t('s.loadDemoSub')}
              onPress={() =>
                dialog('Replace your library with the demo?', 'Everything currently in Boxy on this device will be removed.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Load demo', style: 'destructive', onPress: () => run('Demo', async () => { await loadDemo(); router.navigate('/'); }) },
                ])
              }
            />
          </Group></Fold>
        </>
      ) : null}

      <Fold id="s.library" title={t('s.library')}>
      <Group>
        <Row icon="shippingbox" title={t('s.items')} right={<ThemedText themeColor="textSecondary">{total ?? 0}</ThemedText>} />
        <Row
          icon="trash"
          title={t('s.wipe')}
          danger
          onPress={() =>
            dialog('Delete everything?', acct.user && !acct.user.demo ? 'This permanently removes all places, boxes, items and photos on this device and, because you are signed in, from your account and every device using it.' : 'This permanently removes all places, boxes, items and photos on this device.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete All', style: 'destructive', onPress: () => run('Delete', async () => { await wipeAll(); return 'All data removed.'; }) },
            ])
          }
        />
      </Group></Fold>

      <ThemedText themeColor="textSecondary" type="small" style={{ textAlign: 'center', marginTop: 24 }}>
        Boxy · version 0.1.0
      </ThemedText>
    </TabScreen>
  );
}
