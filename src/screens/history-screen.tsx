// Kotlin ke HistoryScreen.kt ka port.
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SessionBrief } from '../domain/models';
import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { AppCard, AppText, EmptyState, StatusChip } from '../ui/components';
import { AppDialog, DialogButton, DialogText, IconButton } from '../ui/controls';
import { formatClock12 } from '../viewmodels/session-text';
import type { HistoryGroup } from '../viewmodels/history-logic';
import { useHistoryViewModel } from '../viewmodels/use-history-view-model';

type ListItem =
  | { key: string; kind: 'top' }
  | { key: string; kind: 'empty' }
  | { key: string; kind: 'header'; label: string }
  | { key: string; kind: 'row'; brief: SessionBrief };

function buildItems(groups: HistoryGroup[], showEmpty: boolean): ListItem[] {
  const items: ListItem[] = [{ key: 'top', kind: 'top' }];
  if (showEmpty) items.push({ key: 'empty', kind: 'empty' });
  for (const group of groups) {
    items.push({ key: `header-${group.label}`, kind: 'header', label: group.label });
    for (const brief of group.sessions) items.push({ key: `session-${brief.id}`, kind: 'row', brief });
  }
  return items;
}

export function HistoryScreen({
  onBack,
  onOpenSummary,
}: {
  onBack: () => void;
  onOpenSummary: (sessionId: number) => void;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const state = useHistoryViewModel();
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  const items = buildItems(state.groups, !state.isLoading && state.groups.length === 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.sm,
          paddingBottom: insets.bottom + Spacing.xxl,
          paddingHorizontal: Spacing.screenHorizontal,
          gap: Spacing.md,
        }}
        renderItem={({ item }) => {
          switch (item.kind) {
            case 'top':
              return (
                <View style={{ gap: Spacing.xs }}>
                  <IconButton
                    icon="arrow-left"
                    label="Back"
                    color={colors.onBackground}
                    onPress={onBack}
                    style={{ marginLeft: -12 }}
                  />
                  <AppText variant="headlineLarge">History</AppText>
                  <AppText variant="bodyMedium" color="onSurfaceVariant">
                    {state.isLoading ? 'Loading...' : `${state.totalSessions} sessions`}
                  </AppText>
                </View>
              );
            case 'empty':
              return (
                <EmptyState
                  icon="history"
                  title="No history yet"
                  message="Finish your first session and it will show up here."
                />
              );
            case 'header':
              return (
                <AppText variant="labelLarge" color="onSurfaceVariant" style={{ paddingTop: Spacing.md }}>
                  {item.label}
                </AppText>
              );
            default:
              return (
                <HistoryRow
                  brief={item.brief}
                  onPress={() => onOpenSummary(item.brief.id)}
                  onDelete={() => setPendingDeleteId(item.brief.id)}
                />
              );
          }
        }}
      />

      {pendingDeleteId !== null ? (
        <AppDialog
          title="Delete this session?"
          onDismiss={() => setPendingDeleteId(null)}
          dismissButton={<DialogButton text="Cancel" onPress={() => setPendingDeleteId(null)} />}
          confirmButton={
            <DialogButton
              text="Delete"
              color={colors.error}
              onPress={() => {
                const id = pendingDeleteId;
                setPendingDeleteId(null);
                void state.delete(id);
              }}
            />
          }
        >
          <DialogText>This session and all its details will be removed.</DialogText>
        </AppDialog>
      ) : null}
    </View>
  );
}

function HistoryRow({
  brief,
  onPress,
  onDelete,
}: {
  brief: SessionBrief;
  onPress: () => void;
  onDelete: () => void;
}) {
  const { colors } = useAppTheme();
  const completed = brief.status === 'COMPLETED';
  const focusedMinutes = Math.floor(brief.focusedMs / 60_000);
  const plannedMinutes = Math.floor(brief.plannedTotalMs / 60_000);

  return (
    <AppCard onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <View style={{ flex: 1, gap: Spacing.xs }}>
          <AppText variant="titleMedium" color="onSurface">
            {`${focusedMinutes} min focused`}
          </AppText>
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            {`${formatClock12(brief.startedAt)}, planned ${plannedMinutes} min`}
          </AppText>
        </View>
        <StatusChip label={completed ? 'Completed' : 'Stopped'} kind={completed ? 'Success' : 'Skipped'} />
        <IconButton icon="delete-outline" label="Delete session" color={colors.onSurfaceVariant} onPress={onDelete} />
      </View>
    </AppCard>
  );
}
