import { useMemo } from 'react';

import { Colors } from '@/constants/theme';
import { THEMES } from '@/constants/themes';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { APP_COLORS, usePrefs } from '@/lib/prefs';

/** The colour palette for the current light/dark mode, the chosen colour theme and the chosen accent colour. */
export function useTheme() {
  const mode = useColorScheme();
  const { appColor, theme } = usePrefs();
  const hex = APP_COLORS[appColor] ?? null;
  return useMemo(() => {
    const base = { ...Colors[mode], ...(THEMES[theme]?.[mode] ?? {}) };
    return hex ? { ...base, accent: hex, onAccent: '#FFFFFF', accentSoft: hex + '22' } : base;
  }, [mode, theme, hex]);
}
