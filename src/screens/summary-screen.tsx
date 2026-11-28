// Kotlin ke SummaryScreen.kt ka port.
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Segment } from '../domain/models';
import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { typography } from '../theme/typography';
import { AppCard, AppText, PrimaryButton, SectionHeader, StatusChip } from '../ui/components';
import { formatDuration, formatStart } from '../viewmodels/session-text';
import { segmentChip, summarize } from '../viewmodels/summary-logic';
import { useSummaryViewModel } from '../viewmodels/use-summary-view-model';

export function SummaryScreen({ sessionId, onClose }: { sessionId: number; onClose: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const state = useSummaryViewModel(sessionId);
  const session = state.session;

  if (state.isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const contentStyle = {
    paddingTop: insets.top + Spacing.lg,
    paddingBottom: insets.bottom + Spacing.lg,
    paddingHorizontal: Spacing.screenHorizontal,
    gap: Spacing.xl,
  };

  if (session === null) {
    return (
      <View style={[{ flex: 1, backgroundColor: colors.background }, contentStyle]}>
        <Text style={[typography.headlineMedium, { color: colors.onBackground }]}>Session not found</Text>
        <PrimaryButton text="Close" onPress={onClose} style={{ width: '100%' }} />
      </View>
    );
  }

  const completed = session.status === 'COMPLETED';
  const stats = summarize(state.segments);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={contentStyle}>
      <View style={{ gap: Spacing.xs }}>
        <Text style={[typography.headlineMedium, { color: colors.onBackground }]}>
          {completed ? 'Session complete' : 'Session stopped'}
        </Text>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          {formatStart(session.startedAt)}
        </AppText>
      </View>

      <AppCard>
        <View style={{ gap: Spacing.md }}>
          <StatRow label="Focused time" value={formatDuration(stats.focusedMs)} />
          <StatRow label="Planned (total)" value={formatDuration(stats.plannedMs)} />
          <StatRow label="Actual (total)" value={formatDuration(stats.actualMs)} />
          <StatRow label="Tasks finished" value={`${stats.finishedTasks} of ${stats.taskCount}`} />
          <StatRow label="Tasks skipped" value={`${stats.skippedTasks}`} />
        </View>
      </AppCard>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Segments" />
        {state.segments.map((segment) => (
          <SegmentRow key={segment.id} segment={segment} />
        ))}
      </View>

      <PrimaryButton text="Close" onPress={onClose} style={{ width: '100%' }} />
    </ScrollView>
  );
}

function SegmentRow({ segment }: { segment: Segment }) {
  const chip = segmentChip(segment);
  return (
    <AppCard>
      <View style={{ gap: Spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
          <View style={{ flex: 1 }}>
            <AppText variant="titleMedium" color="onSurface">
              {segment.label}
            </AppText>
            <AppText variant="bodyMedium" color="onSurfaceVariant">
              {segment.type === 'BREAK' ? 'Break' : 'Focus'}
            </AppText>
          </View>
          <StatusChip label={chip.label} kind={chip.kind} />
        </View>
        <StatRow label="Planned" value={formatDuration(segment.plannedMs)} />
        <StatRow label="Actual" value={formatDuration(segment.actualMs)} />
      </View>
    </AppCard>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="bodyMedium" color="onSurfaceVariant">
        {label}
      </AppText>
      <AppText variant="titleMedium" color="onSurface">
        {value}
      </AppText>
    </View>
  );
}
