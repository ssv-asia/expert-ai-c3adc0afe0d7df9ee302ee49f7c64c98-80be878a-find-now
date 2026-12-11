import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, PressableScale, SectionHeader } from '@/components/ui';
import { useQuery } from '@/db';
import { FIELD_TYPES, FIELD_TYPE_LABEL, createField, deleteField, listFields, type FieldType } from '@/db/fields';
import { getNode } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { dialog } from '@/lib/dialog';

/** Manage the typed fields (Purchase date, Value, Serial number …) that apply inside one top-level place. */
export default function FieldsScreen() {
  const { rootId } = useLocalSearchParams<{ rootId: string }>();
  const theme = useTheme();
  const { data: root } = useQuery(() => getNode(rootId), [rootId]);
  const { data: defs } = useQuery(() => listFields(rootId), [rootId]);
  const [name, setName] = useState('');
  const [type, setType] = useState<FieldType>('text');

  const add = async () => {
    try {
      await createField(rootId, name, type);
      setName('');
    } catch (e) {
      dialog('Could not add field', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Fields',
          headerLeft: () => (
            <PressableScale onPress={() => router.back()} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ color: theme.text, fontSize: 17 }}>Done</Text>
            </PressableScale>
          ),
        }}
      />
      <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <ThemedText themeColor="textSecondary">
          Fields you add here appear on everything inside {root?.name ? `“${root.name}”` : 'this place'}. Values are searchable and you can sort by them.
        </ThemedText>

        <View style={{ marginHorizontal: -16 }}>
          <SectionHeader title="Current fields" />
        </View>
        {defs === undefined ? null : defs.length === 0 ? (
          <ThemedText themeColor="textSecondary">None yet.</ThemedText>
        ) : (
          defs.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.backgroundElement, borderRadius: 14, padding: 14 }}>
              <View style={{ flex: 1 }}>
                <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{d.name}</ThemedText>
                <ThemedText themeColor="textSecondary" type="small">{FIELD_TYPE_LABEL[d.type]}</ThemedText>
              </View>
              <PressableScale
                accessibilityLabel={`Delete ${d.name}`}
                onPress={() =>
                  dialog(`Delete “${d.name}”?`, 'The values you entered for this field are removed too.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => deleteField(d.id) },
                  ])
                }>
                <SymbolView name="trash" size={18} tintColor={theme.danger} />
              </PressableScale>
            </View>
          ))
        )}

        <View style={{ marginHorizontal: -16 }}>
          <SectionHeader title="Add a field" />
        </View>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name, for example Purchase date"
          placeholderTextColor={theme.textSecondary}
          onSubmitEditing={add}
          returnKeyType="done"
          accessibilityLabel="Field name"
          style={{ fontSize: 17, color: theme.text, backgroundColor: theme.backgroundElement, borderRadius: 12, paddingHorizontal: 14, minHeight: 48 }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FIELD_TYPES.map((t) => (
            <Chip key={t} label={FIELD_TYPE_LABEL[t]} selected={type === t} onPress={() => setType(t)} />
          ))}
        </View>
        <Button title="Add Field" icon="plus" onPress={add} disabled={!name.trim()} />
      </ScrollView>
    </>
  );
}
