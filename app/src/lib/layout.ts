import { Platform, useWindowDimensions } from 'react-native';

export const SIDEBAR_W = 340;

/** Phone vs computer. On a wide browser window the app shows a permanent sidebar with the whole inventory. */
export function useLayout() {
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 900;
  const content = wide ? Math.min(width - SIDEBAR_W, 1000) : Math.min(width, 640);
  return { wide, width, content };
}
