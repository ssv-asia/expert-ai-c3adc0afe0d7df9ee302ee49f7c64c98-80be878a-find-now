import { useColorScheme as useSystemScheme } from 'react-native';

import { usePrefs } from '@/lib/prefs';

/** 'dark' or 'light': the choice made in Settings > Appearance (dark by default), or the phone's own setting. */
export function useColorScheme(): 'dark' | 'light' {
  const system = useSystemScheme();
  const { appearance } = usePrefs();
  if (appearance === 'system') return system === 'dark' ? 'dark' : 'light';
  return appearance;
}
