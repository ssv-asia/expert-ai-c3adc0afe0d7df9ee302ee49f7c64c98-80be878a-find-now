import { Ionicons } from '@expo/vector-icons';
import type { SFSymbol } from 'expo-symbols';
import React from 'react';

export type { SFSymbol };

type IonName = React.ComponentProps<typeof Ionicons>['name'];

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
  qrcode: 'qr-code-outline',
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
  trash: 'trash-outline',
  pencil: 'pencil',
  'pencil.tip': 'color-wand-outline',
  'arrow.up.right.square': 'open-outline',
  'arrow.down.to.line': 'enter-outline',
  printer: 'print-outline',
  'printer.dotmatrix': 'print-outline',
  'gearshape': 'settings-outline',
  'gearshape.fill': 'settings',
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
  return <Ionicons name={ion} size={size * 1.05} color={tintColor ?? '#000'} />;
}
