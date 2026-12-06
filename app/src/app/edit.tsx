import { useT } from '@/lib/i18n';
import { Image } from 'expo-image';
import { pickPhoto } from '@/lib/pick-photo';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from '@/components/icon';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FieldInputs } from '@/components/field-inputs';
import { Button, Chip, PressableScale } from '@/components/ui';
import { BOX_COLORS, BOX_COLOR_KEYS } from '@/constants/box-colors';
import { getDb, useQuery } from '@/db';
import { getFieldValues, getRootId, listFieldsForNode, setFieldValues, type FieldDef } from '@/db/fields';
import { createNode, getNode, getTags, normalizeTag, setTags as saveTags, updateNode } from '@/db/nodes';
import { KIND_LABEL, NODE_KINDS, defaultChildKind, type NodeKind } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { deletePhotoFile, savePhoto, usePhotoUri } from '@/lib/photos';
import { dialog } from '@/lib/dialog';

type Params = { id?: string; parentId?: string; parentKind?: string };

export default function EditScreen() {
  const t = useT();
  const { id, parentId: pid, parentKind: pk } = useLocalSearchParams<Params>();
  const editing = !!id;
  const theme = useTheme();

  const [loaded, setLoaded] = useState(!editing);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [kind, setKind] = useState<NodeKind>(defaultChildKind((pk || null) as NodeKind | null));
  const [qty, setQty] = useState(1);
  const [photo, setPhoto] = useState<string | null>(null); // relative path
  const [oldPhoto, setOldPhoto] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [color, setColor] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  // Live, so fields added through "Manage fields" appear here when you come back.
  const targetId = id || pid || '';
  const { data: defsData } = useQuery(() => (targetId ? listFieldsForNode(targetId) : Promise.resolve([] as FieldDef[])), [targetId]);
  const { data: rootData } = useQuery(() => (targetId ? getRootId(targetId) : Promise.resolve(null)), [targetId]);
  const defs = defsData ?? [];
  const rootId = rootData ?? null;
  const uri = usePhotoUri(photo);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const n = await getNode(id);
      if (!n) return router.back();
      setName(n.name);
      setNotes(n.notes ?? '');
      setKind(n.kind);
      setQty(n.qty);
      setColor(n.color);
      setCode(n.code ?? '');
      setPhoto(n.photo_uri);
      setOldPhoto(n.photo_uri);
      setTags(await getTags(id));
      setValues(await getFieldValues(id));
      setLoaded(true);
    })();
  }, [id]);

  const addTag = () => {
    const t = normalizeTag(tagDraft);
    if (t && !tags.includes(t)) setTags((cur) => [...cur, t]);
    setTagDraft('');
  };

  const pick = async (source: 'camera' | 'library') => {
    try {
      // pickPhoto must run straight from the tap (iOS Safari ignores a camera request that follows an await).
      const uri = await pickPhoto({ camera: source === 'camera' });
      if (!uri) return;
      const rel = await savePhoto(uri);
      // Remove a photo chosen earlier in this same edit session but never saved.
      if (photo && photo !== oldPhoto) deletePhotoFile(photo);
      setPhoto(rel);
    } catch (e) {
      dialog('Photo failed', e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const finalName = name.trim() || 'Untitled';
      const finalCode = kind === 'item' ? null : code.trim().toUpperCase().replace(/\s+/g, '-').slice(0, 14) || null;
      if (finalCode) {
        const db = await getDb();
        const clash = await db.getFirstAsync<{ name: string }>('SELECT name FROM nodes WHERE code = ? AND id != ? AND deleted_at IS NULL', [finalCode, id ?? '']);
        if (clash) { dialog(t('code.label'), `“${finalCode}” is already used by “${clash.name || 'Untitled'}”. Pick another code name.`); setSaving(false); return; }
      }
      if (editing && id) {
        await updateNode(id, {
          name: finalName,
          notes: notes.trim() || null,
          kind,
          qty: kind === 'item' ? qty : 1,
          photo_uri: photo,
          color,
          ...(kind !== 'item' && finalCode ? { code: finalCode } : {}),
          // A new photo invalidates any old cut-out.
          ...(photo !== oldPhoto ? { cutout_uri: null } : {}),
        });
        await saveTags(id, tags);
        await setFieldValues(id, defs, values);
        if (oldPhoto && oldPhoto !== photo) deletePhotoFile(oldPhoto);
      } else {
        const created = await createNode({
          parent_id: pid ? pid : null,
          kind,
          name: finalName,
          notes: notes.trim() || null,
          qty: kind === 'item' ? qty : 1,
          photo_uri: photo,
          tags,
        });
        if (color || finalCode) await updateNode(created.id, { ...(color ? { color } : {}), ...(finalCode ? { code: finalCode } : {}) });
        if (defs.length) await setFieldValues(created.id, defs, values);
      }
      router.back();
    } catch (e) {
      dialog('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  const inputStyle = {
    fontSize: 17,
    color: theme.text,
    backgroundColor: theme.backgroundElement,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
  } as const;

  return (
    <>
      <Stack.Screen
        options={{
          title: editing ? 'Edit' : 'New',
          headerLeft: () => (
            <PressableScale onPress={() => router.back()}>
              <Text style={{ color: theme.accent, fontSize: 17 }}>{t('common.cancel')}</Text>
            </PressableScale>
          ),
          headerRight: () => (
            <PressableScale onPress={save} disabled={saving}>
              <Text style={{ color: theme.accent, fontSize: 17, fontWeight: '700' }}>{t('common.save')}</Text>
            </PressableScale>
          ),
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 160,
                height: 160,
                borderRadius: 22,
                overflow: 'hidden',
                backgroundColor: theme.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              {uri ? (
                <Image source={{ uri }} style={{ width: 160, height: 160 }} contentFit="cover" />
              ) : (
                <SymbolView name="camera" size={36} tintColor={theme.accent} />
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Chip label={t('add.photo')} onPress={() => pick('camera')} />
              <Chip label={t('edit.library')} onPress={() => pick('library')} />
              {photo ? <Chip label={t('edit.remove')} onPress={() => setPhoto(null)} /> : null}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <ThemedText type="smallBold" themeColor="textSecondary">NAME</ThemedText>
            <TextInput value={name} onChangeText={setName} placeholder={t('edit.name')} placeholderTextColor={theme.textSecondary} style={inputStyle} />
          </View>

          <View style={{ gap: 8 }}>
            <ThemedText type="smallBold" themeColor="textSecondary">TYPE</ThemedText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {NODE_KINDS.map((k) => (
                <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(k)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <ThemedText type="smallBold" themeColor="textSecondary">{t('color.label').toUpperCase()}</ThemedText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <PressableScale onPress={() => setColor(null)} accessibilityLabel={t('color.none')} accessibilityRole="radio" accessibilityState={{ selected: color === null }}
                style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: color === null ? theme.accent : theme.border, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name="xmark" size={14} tintColor={theme.textSecondary} />
              </PressableScale>
              {BOX_COLOR_KEYS.map((k) => (
                <PressableScale key={k} onPress={() => setColor(k)} accessibilityLabel={t('color.' + k)} accessibilityRole="radio" accessibilityState={{ selected: color === k }}
                  style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: BOX_COLORS[k], borderWidth: 3, borderColor: color === k ? theme.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {color === k ? <SymbolView name="checkmark" size={16} tintColor="#fff" /> : null}
                </PressableScale>
              ))}
            </View>
          </View>

          {kind !== 'item' ? (
            <View style={{ gap: 6 }}>
              <ThemedText type="smallBold" themeColor="textSecondary">{t('code.label').toUpperCase()}</ThemedText>
              <TextInput value={code} onChangeText={setCode} placeholder="A05" placeholderTextColor={theme.textSecondary} autoCapitalize="characters" autoCorrect={false} maxLength={14} accessibilityLabel={t('code.label')} style={inputStyle} />
              <ThemedText themeColor="textSecondary" type="small">{t('code.hint')}</ThemedText>
            </View>
          ) : null}

          {kind === 'item' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <ThemedText type="smallBold" themeColor="textSecondary">QUANTITY</ThemedText>
              <PressableScale onPress={() => setQty((q) => Math.max(1, q - 1))} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name="minus" size={16} tintColor={theme.text} />
              </PressableScale>
              <ThemedText style={{ fontSize: 20, fontWeight: '700', minWidth: 28, textAlign: 'center' }}>{qty}</ThemedText>
              <PressableScale onPress={() => setQty((q) => q + 1)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name="plus" size={16} tintColor={theme.text} />
              </PressableScale>
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            <ThemedText type="smallBold" themeColor="textSecondary">TAGS</ThemedText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {tags.map((t) => (
                <Chip key={t} label={t} onRemove={() => setTags((cur) => cur.filter((x) => x !== t))} />
              ))}
            </View>
            <TextInput
              value={tagDraft}
              onChangeText={setTagDraft}
              onSubmitEditing={addTag}
              onBlur={addTag}
              placeholder="Add a tag, then return"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              returnKeyType="done"
              blurOnSubmit={false}
              style={inputStyle}
            />
          </View>

          <FieldInputs defs={defs} values={values} onChange={(fid, v) => setValues((cur) => ({ ...cur, [fid]: v }))} />
          {rootId ? (
            <PressableScale onPress={() => router.push({ pathname: '/fields', params: { rootId } })} accessibilityLabel="Manage fields" style={{ alignSelf: 'flex-start' }}>
              <Text style={{ color: theme.textSecondary, fontSize: 15, fontWeight: '600' }}>{defs.length ? 'Manage fields' : '+ Add custom fields (value, date, serial …)'}</Text>
            </PressableScale>
          ) : null}

          <View style={{ gap: 6 }}>
            <ThemedText type="smallBold" themeColor="textSecondary">NOTES</ThemedText>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything worth remembering"
              placeholderTextColor={theme.textSecondary}
              multiline
              style={[inputStyle, { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]}
            />
          </View>

          <Button title={t('common.save')} icon="checkmark" onPress={save} disabled={saving} />
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}
