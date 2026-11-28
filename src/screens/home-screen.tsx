// Kotlin ke HomeScreen.kt ka port.
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SessionBrief } from '../domain/models';
import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import {
  AppCard,
  AppText,
  PrimaryButton,
  RaisedCard,
  SectionHeader,
  SecondaryButton,
  StatusChip,
  TimerProgressBar,
} from '../ui/components';
import { formatHeaderDate, greeting, todayProgress } from '../viewmodels/home-logic';
import { formatStart } from '../viewmodels/session-text';
import { useHomeViewModel } from '../viewmodels/use-home-view-model';

interface HomeScreenProps {
  onPlanSession: () => void;
  onOpenSubjects: () => void;
  onOpenActive: () => void;
  onOpenSummary: (sessionId: number) => void;
  onOpenHistory: () => void;
  onOpenAnalytics: () => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  onPlanSession,
  onOpenSubjects,
  onOpenActive,
  onOpenSummary,
  onOpenHistory,
  onOpenAnalytics,
  onOpenSettings,
}: HomeScreenProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const state = useHomeViewModel();
  const live = state.liveSession;
  const now = new Date();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xxl,
        paddingHorizontal: Spacing.screenHorizontal,
        gap: Spacing.xl,
      }}
    >
      <View style={{ gap: Spacing.xs }}>
        <AppText variant="headlineLarge">{greeting(now.getHours())}</AppText>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          {formatHeaderDate(now)}
        </AppText>
      </View>

      {live !== null ? (
        <AppCard onPress={onOpenActive}>
          <View style={{ gap: Spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="titleMedium" color="onSurface">
                Session in progress
              </AppText>
              <StatusChip label={live.isPaused ? 'Paused' : 'Running'} kind={live.isPaused ? 'Neutral' : 'Success'} />
            </View>
            <AppText variant="bodyMedium" color="onSurfaceVariant">
              {`Segment ${live.segmentNumber} of ${live.segmentCount}: ${live.label}`}
            </AppText>
            <PrimaryButton text="Open session" onPress={onOpenActive} style={{ width: '100%' }} />
          </View>
        </AppCard>
      ) : null}

      <TodayCard focusedMs={state.todayFocusedMs} goalMinutes={state.dailyGoalMinutes} />

      <View style={{ gap: Spacing.md }}>
        <PrimaryButton text="Plan session" onPress={onPlanSession} enabled={live === null} style={{ width: '100%' }} />
        {live !== null ? (
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            You can plan a new session once the current one ends.
          </AppText>
        ) : null}
        <SecondaryButton
          text={`Subjects and tasks (${state.pendingTasks} pending)`}
          onPress={onOpenSubjects}
          style={{ width: '100%' }}
        />
        <SecondaryButton text="Analytics" onPress={onOpenAnalytics} style={{ width: '100%' }} />
        <SecondaryButton text="Settings" onPress={onOpenSettings} style={{ width: '100%' }} />
      </View>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader
          title="Recent sessions"
          actionLabel={state.recent.length > 0 ? 'See all' : undefined}
          onAction={onOpenHistory}
        />
        {state.recent.length === 0 && !state.isLoading ? (
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            No sessions yet. Plan your first one.
          </AppText>
        ) : null}
        {state.recent.map((brief) => (
          <RecentRow key={brief.id} brief={brief} onPress={() => onOpenSummary(brief.id)} />
        ))}
      </View>
    </ScrollView>
  );
}

function TodayCard({ focusedMs, goalMinutes }: { focusedMs: number; goalMinutes: number }) {
  const focusedMinutes = Math.floor(focusedMs / 60_000);
  return (
    <RaisedCard>
      <AppText variant="labelLarge" color="onSurfaceVariant">
        Today
      </AppText>
      <AppText variant="headlineLarge">{`${focusedMinutes} min`}</AppText>
      <AppText variant="bodyMedium" color="onSurfaceVariant">
        {`Goal: ${goalMinutes} min`}
      </AppText>
      <TimerProgressBar progress={todayProgress(focusedMs, goalMinutes)} />
    </RaisedCard>
  );
}

function RecentRow({ brief, onPress }: { brief: SessionBrief; onPress: () => void }) {
  const completed = brief.status === 'COMPLETED';
  return (
    <AppCard onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
        <View style={{ flex: 1, gap: Spacing.xs }}>
          <AppText variant="titleMedium" color="onSurface">
            {`${Math.floor(brief.focusedMs / 60_000)} min focused`}
          </AppText>
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            {formatStart(brief.startedAt)}
          </AppText>
        </View>
        <StatusChip label={completed ? 'Completed' : 'Stopped'} kind={completed ? 'Success' : 'Skipped'} />
      </View>
    </AppCard>
  );
}
