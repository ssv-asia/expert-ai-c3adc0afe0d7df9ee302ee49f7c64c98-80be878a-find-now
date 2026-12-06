/** Colour labels for boxes and places, so a box is recognised by colour before it is read. */
export const BOX_COLORS: Record<string, string> = {
  red: '#E5484D',
  orange: '#F08A00',
  yellow: '#E9B800',
  green: '#2EAA55',
  teal: '#14A5A5',
  blue: '#2F7CF6',
  purple: '#8E5BE0',
  pink: '#E0488F',
  brown: '#9A6B43',
  grey: '#8A8A90',
};
export const BOX_COLOR_KEYS = Object.keys(BOX_COLORS);
export const boxColor = (k: string | null | undefined): string | null => (k ? BOX_COLORS[k] ?? null : null);
