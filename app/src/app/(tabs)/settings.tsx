import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Switch } from '@/components/switch';

import { TabScreen } from '@/components/screen';
import { PressableScale, SectionHeader } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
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
    <View style={{ marginHorizontal: 16, borderRadius: Radius.md, backgroundColor: theme.backgroundElement, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

export default function SettingsScreen() {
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
      <SectionHeader title={t('set.guide')} />
      <Group>
        <Row icon="questionmark.circle" title={t('set.tutorial')} subtitle={t('set.tutorialSub')} onPress={() => router.push('/onboarding')} />
      </Group>
      <SectionHeader title={t('set.language')} />
      <ThemedText themeColor="textSecondary" type="small" style={{ paddingHorizontal: 16 }}>{t('set.languageSub')}</ThemedText>
      <LanguagePicker />

      {accountSupported ? (
        <>
          <SectionHeader title={t('set.account')} />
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
          </Group>
        </>
      ) : null}

      {localMlSupported ? (
        <>
          <SectionHeader title={t('set.smart')} />
          <Group>
            <Row
              icon="sparkles"
              title="Names and cut-outs"
              subtitle="Names items from the photo, privately on this device. Nothing is uploaded. About 25 MB the first time."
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
              title="Cut out new photos automatically"
              subtitle="Removes the background of each new photo. You can always touch up or undo it later."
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
              title="Sharper cut-outs"
              subtitle="Cleaner edges on thin parts. About 48 MB once, needs a recent phone. Turns itself off if memory runs out."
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
          </Group>
        </>
      ) : null}

      <SectionHeader title={t('set.people')} />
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
      </Group>

      {activity && activity.length > 0 ? (
        <>
          <SectionHeader title="Recent activity" />
          <Group>
            {activity.map((e) => (
              <Row key={e.id} icon="clock" title={e.name || 'Untitled'} subtitle={`${describeEvent(e, people ?? [])} · ${timeAgo(e.at)}`} onPress={() => openNode(e.node_id)} />
            ))}
          </Group>
        </>
      ) : null}

      <SectionHeader title="Backup & share" />
      <Group>
        <Row
          icon="square.and.arrow.down"
          title="Back up everything"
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
          title="Export as text (JSON)"
          subtitle="Readable text, photos embedded. Good for tools and diffs."
          onPress={() => run('Export', async () => `Exported ${await shareInventoryJson(null, true)} items.`)}
        />
        <Row
          icon="tablecells"
          title="Export as spreadsheet (CSV)"
          subtitle="Opens in Numbers, Excel or Sheets"
          onPress={() => run('Export', async () => `Exported ${await shareInventoryCsv(null)} rows.`)}
        />
        <Row
          icon="arrow.down.to.line"
          title="Restore or import"
          subtitle="Pick a backup zip or a JSON file. Adds to what you have."
          onPress={() =>
            run('Import', async () => {
              const n = await importBackupFile(null);
              return n ? `Imported ${n} entries.` : undefined;
            })
          }
        />
        <Row
          icon="qrcode"
          title="Print QR labels for all boxes"
          subtitle="Stickers that open the right box when scanned"
          onPress={() => router.push({ pathname: '/label', params: { id: 'all' } })}
        />
      </Group>

      {install === 'prompt' || install === 'ios' ? (
        <>
          <SectionHeader title="Install" />
          <Group>
            <Row
              icon="square.and.arrow.down"
              title="Add Find Now to your Home Screen"
              subtitle={install === 'ios' ? 'Opens full screen like an app, and Safari keeps your data safe. Tap for the steps.' : 'Opens full screen like an app and works offline.'}
              onPress={() =>
                install === 'ios'
                  ? dialog('Add to Home Screen', 'In Safari, tap the Share button (the square with an arrow), scroll down and choose “Add to Home Screen”, then tap Add. If you are using another browser on iPhone, open find.ssv.asia in Safari first.')
                  : promptInstall()
              }
            />
          </Group>
        </>
      ) : null}

      {persisted !== null ? (
        <>
          <SectionHeader title="Storage" />
          <Group>
            <Row
              icon="shippingbox"
              title={persisted ? 'Browser storage is protected' : 'Browser storage may be cleared'}
              subtitle={
                persisted
                  ? 'Your data lives on this device only.'
                  : 'Safari can clear unused sites after about a week. Add Find Now to your Home Screen and back up regularly.'
              }
            />
          </Group>
        </>
      ) : null}

      {demoSupported && !acct.user ? (
        <>
          <SectionHeader title="Try it full" />
          <Group>
            <Row
              icon="sparkles"
              title="Load the demo library"
              subtitle="See the app filled in, like a long-time user's. Replaces what is here, so back up first."
              onPress={() =>
                dialog('Replace your library with the demo?', 'Everything currently in Find Now on this device will be removed.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Load demo', style: 'destructive', onPress: () => run('Demo', async () => { await loadDemo(); router.navigate('/'); }) },
                ])
              }
            />
          </Group>
        </>
      ) : null}

      <SectionHeader title="Library" />
      <Group>
        <Row icon="shippingbox" title="Items in inventory" right={<ThemedText themeColor="textSecondary">{total ?? 0}</ThemedText>} />
        <Row
          icon="trash"
          title="Delete all data"
          danger
          onPress={() =>
            dialog('Delete everything?', acct.user && !acct.user.demo ? 'This permanently removes all places, boxes, items and photos on this device and, because you are signed in, from your account and every device using it.' : 'This permanently removes all places, boxes, items and photos on this device.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete All', style: 'destructive', onPress: () => run('Delete', async () => { await wipeAll(); return 'All data removed.'; }) },
            ])
          }
        />
      </Group>

      <ThemedText themeColor="textSecondary" type="small" style={{ textAlign: 'center', marginTop: 24 }}>
        Find Now · version 0.1.0
      </ThemedText>
    </TabScreen>
  );
}
