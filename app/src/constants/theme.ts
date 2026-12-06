import '@/global.css';

import { Platform } from 'react-native';

/** Design tokens. iOS-system-like palette; retheme here only. */
export const Colors = {
  light: {
    text: '#131215',
    background: '#F6F5F8',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#ECEBEF',
    textSecondary: '#6F6C75',
    accent: '#131215',
    onAccent: '#FFFFFF',
    accentSoft: '#ECEBEF',
    border: '#E1DFE5',
    danger: '#E5303A',
    success: '#1F9D4D',
    shadow: '#000000',
  },
  dark: {
    text: '#FFFFFF',
    background: '#131215',
    backgroundElement: '#353338',
    backgroundSelected: '#444247',
    textSecondary: '#A09DA5',
    accent: '#FFFFFF',
    onAccent: '#131215',
    accentSoft: '#2A282D',
    border: '#2E2C31',
    danger: '#FF5A52',
    success: '#32D74B',
    shadow: '#000000',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
