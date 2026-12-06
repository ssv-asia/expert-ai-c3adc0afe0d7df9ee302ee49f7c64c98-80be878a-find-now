import { useT } from '@/lib/i18n';
import '@/lib/zxing-local';
import * as Haptics from 'expo-haptics';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { openNode } from '@/components/node-views';
import { ThemedText } from '@/components/themed-text';
import { Button, EmptyState } from '@/components/ui';
import { getNode } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { parseNodeQr } from '@/lib/qr';
import { dialog } from '@/lib/dialog';
import { pickPhoto } from '@/lib/pick-photo';
import { scanQrFromPhoto } from '@/lib/qr-photo';

export default function ScanScreen() {
  const tt = useT();
  const theme = useTheme();
  const [perm, requestPerm] = useCameraPermissions();
  const [active, setActive] = useState(false);
  const [torch, setTorch] = useState(false);
  const busy = useRef(false);

  useFocusEffect(
    useCallback(() => {
      busy.current = false;
      setActive(true);
      return () => setActive(false);
    }, []),
  );

  const onScan = useCallback(async ({ data }: { data: string }) => {
    if (busy.current) return;
    busy.current = true;
    const id = parseNodeQr(data);
    if (!id) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      dialog('Not a Find Now label', 'This QR code was not made by Find Now.', [
        { text: 'OK', onPress: () => (busy.current = false) },
      ]);
      return;
    }
    const node = await getNode(id);
    if (!node) {
      dialog('Not found', 'That label points to something that is not in this inventory.', [
        { text: 'OK', onPress: () => (busy.current = false) },
      ]);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    openNode(id);
    setTimeout(() => (busy.current = false), 1500);
  }, []);

  // Safari cannot always answer "is the camera allowed?"; show the buttons rather than a blank screen.
  const [permWaited, setPermWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPermWaited(true), 1500);
    return () => clearTimeout(t);
  }, []);
  const scanPhoto = async () => {
    const uri = await pickPhoto({ camera: true });
    if (!uri) return;
    const text = await scanQrFromPhoto(uri);
    if (text) onScan({ data: text });
    else dialog('No QR code found', 'Try again with the label filling more of the photo.');
  };

  if (!perm && !(Platform.OS === 'web' && permWaited)) return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  if (!perm?.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center' }}>
        <EmptyState
          symbol="qrcode.viewfinder"
          title={tt('scan.title')}
          body={tt('scan.body')}>
          <Button title={tt('scan.allow')} onPress={() => { requestPerm().catch(() => {}); }} />
          {Platform.OS === 'web' ? <Button title={tt('scan.fromPhoto')} kind="secondary" onPress={scanPhoto} /> : null}
        </EmptyState>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {active ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={onScan}
        />
      ) : null}
      <View style={styles.overlay} pointerEvents="box-none">
        <ThemedText style={styles.hint}>Point at a Find Now QR label</ThemedText>
        <View style={styles.frame} />
        <Button
          title={torch ? 'Light Off' : 'Light On'}
          icon={torch ? 'flashlight.on.fill' : 'flashlight.off.fill'}
          kind="secondary"
          onPress={() => setTorch((t) => !t)}
        />
        {Platform.OS === 'web' ? <Button title={tt('scan.fromPhoto')} kind="secondary" onPress={scanPhoto} style={{ marginTop: 8 }} /> : null}
        <Text style={{ height: 90 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'space-between', paddingTop: 90 },
  hint: { color: '#fff', fontWeight: '600', fontSize: 17, textShadowColor: '#0008', textShadowRadius: 6 },
  frame: { width: 240, height: 240, borderRadius: 28, borderWidth: 3, borderColor: '#fff' },
});
