// Touch up the cut-out of an item: erase leftovers, restore cut-off parts, or go back to the original photo.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { CutoutEditor } from '@/components/CutoutEditor';
import { Button } from '@/components/ui';
import { getNode } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { removeCutout, saveEditedCutout } from '@/lib/cutout-job';
import { dialog } from '@/lib/dialog';
import { detectCutout, loadCutoutWork, localMlSupported, type CutoutWork } from '@/lib/ml';

export default function CutoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [work, setWork] = useState<CutoutWork | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'none' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);
  const [nodeInfo, setNodeInfo] = useState<{ photo: string; cutout: string | null } | null>(null);

  const detect = useCallback(async (photo: string) => {
    setState('loading');
    try {
      const w = await detectCutout(photo, 'best');
      if (!w) { setState('none'); return; }
      setWork(w);
      setVersion((v) => v + 1);
      setState('ready');
    } catch (e) {
      console.warn('cut-out edit failed', e);
      setState('error');
    }
  }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      const n = await getNode(id);
      if (!live || !n?.photo_uri) { setState('none'); return; }
      setNodeInfo({ photo: n.photo_uri, cutout: n.cutout_uri });
      try {
        const existing = n.cutout_uri ? await loadCutoutWork(n.photo_uri, n.cutout_uri) : null;
        if (!live) return;
        if (existing) { setWork(existing); setState('ready'); return; }
      } catch {
        // fall through to detecting again
      }
      if (live) detect(n.photo_uri);
    })();
    return () => { live = false; };
  }, [id, detect]);

  const save = useCallback(async (alpha: Uint8ClampedArray) => {
    if (!work || !nodeInfo || saving) return;
    setSaving(true);
    try {
      const ok = await saveEditedCutout(id, work, alpha, nodeInfo.cutout);
      if (!ok) { dialog('Nothing left', 'Everything was erased. Restore part of the object, or use the original photo.'); return; }
      router.back();
    } catch (e) {
      dialog('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [work, nodeInfo, saving, id]);

  const useOriginal = useCallback(async () => {
    if (nodeInfo?.cutout) await removeCutout(id, nodeInfo.cutout);
    router.back();
  }, [id, nodeInfo]);

  if (!localMlSupported) {
    return <View style={{ flex: 1, padding: 24, backgroundColor: theme.background }}><Text style={{ color: theme.text }}>Cut-out editing is not available on this device yet.</Text></View>;
  }
  return (
    <View style={{ flex: 1, padding: 16, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title: 'Edit cut-out' }} />
      {state === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <ActivityIndicator />
          <Text style={{ color: theme.textSecondary }}>Finding the object…</Text>
        </View>
      ) : state === 'ready' && work ? (
        <CutoutEditor key={version} work={work} saving={saving} onSave={save} onReset={() => nodeInfo && detect(nodeInfo.photo)} onUseOriginal={useOriginal} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <Text style={{ color: theme.text, textAlign: 'center' }}>{state === 'error' ? 'Could not prepare the cut-out.' : 'No clear object was found in this photo.'}</Text>
          <Button title="Close" kind="secondary" onPress={() => router.back()} />
        </View>
      )}
    </View>
  );
}
