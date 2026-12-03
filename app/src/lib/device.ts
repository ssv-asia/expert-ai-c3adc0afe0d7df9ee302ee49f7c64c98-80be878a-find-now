import { Platform } from 'react-native';

/** iPhone, iPad (including iPadOS, which calls itself a Mac) and iPod, in any browser: they are all WebKit underneath. */
export const isIOSWeb = (() => {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
})();

/** Running from the Home Screen icon rather than a browser tab. */
export function isStandalone(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return (window.navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}
