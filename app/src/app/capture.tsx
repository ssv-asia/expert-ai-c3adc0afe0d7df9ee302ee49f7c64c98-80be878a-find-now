import { useT } from '@/lib/i18n';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from '@/components/icon';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button, Chip, EmptyState, PressableScale } from '@/components/ui';
import { createNode, getNode } from '@/db/nodes';
import { NODE_KINDS, KIND_LABEL, defaultChildKind, type NodeKind } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { savePhoto } from '@/lib/photos';
import { autoCutout } from '@/lib/cutout-job';
import { localMlSupported, warmUpMl } from '@/lib/ml';
import { warmUpOcr } from '@/lib/ocr';
import { getLocalAi } from '@/lib/settings';
import { analyzePhoto, splitIntoItems } from '@/lib/analyze';
import { rememberCorrection } from '@/lib/corrections';
import type { Blob2 } from '@/lib/ml';
import { dialog } from '@/lib/dialog';
import { isIOSWeb } from '@/lib/device';
import { pickPhoto } from '@/lib/pick-photo';
import { takePendingPhoto } from '@/lib/pending-photo';

type Params = { parentId?: string; parentKind?: string; mode?: 'camera' | 'library' };

export default function CaptureScreen() {
  const t = useT();
  const params = useLocalSearchParams<Params>();
  const parentId = params.parentId ? params.parentId : null;
  const parentKind = (params.parentKind || null) as NodeKind | null;
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const camRef = useRef<CameraView>(null);

  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [shooting, setShooting] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<NodeKind>(defaultChildKind(parentKind));
  const [qty, setQty] = useState(1);
  const [tags, setTags] = useState<string[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Refs lock instantly; state alone is stale between two fast taps (double-tap saved twice).
  const savingLock = useRef(false);
  const shootLock = useRef(false);
  const [savedCount, setSavedCount] = useState(0);
  const parentNameRef = useRef<string | undefined>(undefined);
  const nameTouched = useRef(false);
  const suggestedRef = useRef<string | null>(null);
  const kindTouched = useRef(false);
  const parentKindRef = useRef<NodeKind | null>(parentKind);
  const [objects, setObjects] = useState<Blob2[]>([]);
  const [kindNote, setKindNote] = useState<string | null>(null);
  const [splitting, setSplitting] = useState<string | null>(null);
  const runId = useRef(0);

  useEffect(() => {
    // Get the on-device models ready while the camera is open, so naming the photo is instant.
    if (localMlSupported) getLocalAi().then((on) => { if (on) { warmUpMl(); warmUpOcr(); } });
  }, []);

  useEffect(() => {
    if (parentId) getNode(parentId).then((n) => (parentNameRef.current = n?.name || undefined));
  }, [parentId]);

  const resetForNext = useCallback(() => {
    runId.current += 1;
    setPhotoUri(null);
    setName('');
    setTags([]);
    setQty(1);
    setSuggestNote(null);
    setSuggesting(false);
    nameTouched.current = false;
    suggestedRef.current = null;
    kindTouched.current = false;
    setObjects([]);
    setKindNote(null);
    setKind(defaultChildKind(parentKind));
  }, [parentKind]);

  const startSuggest = useCallback(async (uri: string) => {
    const mine = ++runId.current;
    if (!localMlSupported) return;
    if (!(await getLocalAi())) {
      setSuggestNote('Turn on smart names in Settings for automatic names.');
      return;
    }
    setSuggesting(true);
    setSuggestNote(null);
    setObjects([]);
    try {
      const a = await analyzePhoto(uri, parentKindRef.current);
      if (mine !== runId.current) return;
      suggestedRef.current = a.suggested;
      if (a.name && !nameTouched.current) setName(a.name);
      if (!kindTouched.current) setKind(a.kind);
      setKindNote(a.kindSource === 'detected' ? `Looks like ${KIND_LABEL[a.kind].toLowerCase()}` : null);
      if (a.tags.length) setTags(a.tags);
      setObjects(a.objects);
      if (!a.name) setSuggestNote('Not sure what this is. Type a name instead.');
    } catch {
      if (mine !== runId.current) return;
      setSuggestNote('Could not suggest a name. Type one instead.');
    } finally {
      if (mine === runId.current) setSuggesting(false);
    }
  }, []);

  const onPhoto = useCallback(
    (uri: string) => {
      setPhotoUri(uri);
      startSuggest(uri);
    },
    [startSuggest],
  );

  const pickFromLibrary = useCallback(async () => {
    const uri = await pickPhoto({ camera: false });
    if (!uri) {
      if (!photoUri && params.mode === 'library') router.back();
      return;
    }
    onPhoto(uri);
  }, [onPhoto, photoUri, params.mode]);

  // The phone's own camera app (a plain file input): used on iPhone and iPad, and as the fallback anywhere live video fails.
  const takeWithCameraApp = useCallback(async () => {
    const uri = await pickPhoto({ camera: true });
    if (uri) onPhoto(uri);
  }, [onPhoto]);

  useEffect(() => {
    // A photo already chosen by the tap that opened this screen (web), else the native library picker.
    const pre = takePendingPhoto();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (pre) onPhoto(pre);
    else if (params.mode === 'library' && Platform.OS !== 'web') pickFromLibrary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Safari cannot always answer "is the camera allowed?"; never wait on it forever.
  const [permWaited, setPermWaited] = useState(false);
  const [camBroken, setCamBroken] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPermWaited(true), 1500);
    return () => clearTimeout(t);
  }, []);

  const shoot = useCallback(async () => {
    if (!camRef.current || shooting || shootLock.current) return;
    shootLock.current = true;
    setShooting(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      const pic = await camRef.current.takePictureAsync({ quality: 0.85 });
      if (pic?.uri) onPhoto(pic.uri);
    } catch (e) {
      dialog('Camera error', e instanceof Error ? e.message : String(e));
    } finally {
      shootLock.current = false;
      setShooting(false);
    }
  }, [shooting, onPhoto]);

  const save = useCallback(
    async (another: boolean) => {
      if (!photoUri || saving || savingLock.current) return;
      savingLock.current = true;
      setSaving(true);
      try {
        const rel = await savePhoto(photoUri);
        const created = await createNode({
          parent_id: parentId,
          kind,
          name: name.trim() || 'Untitled',
          photo_uri: rel,
          qty: kind === 'item' ? qty : 1,
          tags,
        });
        if (nameTouched.current) rememberCorrection(suggestedRef.current, name);
        autoCutout(created.id, rel); // background; never blocks saving
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (another) {
          setSavedCount((c) => c + 1);
          resetForNext();
        } else {
          router.back();
        }
      } catch (e) {
        dialog('Could not save', e instanceof Error ? e.message : String(e));
      } finally {
        savingLock.current = false;
        setSaving(false);
      }
    },
    [photoUri, saving, parentId, kind, name, qty, tags, resetForNext],
  );

  // ---- library mode waiting for picker ----
  if (!photoUri && params.mode === 'library' && savedCount === 0) {
    return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  }

  // ---- review ----
  if (photoUri) {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: theme.background }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive">
          <View style={{ height: 320, backgroundColor: '#000' }}>
            <Image source={{ uri: photoUri }} style={{ flex: 1 }} contentFit="cover" />
            <PressableScale
              onPress={() => router.back()}
              accessibilityLabel="Close"
              style={[styles.round, { position: 'absolute', top: insets.top + 8, left: 16 }]}>
              <SymbolView name="xmark" size={16} tintColor="#fff" />
            </PressableScale>
          </View>

          <View style={{ padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                value={name}
                onChangeText={(t) => {
                  nameTouched.current = true;
                  setName(t);
                }}
                placeholder={suggesting ? 'Thinking…' : 'Name'}
                placeholderTextColor={theme.textSecondary}
                autoFocus={false}
                returnKeyType="done"
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: 24,
                  fontWeight: '700',
                  color: theme.text,
                  backgroundColor: theme.backgroundElement,
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  height: 56,
                }}
              />
              {suggesting ? <ActivityIndicator /> : null}
            </View>
            {suggestNote ? (
              <ThemedText themeColor="textSecondary" type="small">
                {suggestNote}
              </ThemedText>
            ) : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {NODE_KINDS.map((k) => (
                <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => { kindTouched.current = true; setKindNote(null); setKind(k); }} />
              ))}
            </View>

            <ThemedText themeColor="textSecondary" type="small">
              {kindNote ? `${kindNote}. ` : ''}
              {kind === 'room' ? 'A place, like a room or a garage.' : kind === 'furniture' ? 'Shelves, cabinets and other places that hold boxes and things.' : kind === 'container' ? 'A box, bag or bin that holds things.' : 'The thing itself. Tap another type if this is a place or a box.'}
            </ThemedText>

            {objects.length >= 2 ? (
              <View style={{ gap: 8, padding: 14, borderRadius: 16, backgroundColor: theme.backgroundElement }}>
                <ThemedText type="smallBold">{objects.length} separate things spotted</ThemedText>
                <ThemedText themeColor="textSecondary" type="small">Make one item for each, with its own name and cut-out.</ThemedText>
                <Button
                  title={splitting ?? `Split into ${objects.length} items`}
                  icon="square.on.square"
                  disabled={!!splitting || saving}
                  onPress={async () => {
                    if (!photoUri || splitting) return;
                    setSplitting('Working…');
                    try {
                      const n = await splitIntoItems(photoUri, objects, parentId, (d, t) => setSplitting(`Naming ${d} of ${t}…`));
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                      setSplitting(null);
                      setSavedCount((c) => c + n);
                      router.back();
                    } catch (e) {
                      setSplitting(null);
                      dialog('Could not split', e instanceof Error ? e.message : String(e));
                    }
                  }}
                />
              </View>
            ) : null}

            {kind === 'item' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <ThemedText themeColor="textSecondary" type="smallBold">QUANTITY</ThemedText>
                <PressableScale onPress={() => setQty((q) => Math.max(1, q - 1))} style={[styles.step, { backgroundColor: theme.backgroundSelected }]}>
                  <SymbolView name="minus" size={16} tintColor={theme.text} />
                </PressableScale>
                <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>{qty}</Text>
                <PressableScale onPress={() => setQty((q) => q + 1)} style={[styles.step, { backgroundColor: theme.backgroundSelected }]}>
                  <SymbolView name="plus" size={16} tintColor={theme.text} />
                </PressableScale>
              </View>
            ) : null}

            {tags.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {tags.map((t) => (
                  <Chip key={t} label={t} onRemove={() => setTags((cur) => cur.filter((x) => x !== t))} />
                ))}
              </View>
            ) : null}

            <Button title={t('common.save')} icon="checkmark" onPress={() => save(false)} disabled={saving} />
            <Button title={t('cap.saveAnother')} icon="camera" kind="secondary" onPress={() => save(true)} disabled={saving} />
            <Button title={t('cap.retake')} kind="secondary" onPress={resetForNext} disabled={saving} />
            {savedCount > 0 ? (
              <ThemedText themeColor="textSecondary" type="small" style={{ textAlign: 'center' }}>
                {savedCount} saved this session
              </ThemedText>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // ---- camera ----
  const web = Platform.OS === 'web';
  // iPhone/iPad: skip live video. The shutter opens the camera app (one tap, full quality, no permission dance).
  if (web && (isIOSWeb || camBroken)) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <PressableScale onPress={() => router.back()} accessibilityLabel="Close" style={styles.round}>
            <SymbolView name="xmark" size={16} tintColor="#fff" />
          </PressableScale>
          {savedCount > 0 ? <Text style={styles.counter}>{savedCount} saved</Text> : null}
          <View style={{ width: 44 }} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 32 }}>
          <Text style={{ color: '#fff', fontSize: 22, fontWeight: '600', textAlign: 'center' }}>{t('cap.takePhoto')}</Text>
          <Text style={{ color: '#ffffffb0', fontSize: 15, textAlign: 'center' }}>
            Opens your camera. Find Now names it, cuts it out and files it.
          </Text>
        </View>
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 24 }]}>
          <PressableScale onPress={pickFromLibrary} accessibilityLabel="Library" style={styles.round}>
            <SymbolView name="photo.on.rectangle" size={18} tintColor="#fff" />
          </PressableScale>
          <PressableScale onPress={takeWithCameraApp} haptic={false} scaleTo={0.9} accessibilityLabel="Take photo" style={styles.shutterOuter}>
            <View style={styles.shutterInner} />
          </PressableScale>
          <View style={{ width: 44 }} />
        </View>
      </View>
    );
  }
  if (!perm && !(web && permWaited)) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  if (!perm?.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center' }}>
        <EmptyState symbol="camera" title={t('cap.camNeeded')} body={t('cap.camBody')}>
          <Button title={t('scan.allow')} onPress={() => { requestPerm().catch(() => setCamBroken(true)); }} />
          {web ? <Button title={t('cap.cameraApp')} kind="secondary" onPress={takeWithCameraApp} /> : null}
          <Button title={t('add.library')} kind="secondary" onPress={pickFromLibrary} />
          <Button title={t('common.cancel')} kind="secondary" onPress={() => router.back()} />
        </EmptyState>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={camRef} style={StyleSheet.absoluteFill} facing="back" flash={flash} onMountError={() => setCamBroken(true)} />
      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <PressableScale onPress={() => router.back()} accessibilityLabel="Close" style={styles.round}>
          <SymbolView name="xmark" size={16} tintColor="#fff" />
        </PressableScale>
        {savedCount > 0 ? <Text style={styles.counter}>{savedCount} saved</Text> : null}
        <PressableScale
          onPress={() => setFlash((f) => (f === 'off' ? 'on' : 'off'))}
          accessibilityLabel="Flash"
          style={styles.round}>
          <SymbolView name={flash === 'on' ? 'bolt.fill' : 'bolt.slash.fill'} size={16} tintColor="#fff" />
        </PressableScale>
      </View>
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 24 }]}>
        <PressableScale onPress={pickFromLibrary} accessibilityLabel="Library" style={styles.round}>
          <SymbolView name="photo.on.rectangle" size={18} tintColor="#fff" />
        </PressableScale>
        <PressableScale onPress={shoot} haptic={false} scaleTo={0.9} accessibilityLabel="Take photo" style={styles.shutterOuter}>
          <View style={[styles.shutterInner, shooting && { opacity: 0.5 }]} />
        </PressableScale>
        <View style={{ width: 44 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  counter: { color: '#fff', fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: 'hidden' },
  bottomBar: { position: 'absolute', left: 24, right: 24, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shutterOuter: { width: 82, height: 82, borderRadius: 41, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
