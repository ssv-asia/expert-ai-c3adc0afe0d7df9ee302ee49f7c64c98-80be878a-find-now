/** Colour themes people can pick. Each changes the page, card and line colours for dark and light; the accent colour is separate. */
type Tint = { background: string; backgroundElement: string; backgroundSelected: string; border: string; accentSoft: string };
export type ThemeDef = { dark: Tint; light: Tint };

export const THEMES: Record<string, ThemeDef> = {
  classic: {
    dark: { background: '#131215', backgroundElement: '#353338', backgroundSelected: '#444247', border: '#2E2C31', accentSoft: '#2A282D' },
    light: { background: '#F6F5F8', backgroundElement: '#FFFFFF', backgroundSelected: '#ECEBEF', border: '#E1DFE5', accentSoft: '#ECEBEF' },
  },
  midnight: {
    dark: { background: '#0A101D', backgroundElement: '#1C2842', backgroundSelected: '#283760', border: '#1B2744', accentSoft: '#16213A' },
    light: { background: '#EDF2FB', backgroundElement: '#FFFFFF', backgroundSelected: '#DEE7F8', border: '#D2DDF1', accentSoft: '#DEE7F8' },
  },
  ocean: {
    dark: { background: '#0B1618', backgroundElement: '#1D3439', backgroundSelected: '#29484F', border: '#1A2D31', accentSoft: '#162A2E' },
    light: { background: '#ECF6F7', backgroundElement: '#FFFFFF', backgroundSelected: '#D9EBED', border: '#CCE2E5', accentSoft: '#D9EBED' },
  },
  forest: {
    dark: { background: '#0E1610', backgroundElement: '#223226', backgroundSelected: '#2E4533', border: '#1C2A20', accentSoft: '#1A271D' },
    light: { background: '#EEF5EF', backgroundElement: '#FFFFFF', backgroundSelected: '#DDEBDF', border: '#CFE2D3', accentSoft: '#DDEBDF' },
  },
  sand: {
    dark: { background: '#17130E', backgroundElement: '#363027', backgroundSelected: '#483F32', border: '#2B251C', accentSoft: '#2A241B' },
    light: { background: '#F8F3EA', backgroundElement: '#FFFFFF', backgroundSelected: '#EEE4D1', border: '#E4D8C1', accentSoft: '#EEE4D1' },
  },
  plum: {
    dark: { background: '#150F19', backgroundElement: '#33243A', backgroundSelected: '#45314E', border: '#2A1D30', accentSoft: '#271B2C' },
    light: { background: '#F7F0F9', backgroundElement: '#FFFFFF', backgroundSelected: '#EBDCEE', border: '#E1CFE5', accentSoft: '#EBDCEE' },
  },
  rose: {
    dark: { background: '#190F11', backgroundElement: '#3A2327', backgroundSelected: '#4D3135', border: '#2D1C1F', accentSoft: '#2B1B1E' },
    light: { background: '#FBF0F1', backgroundElement: '#FFFFFF', backgroundSelected: '#F4DEE0', border: '#EBD0D3', accentSoft: '#F4DEE0' },
  },
  contrast: {
    dark: { background: '#000000', backgroundElement: '#1C1C1E', backgroundSelected: '#2C2C2E', border: '#8E8E93', accentSoft: '#1C1C1E' },
    light: { background: '#FFFFFF', backgroundElement: '#F2F2F4', backgroundSelected: '#E2E2E6', border: '#3A3A3C', accentSoft: '#E2E2E6' },
  },
};
export const THEME_KEYS = Object.keys(THEMES);
