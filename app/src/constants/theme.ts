import '@/global.css';

import { Platform } from 'react-native';

/** Design tokens. iOS-system-like palette; retheme here only. */
export const Colors = {
  light: {
    text: '#000000',
    background: '#FFFFFF',
    backgroundElement: '#F4F4F5',
    backgroundSelected: '#EBEBED',
    textSecondary: '#6E6E73',
    accent: '#111111',
    onAccent: '#FFFFFF',
    accentSoft: '#F4F4F5',
    border: '#DADADD',
    danger: '#FF3B30',
    success: '#30B158',
    shadow: '#000000',
  },
  dark: {
    text: '#FFFFFF',
    background: '#000000',
    backgroundElement: '#1A1A1C',
    backgroundSelected: '#2A2A2C',
    textSecondary: '#A1A1A6',
    accent: '#FFFFFF',
    onAccent: '#000000',
    accentSoft: '#1A1A1C',
    border: '#38383A',
    danger: '#FF453A',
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
