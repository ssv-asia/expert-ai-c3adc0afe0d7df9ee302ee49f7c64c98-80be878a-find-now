import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { PressableScale } from '@/components/ui';
import { deleteNode, restoreNodes } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/lib/i18n';
import { selection, useSelection } from '@/lib/selection';
import { toast } from '@/lib/toast';

/** Appears above the tab bar while rows are ticked: move or delete them all at once. */
export function SelectionBar() {
  const theme = useTheme();
  const t = useT();
  const { active, ids } = useSelection();
  if (!active) return null;
  const btn = (label: string, onPress: () => void, color: string = theme.text) => (
    <PressableScale onPress={onPress} accessibilityLabel={label} style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' }}>
      <Text style={{ color, fontSize: 16, fontWeight: '700' }}>{label}</Text>
    </PressableScale>
  );
  const remove = async () => {
    const all: string[] = [];
    for (const id of ids) all.push(...(await deleteNode(id)));
    selection.clear();
    toast(t('toast.deletedN', { n: ids.length }), { label: t('toast.undo'), onPress: () => restoreNodes(all) });
  };
  return (
    <View accessibilityRole="toolbar" style={{ position: 'absolute', left: 12, right: 12, bottom: 12, borderRadius: 22, backgroundColor: theme.backgroundElement, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
      {btn(t('sel.done'), () => selection.clear(), theme.textSecondary)}
      <Text style={{ color: theme.text, fontSize: 15, fontWeight: '600' }}>{t('sel.count', { n: ids.length })}</Text>
      <View style={{ flexDirection: 'row' }}>
        {btn(t('sel.move'), () => router.push({ pathname: '/move', params: { id: ids.join(',') } }))}
        {btn(t('sel.delete'), remove, '#E5484D')}
      </View>
    </View>
  );
}
