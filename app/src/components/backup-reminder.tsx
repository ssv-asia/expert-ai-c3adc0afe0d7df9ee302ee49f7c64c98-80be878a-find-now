import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { PressableScale } from '@/components/ui';
import { useQuery } from '@/db';
import { countNodes } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { useAccount } from '@/lib/account-hook';
import { isIOSWeb, isStandalone } from '@/lib/device';
import { getLastBackup } from '@/lib/settings';

const WEEK = 7 * 24 * 3600 * 1000;
let dismissedThisSession = false;

/** Gentle nudge: everything lives on this device, so remind about a backup after a week. */
export function BackupReminder() {
  const theme = useTheme();
  const [hidden, setHidden] = useState(dismissedThisSession);
  const { data: state } = useQuery(async () => {
    const [total, last] = await Promise.all([countNodes(), getLastBackup()]);
    if (total < 3 || (last && Date.now() - last < WEEK)) return null;
    return last ? 'due' : 'never';
  }, []);
  const acct = useAccount();
  // Signed in: the account is the backup. Demo: nothing here is worth saving.
  const tip = useHomeScreenTip();
  if (tip.show && !acct.user) {
    return (
      <View style={{ marginHorizontal: 16, marginBottom: 14, borderRadius: 16, backgroundColor: theme.backgroundElement, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <SymbolView name="square.and.arrow.up" size={22} tintColor={theme.text} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>Keep your things safe</Text>
          <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Tap Share, then “Add to Home Screen”. Safari can erase a website’s saved data if it isn’t opened for a week.</Text>
        </View>
        <PressableScale onPress={tip.dismiss} accessibilityLabel="Dismiss" haptic={false}>
          <SymbolView name="xmark" size={14} tintColor={theme.textSecondary} />
        </PressableScale>
      </View>
    );
  }
  if (hidden || !state || acct.user) return null;
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 14, borderRadius: 16, backgroundColor: theme.backgroundElement, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      <SymbolView name="square.and.arrow.down" size={22} tintColor={theme.text} />
      <PressableScale onPress={() => router.navigate('/settings')} style={{ flex: 1 }} haptic={false} accessibilityLabel="Back up now">
        <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700' }}>{state === 'due' ? 'Time for a backup' : 'Back up your data'}</Text>
        <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Everything is stored on this device only. Tap to save a copy.</Text>
      </PressableScale>
      <PressableScale
        onPress={() => {
          dismissedThisSession = true;
          setHidden(true);
        }}
        accessibilityLabel="Dismiss"
        haptic={false}>
        <SymbolView name="xmark" size={14} tintColor={theme.textSecondary} />
      </PressableScale>
    </View>
  );
}

const TIP_KEY = 'boxy.homeTip';
/** iPhone Safari only: data in a browser tab can be wiped after a week unused, an installed Home Screen app is safe. */
function useHomeScreenTip() {
  const [gone, setGone] = useState(() => {
    try { return localStorage.getItem(TIP_KEY) === '1'; } catch { return false; }
  });
  return {
    show: isIOSWeb && !isStandalone() && !gone,
    dismiss: () => {
      try { localStorage.setItem(TIP_KEY, '1'); } catch { /* ignore */ }
      setGone(true);
    },
  };
}
