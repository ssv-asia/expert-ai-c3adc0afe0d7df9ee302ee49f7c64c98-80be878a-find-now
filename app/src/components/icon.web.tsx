import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { Text } from 'react-native';

import { GLYPHS } from './icon-glyphs';

export type { SFSymbol };

type IonName = string;

// SF Symbol name -> Ionicons glyph for browsers (which have no SF Symbols).
const MAP: Partial<Record<string, IonName>> = {
  house: 'home-outline',
  'house.fill': 'home',
  'square.grid.2x2': 'grid-outline',
  shippingbox: 'cube-outline',
  tag: 'pricetag-outline',
  camera: 'camera-outline',
  plus: 'add',
  'plus.circle.fill': 'add-circle',
  'xmark.circle.fill': 'close-circle',
  'arrow.up.arrow.down': 'swap-vertical',
  scissors: 'cut-outline',
  'square.on.square': 'copy-outline',
  person: 'person-outline',
  clock: 'time-outline',
  'checkmark.circle': 'checkmark-circle-outline',
  'photo.badge.checkmark': 'image-outline',
  xmark: 'close',
  minus: 'remove',
  checkmark: 'checkmark',
  'chevron.right': 'chevron-forward',
  'chevron.left': 'chevron-back',
  magnifyingglass: 'search',
  'questionmark.circle': 'help-circle-outline',
  qrcode: 'qr-code',
  'qrcode.viewfinder': 'scan-outline',
  'flashlight.on.fill': 'flashlight',
  'flashlight.off.fill': 'flashlight-outline',
  'bolt.fill': 'flash',
  'bolt.slash.fill': 'flash-off',
  sparkles: 'sparkles-outline',
  'square.and.arrow.up': 'share-outline',
  'square.and.arrow.down': 'download-outline',
  'photo.on.rectangle': 'images-outline',
  tablecells: 'document-text-outline',
  'doc.text': 'document-text-outline',
  trash: 'trash-outline',
  pencil: 'pencil',
  'pencil.tip': 'color-wand-outline',
  'arrow.up.right.square': 'open-outline',
  'arrow.down.to.line': 'enter-outline',
  printer: 'print-outline',
  'printer.dotmatrix': 'print-outline',
  'gearshape': 'settings-outline',
  'gearshape.fill': 'settings',
  'list.bullet': 'list',
  'rectangle.grid.1x2': 'albums',
  'line.3.horizontal': 'reorder-three',
  'list.bullet.indent': 'git-network',
  paintpalette: 'color-palette',
  'arrow.triangle.swap': 'swap-horizontal',
  'person.2': 'people',
  'person.2.fill': 'people',
  'lock.fill': 'lock-closed',
  'wifi.slash': 'cloud-offline',
  globe: 'language',
  'chevron.down': 'chevron-down',
  'chevron.up': 'chevron-up',
  ellipsis: 'ellipsis-horizontal',
  'rectangle.stack': 'layers',
  'camera.fill': 'camera',
  'shippingbox.fill': 'cube',
  'checkmark.circle.fill': 'checkmark-circle',
  'exclamationmark.circle.fill': 'alert-circle',
  'clock.fill': 'time',
  sparkle: 'sparkles',
  desktopcomputer: 'desktop',
  iphone: 'phone-portrait',
  'hand.raised.fill': 'hand-left',
  'arrow.uturn.backward.circle': 'arrow-undo-circle',
  'square.grid.2x2.fill': 'grid',
  'checkmark.shield.fill': 'shield-checkmark',
  'tag.fill': 'pricetags',
  'eye.fill': 'eye',
  'magnifyingglass.circle.fill': 'search',
  'questionmark.circle.fill': 'help-circle',
  bell: 'notifications-outline',
  'person.badge.plus': 'person-add-outline',
  'line.3.horizontal.decrease': 'funnel-outline',
  'plus.app': 'add-circle-outline',
  'person.crop.circle': 'person-circle-outline',
};

export function SymbolView({
  name,
  size = 20,
  tintColor,
}: {
  name: SFSymbol;
  size?: number;
  tintColor?: string;
  [key: string]: unknown;
}) {
  const ion = MAP[name] ?? 'ellipse-outline';
  const px = size * 1.05;
  return (
    <Text
      aria-hidden
      selectable={false}
      style={{ fontFamily: 'FindNowIcons', fontSize: px, lineHeight: px, width: px, height: px, textAlign: 'center', color: tintColor ?? '#000', fontStyle: 'normal', fontWeight: 'normal' } as any}>
      {GLYPHS[ion] ?? GLYPHS['ellipse-outline']}
    </Text>
  );
}
