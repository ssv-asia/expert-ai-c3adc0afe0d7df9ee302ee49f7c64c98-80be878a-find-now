import React, { useState } from 'react';
import { View } from 'react-native';

import { BackupReminder } from '@/components/backup-reminder';
import { FloatingBar } from '@/components/floating-bar';
import { NodeGrid } from '@/components/node-views';
import { TabScreen } from '@/components/screen';
import { Button, EmptyState, SortButton, type SortMode } from '@/components/ui';
import { useQuery } from '@/db';
import { listChildren } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { showAddMenu } from '@/lib/add-menu';

export default function PlacesScreen() {
  const theme = useTheme();
  const [sort, setSort] = useState<SortMode>('manual');
  const { data } = useQuery(() => listChildren(null, { sort }), [sort]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <TabScreen title="PLACES">
        <BackupReminder />
        {data === undefined ? null : data.length === 0 ? (
          <EmptyState
            symbol="house"
            title="Start with a room"
            body="Photograph a room or area first, then add shelves, boxes and items inside it. Everything stays findable with Search.">
            <View style={{ gap: 12, alignSelf: 'stretch' }}>
              <Button title="Add First Place" icon="camera" onPress={() => showAddMenu(null, null)} />
            </View>
          </EmptyState>
        ) : (
          <>
            {data.length > 1 ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 12, alignItems: 'flex-end' }}>
                <SortButton value={sort} onChange={setSort} />
              </View>
            ) : null}
            <NodeGrid nodes={data} />
          </>
        )}
      </TabScreen>
      <FloatingBar parentId={null} parentKind={null} placeholder="Search everything" />
    </View>
  );
}
