import { Redirect, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { EmptyState, Button } from '@/components/ui';
import { getNode } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/lib/i18n';

/** A scanned label (https://…/n/<id>) lands here: straight into the box, or a kind explanation if it is not on this device. */
export default function OpenLabel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const t = useT();
  const [state, setState] = useState<'checking' | 'found' | 'missing'>('checking');
  useEffect(() => {
    let alive = true;
    getNode(String(id)).then((n) => alive && setState(n ? 'found' : 'missing')).catch(() => alive && setState('missing'));
    return () => { alive = false; };
  }, [id]);
  if (state === 'found') return <Redirect href={{ pathname: '/node/[id]', params: { id: String(id) } }} />;
  if (state === 'checking') return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center' }}>
      <EmptyState symbol="qrcode.viewfinder" title={t('label.missingTitle')} body={t('label.missingBody')}>
        <Button title={t('label.signIn')} onPress={() => router.replace('/account')} />
        <Button title={t('label.home')} kind="secondary" onPress={() => router.replace('/')} />
      </EmptyState>
    </View>
  );
}
