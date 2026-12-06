import { useMemo } from 'react';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { APP_COLORS, usePrefs } from '@/lib/prefs';

/** The colour palette for the current light/dark mode, with the person's chosen app colour applied. */
export function useTheme() {
  const scheme = useColorScheme();
  const mode = scheme === 'dark' ? 'dark' : 'light';
  const { appColor } = usePrefs();
  const base = Colors[mode];
  const hex = APP_COLORS[appColor] ?? null;
  return useMemo(() => (hex ? { ...base, accent: hex, onAccent: '#FFFFFF', accentSoft: hex + '22' } : base), [base, hex]);
}
