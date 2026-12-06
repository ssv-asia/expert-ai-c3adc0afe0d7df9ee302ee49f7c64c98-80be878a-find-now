import React from 'react';
import { TextInput, View } from 'react-native';
import { Switch } from '@/components/switch';

import { ThemedText } from '@/components/themed-text';
import { FIELD_TYPE_LABEL, type FieldDef } from '@/db/fields';
import { useTheme } from '@/hooks/use-theme';

/** One input per field, typed: text, number (numeric keypad), date (YYYY-MM-DD), yes/no switch. */
export function FieldInputs({
  defs,
  values,
  onChange,
}: {
  defs: FieldDef[];
  values: Record<string, string>;
  onChange: (fieldId: string, value: string) => void;
}) {
  const theme = useTheme();
  const input = {
    fontSize: 17,
    color: theme.text,
    backgroundColor: theme.backgroundElement,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
  } as const;
  return (
    <>
      {defs.map((d) => (
        <View key={d.id} style={{ gap: 6 }}>
          <ThemedText type="smallBold" themeColor="textSecondary" style={{ textTransform: 'uppercase' }}>
            {d.name}
          </ThemedText>
          {d.type === 'bool' ? (
            <View style={[input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
              <ThemedText>{values[d.id] === '1' ? 'Yes' : values[d.id] === '0' ? 'No' : 'Not set'}</ThemedText>
              <Switch value={values[d.id] === '1'} onValueChange={(v) => onChange(d.id, v ? '1' : '0')} />
            </View>
          ) : (
            <TextInput
              value={values[d.id] ?? ''}
              onChangeText={(t) => onChange(d.id, t)}
              placeholder={d.type === 'date' ? 'YYYY-MM-DD' : d.type === 'number' ? '0' : FIELD_TYPE_LABEL[d.type]}
              placeholderTextColor={theme.textSecondary}
              keyboardType={d.type === 'number' ? 'decimal-pad' : 'default'}
              autoCapitalize={d.type === 'text' ? 'sentences' : 'none'}
              accessibilityLabel={d.name}
              style={input}
            />
          )}
        </View>
      ))}
    </>
  );
}
