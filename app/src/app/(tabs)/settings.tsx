import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { SymbolView, type SFSymbol } from '@/components/icon';
import React, { useCallback, useEffect, useState } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';

import { TabScreen } from '@/components/screen';
import { PressableScale, SectionHeader } from '@/components/ui';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { countNodes, wipeAll } from '@/db/nodes';
import { useQuery } from '@/db';
import { useTheme } from '@/hooks/use-theme';
import { exportBackupZip, importBackupFile } from '@/lib/bundle';
import { shareInventoryCsv, shareInventoryJson } from '@/lib/exchange';
import { getApiKey, getAutoSuggest, getLastBackup, getLocalAi, requestPersistentStorage, setApiKey, setAutoSuggest, setLocalAi } from '@/lib/settings';
import { dialog } from '@/lib/dialog';
import { localMlSupported } from '@/lib/ml';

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
  const theme = useTheme();
  const { data: total } = useQuery(countNodes, []);
  const [keyDraft, setKeyDraft] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lastBackup, setLastBackupState] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [localAi, setLocalAiState] = useState(false);

  useEffect(() => {
    getApiKey().then((k) => setHasKey(!!k));
    getAutoSuggest().then(setAuto);
    getLastBackup().then(setLastBackupState);
    getLocalAi().then(setLocalAiState);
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

  const saveKey = async () => {
    await setApiKey(keyDraft.trim() || null);
    setHasKey(!!keyDraft.trim());
    setKeyDraft('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  return (
    <TabScreen title="SETTINGS">
      {localMlSupported ? (
        <>
          <SectionHeader title="On-device smart features" />
          <Group>
            <Row
              icon="sparkles"
              title="Names and cut-outs"
              subtitle="Free. Runs in this browser and nothing is uploaded. Downloads about 16 MB the first time you use it."
              right={
                <Switch
                  value={localAi}
                  onValueChange={(v) => {
                    setLocalAiState(v);
                    setLocalAi(v);
                  }}
                />
              }
            />
          </Group>
        </>
      ) : null}

      <SectionHeader title={localMlSupported ? 'Better names (optional)' : 'Smart suggestions'} />
      <Group>
        <Row
          icon="sparkles"
          title="Suggest names from photos"
          subtitle={hasKey ? 'On. Photos are sent to the vision API.' : 'Needs an API key below.'}
          right={
            <Switch
              value={auto && hasKey}
              disabled={!hasKey}
              onValueChange={(v) => {
                setAuto(v);
                setAutoSuggest(v);
              }}
            />
          }
        />
        <View style={{ padding: 14, gap: 10 }}>
          <TextInput
            value={keyDraft}
            onChangeText={setKeyDraft}
            placeholder={hasKey ? 'Key saved. Paste a new one to replace' : 'Paste your Anthropic API key'}
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            style={{
              fontSize: 16,
              color: theme.text,
              backgroundColor: theme.backgroundSelected,
              borderRadius: 10,
              paddingHorizontal: 12,
              height: 42,
            }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressableScale
              onPress={saveKey}
              disabled={!keyDraft.trim()}
              style={{ backgroundColor: theme.accent, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10, opacity: keyDraft.trim() ? 1 : 0.4 }}>
              <Text style={{ color: theme.onAccent, fontWeight: '600' }}>Save Key</Text>
            </PressableScale>
            {hasKey ? (
              <PressableScale
                onPress={async () => {
                  await setApiKey(null);
                  setHasKey(false);
                }}
                style={{ backgroundColor: theme.backgroundSelected, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10 }}>
                <Text style={{ color: theme.danger, fontWeight: '600' }}>Remove</Text>
              </PressableScale>
            ) : null}
          </View>
          <ThemedText themeColor="textSecondary" type="small">
            Optional. Your key stays on this device. When it is set, photos are sent to Anthropic to get a name, and your own account is billed.
          </ThemedText>
        </View>
      </Group>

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

      <SectionHeader title="Library" />
      <Group>
        <Row icon="shippingbox" title="Items in inventory" right={<ThemedText themeColor="textSecondary">{total ?? 0}</ThemedText>} />
        <Row
          icon="trash"
          title="Delete all data"
          danger
          onPress={() =>
            dialog('Delete everything?', 'This permanently removes all places, boxes, items and photos on this device.', [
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
