import { useT } from '@/lib/i18n';
import { Image } from 'expo-image';
import { pickPhoto } from '@/lib/pick-photo';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from '@/components/icon';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FieldInputs } from '@/components/field-inputs';
import { Button, Chip, KindIcon, PressableScale } from '@/components/ui';
import { Card, GroupLabel } from '@/components/sheet';
import { Fold } from '@/components/fold';
import { BOX_COLORS, BOX_COLOR_KEYS, boxColor } from '@/constants/box-colors';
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
    fontSize: 18,
    color: theme.text,
    paddingHorizontal: 4,
    minHeight: 48,
    outlineStyle: 'none',
  } as any;
  const shown = boxColor(color);

  return (
    <>
      <Stack.Screen
        options={{
          title: editing ? 'Edit' : 'New',
          headerLeft: () => (
            <PressableScale onPress={() => router.back()} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ color: theme.textSecondary, fontSize: 17 }}>{t('common.cancel')}</Text>
            </PressableScale>
          ),
          headerRight: () => (
            <PressableScale onPress={save} disabled={saving} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ color: '#3478F6', fontSize: 17, fontWeight: '700' }}>{t('common.save')}</Text>
            </PressableScale>
          ),
        }}
      />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ paddingVertical: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', paddingVertical: 12 }}>
            <View style={{ width: 150, height: 150, borderRadius: uri ? 28 : 75, overflow: 'hidden', borderWidth: 5, borderColor: theme.backgroundElement, backgroundColor: shown ?? theme.backgroundSelected, alignItems: 'center', justifyContent: 'center' }}>
              {uri ? <Image source={{ uri }} style={{ width: 150, height: 150 }} contentFit="cover" /> : <KindIcon kind={kind} size={56} color={shown ? '#fff' : theme.textSecondary} />}
            </View>
          </View>

          <GroupLabel>{t('edit.type')}</GroupLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 }}>
            {NODE_KINDS.map((k) => (
              <PressableScale key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: kind === k }} accessibilityLabel={KIND_LABEL[k]}
                style={{ width: '48%', flexGrow: 1, height: 60, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: theme.backgroundElement, borderWidth: 2, borderColor: kind === k ? theme.textSecondary : 'transparent' }}>
                <KindIcon kind={k} size={22} color={theme.text} />
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: '600' }}>{KIND_LABEL[k]}</Text>
              </PressableScale>
            ))}
          </View>

          <GroupLabel>{t('edit.identification')}</GroupLabel>
          <Card style={{ marginHorizontal: 16, padding: 16, gap: 10 }}>
            <TextInput value={name} onChangeText={setName} placeholder={t('edit.name')} placeholderTextColor={theme.textSecondary} accessibilityLabel={t('edit.name')} autoFocus={!editing} style={inputStyle} />
            <View style={{ height: 1, backgroundColor: theme.border }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 6, paddingHorizontal: 2 }} accessibilityRole="radiogroup">
              <PressableScale onPress={() => setColor(null)} accessibilityLabel={t('color.none')} accessibilityRole="radio" accessibilityState={{ selected: color === null }}
                style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: color === null ? theme.text : theme.border, alignItems: 'center', justifyContent: 'center' }}>
                <SymbolView name="xmark" size={14} tintColor={theme.textSecondary} />
              </PressableScale>
              {BOX_COLOR_KEYS.map((k) => (
                <PressableScale key={k} onPress={() => setColor(k)} accessibilityLabel={t('color.' + k)} accessibilityRole="radio" accessibilityState={{ selected: color === k }}
                  style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: BOX_COLORS[k], borderWidth: 3, borderColor: color === k ? theme.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {color === k ? <SymbolView name="checkmark" size={16} tintColor="#fff" /> : null}
                </PressableScale>
              ))}
            </ScrollView>
          </Card>

          {kind !== 'item' ? (
            <>
              <GroupLabel>{t('code.label')}</GroupLabel>
              <Card style={{ marginHorizontal: 16, padding: 16, gap: 6 }}>
                <TextInput value={code} onChangeText={setCode} placeholder="A05" placeholderTextColor={theme.textSecondary} autoCapitalize="characters" autoCorrect={false} maxLength={14} accessibilityLabel={t('code.label')} style={inputStyle} />
                <ThemedText themeColor="textSecondary" type="small">{t('code.hint')}</ThemedText>
              </Card>
            </>
          ) : (
            <>
              <GroupLabel>{t('attr.amount')}</GroupLabel>
              <Card style={{ marginHorizontal: 16, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
                <PressableScale onPress={() => setQty((q) => Math.max(1, q - 1))} accessibilityLabel="Decrease quantity" style={{ width: 64, height: 56, borderRadius: 14, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
                  <SymbolView name="minus" size={24} tintColor={theme.text} />
                </PressableScale>
                <ThemedText style={{ fontSize: 34, lineHeight: 40, fontWeight: '800', minWidth: 48, textAlign: 'center' }}>{qty}</ThemedText>
                <PressableScale onPress={() => setQty((q) => q + 1)} accessibilityLabel="Increase quantity" style={{ width: 64, height: 56, borderRadius: 14, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
                  <SymbolView name="plus" size={24} tintColor={theme.text} />
                </PressableScale>
              </Card>
            </>
          )}

          <Fold id="edit-tags" title={t('edit.tags')} summary={tags.join(', ')} defaultOpen={tags.length > 0}>
                    <Card style={{ marginHorizontal: 16, padding: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {tags.map((g) => (
                <Chip key={g} label={g} onRemove={() => setTags((cur) => cur.filter((x) => x !== g))} />
              ))}
            </View>
            <TextInput
              value={tagDraft}
              onChangeText={setTagDraft}
              onSubmitEditing={addTag}
              onBlur={addTag}
              placeholder={t('edit.tagHint')}
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              returnKeyType="done"
              blurOnSubmit={false}
              style={inputStyle}
            />
          </Card>
          </Fold>

          <Fold id="edit-notes" title={t('edit.notes')} summary={notes.trim().slice(0, 60)} defaultOpen={notes.trim().length > 0}>
                    <Card style={{ marginHorizontal: 16, padding: 14 }}>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything worth remembering"
              placeholderTextColor={theme.textSecondary}
              multiline
              style={[inputStyle, { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]}
            />
          </Card>
          </Fold>

          <Fold id="edit-attrs" title={t('edit.attributes')} summary={defs.length ? defs.map((d) => d.name).join(', ') : ''} defaultOpen={defs.length > 0}>
                    <Card style={{ marginHorizontal: 16, padding: 14, gap: 12 }}>
            <FieldInputs defs={defs} values={values} onChange={(fid, v) => setValues((cur) => ({ ...cur, [fid]: v }))} />
            {rootId ? (
              <PressableScale onPress={() => router.push({ pathname: '/fields', params: { rootId } })} accessibilityLabel="Manage fields" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 44 }}>
                <SymbolView name="plus.app" size={22} tintColor={theme.text} />
                <Text style={{ color: theme.text, fontSize: 17, fontWeight: '500' }}>{defs.length ? t('edit.manageFields') : t('edit.addAttribute')}</Text>
              </PressableScale>
            ) : null}
          </Card>
          </Fold>

          <Fold id="edit-photo" title={t('edit.photoOptional')} summary={photo ? 'Photo added' : 'No photo'} defaultOpen={!editing || !!photo}>
                    <Card style={{ marginHorizontal: 16, padding: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Chip label={t('add.photo')} onPress={() => pick('camera')} />
            <Chip label={t('edit.library')} onPress={() => pick('library')} />
            {photo ? <Chip label={t('edit.remove')} onPress={() => setPhoto(null)} /> : null}
          </Card>
          </Fold>

          <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
            <Button title={t('common.save')} icon="checkmark" onPress={save} disabled={saving} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}
