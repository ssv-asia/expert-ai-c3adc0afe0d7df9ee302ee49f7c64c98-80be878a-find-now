import React from 'react';
import { View } from 'react-native';

import { Chip } from '@/components/ui';
import { LANGS, getLang, setLang, useLang } from '@/lib/i18n';

/** All languages as wrapping chips, each written in its own language. */
export function LanguagePicker() {
  const lang = useLang();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
      {LANGS.map((l) => (
        <Chip key={l.code} label={l.name} selected={(lang || getLang()) === l.code} onPress={() => setLang(l.code)} />
      ))}
    </View>
  );
}
