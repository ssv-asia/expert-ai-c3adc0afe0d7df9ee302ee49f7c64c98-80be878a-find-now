import React from 'react';
import { View } from 'react-native';

import { SymbolView, type SFSymbol } from '@/components/icon';
import { PressableScale } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/lib/i18n';
import { setPref, VIEW_MODES, type ViewMode } from '@/lib/prefs';

const MODE_ICON: Record<ViewMode, SFSymbol> = { list: 'list.bullet', detailed: 'tablecells', compact: 'line.3.horizontal', grid: 'square.grid.2x2', cards: 'rectangle.grid.1x2', tree: 'list.bullet.indent' };

export function ViewSwitcher({ mode }: { mode: ViewMode }) {
  const theme = useTheme();
  const t = useT();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: theme.backgroundElement, borderRadius: 12, padding: 2 }}>
      {VIEW_MODES.map((m) => (
        <PressableScale key={m} onPress={() => setPref('view', m)} accessibilityRole="radio" accessibilityState={{ selected: mode === m }} accessibilityLabel={t('view.' + m)} hitSlop={4}
          style={{ width: 34, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? theme.accent : 'transparent' }}>
          <SymbolView name={MODE_ICON[m]} size={16} tintColor={mode === m ? theme.onAccent : theme.textSecondary} />
        </PressableScale>
      ))}
    </View>
  );
}

