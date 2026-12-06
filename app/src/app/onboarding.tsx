import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SymbolView, type SFSymbol } from '@/components/icon';
import { LanguagePicker } from '@/components/language-picker';
import { ThemedText } from '@/components/themed-text';
import { Button, PressableScale } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';
import { demoSupported, loadDemo } from '@/lib/demo';
import { dialog } from '@/lib/dialog';
import { markOnboardingSeen, useT } from '@/lib/i18n';

type Slide = { icon: SFSymbol; extras: [SFSymbol, SFSymbol]; benefits?: { icon: SFSymbol; key: string }[] };
const SLIDES: Slide[] = [
  { icon: 'questionmark.circle.fill', extras: ['clock.fill', 'exclamationmark.circle.fill'] },
  { icon: 'camera.fill', extras: ['sparkles', 'shippingbox.fill'] },
  { icon: 'magnifyingglass', extras: ['house.fill', 'shippingbox.fill'] },
  { icon: 'qrcode', extras: ['paintpalette', 'tag.fill'] },
  { icon: 'arrow.triangle.swap', extras: ['person.2.fill', 'checkmark.circle.fill'] },
  { icon: 'sparkles', extras: ['clock.fill', 'checkmark.shield.fill'], benefits: [
    { icon: 'clock.fill', key: 'obx.6.b1' }, { icon: 'tag.fill', key: 'obx.6.b2' }, { icon: 'checkmark.circle.fill', key: 'obx.6.b3' }, { icon: 'shippingbox.fill', key: 'obx.6.b4' },
  ] },
  { icon: 'lock.fill', extras: ['wifi.slash', 'checkmark.shield.fill'] },
  { icon: 'sparkle', extras: ['camera.fill', 'shippingbox.fill'] },
];
const LAST = SLIDES.length - 1;

/** First-visit welcome guide: why, how, and a clear first step. Skippable at every step; replayable from Settings. */
export default function Onboarding() {
  const t = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const finish = () => { markOnboardingSeen(); router.back(); };
  const startPhoto = () => { markOnboardingSeen(); router.back(); setTimeout(() => showAddMenu(null, null), 250); };
  const startDemo = async () => {
    markOnboardingSeen(); router.back();
    try { await loadDemo(); } catch (e: any) { dialog('Demo failed', String(e?.message ?? e)); }
  };
  const n = i + 1;
  // Swipe and arrow keys move between steps (the buttons always work too).
  const go = (d: number) => setI((k) => Math.max(0, Math.min(LAST, k + d)));
  const touchX = useRef<number | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const rtl = document.documentElement.dir === 'rtl';
      if (e.key === 'ArrowRight') setI((k) => Math.max(0, Math.min(LAST, k + (rtl ? -1 : 1))));
      else if (e.key === 'ArrowLeft') setI((k) => Math.max(0, Math.min(LAST, k + (rtl ? 1 : -1))));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <View
      onTouchStart={(e) => { touchX.current = e.nativeEvent.pageX; }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.nativeEvent.pageX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 60) go((dx < 0 ? 1 : -1) * (Platform.OS === 'web' && document.documentElement.dir === 'rtl' ? -1 : 1));
      }}
      style={{ flex: 1, backgroundColor: theme.background, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', minHeight: 40 }}>
        {i < LAST ? (
          <PressableScale onPress={finish} accessibilityRole="button" accessibilityLabel={t('ob.skip')} hitSlop={12} style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 16, fontWeight: '500' }}>{t('ob.skip')}</Text>
          </PressableScale>
        ) : null}
      </View>

      <View key={i} style={styles.slide} accessibilityLiveRegion="polite">
        <View style={styles.scene}>
          <View style={[styles.badge, { backgroundColor: theme.accent }]}>
            <SymbolView name={SLIDES[i].icon} size={64} tintColor={theme.onAccent} />
          </View>
          <View style={[styles.mini, { backgroundColor: theme.accentSoft, borderColor: theme.border, top: -4, right: -18 }]}>
            <SymbolView name={SLIDES[i].extras[0]} size={22} tintColor={theme.accent} />
          </View>
          <View style={[styles.mini, { backgroundColor: theme.accentSoft, borderColor: theme.border, bottom: -4, left: -18 }]}>
            <SymbolView name={SLIDES[i].extras[1]} size={22} tintColor={theme.accent} />
          </View>
        </View>
        <ThemedText accessibilityRole="header" style={[styles.title, { fontFamily: Fonts.serif }]}>{t(`obx.${n}.title`)}</ThemedText>
        {SLIDES[i].benefits ? (
          <View style={{ gap: 12, alignSelf: 'stretch', maxWidth: 420 }}>
            {SLIDES[i].benefits!.map((b) => (
              <View key={b.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <SymbolView name={b.icon} size={18} tintColor={theme.onAccent} />
                </View>
                <ThemedText style={{ flex: 1, fontSize: 16.5, lineHeight: 22 }}>{t(b.key)}</ThemedText>
              </View>
            ))}
          </View>
        ) : (
          <ThemedText themeColor="textSecondary" style={styles.body}>{t(`obx.${n}.body`)}</ThemedText>
        )}
        {i === 0 ? <LanguagePicker /> : null}
      </View>

      <View style={styles.dots} accessibilityLabel={t('ob.step', { n, total: SLIDES.length })}>
        {SLIDES.map((_, k) => (
          <View key={k} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? theme.accent : theme.border }} />
        ))}
      </View>

      {i < LAST ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {i > 0 ? <Button title={t('ob.back')} kind="secondary" onPress={() => setI(i - 1)} style={{ flex: 1 }} /> : null}
          <Button title={t('ob.next')} onPress={() => setI(i + 1)} style={{ flex: 2 }} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Button title={t('ob.photo')} icon="camera" onPress={startPhoto} />
          {demoSupported ? <Button title={t('ob.demo')} kind="secondary" onPress={startDemo} /> : null}
          <PressableScale onPress={finish} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 10 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 16, fontWeight: '500' }}>{t('ob.explore')}</Text>
          </PressableScale>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, ...(Platform.OS === 'web' ? ({ animation: 'fn-fade 260ms ease-out' } as any) : null) },
  scene: { width: 128, height: 128, marginBottom: 12 },
  badge: { width: 128, height: 128, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  mini: { position: 'absolute', width: 48, height: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 32, lineHeight: 38, textAlign: 'center', fontWeight: '400' },
  body: { fontSize: 17, lineHeight: 25, textAlign: 'center', maxWidth: 420 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingBottom: 20 },
});
