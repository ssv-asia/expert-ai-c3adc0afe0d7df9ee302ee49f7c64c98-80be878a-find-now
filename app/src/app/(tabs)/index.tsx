import { SymbolView } from '@/components/icon';
import React from 'react';
import { View } from 'react-native';

import { NodeGrid } from '@/components/node-views';
import { TabScreen } from '@/components/screen';
import { Button, EmptyState, PressableScale } from '@/components/ui';
import { useQuery } from '@/db';
import { listChildren } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';

export default function PlacesScreen() {
  const theme = useTheme();
  const { data } = useQuery(() => listChildren(null), []);

  return (
    <TabScreen
      title="Places"
      right={
        <PressableScale
          onPress={() => showAddMenu(null, null)}
          accessibilityLabel="Add a place"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: theme.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <SymbolView name="plus" size={20} tintColor="#fff" />
        </PressableScale>
      }>
      {data === undefined ? null : data.length === 0 ? (
        <EmptyState
          symbol="house"
          title="Start with a room"
          body="Photograph a room or area first, then add shelves, boxes and items inside it. Everything stays findable from the Find tab.">
          <View style={{ gap: 12, alignSelf: 'stretch' }}>
            <Button title="Add First Place" icon="camera" onPress={() => showAddMenu(null, null)} />
          </View>
        </EmptyState>
      ) : (
        <NodeGrid nodes={data} />
      )}
    </TabScreen>
  );
}
