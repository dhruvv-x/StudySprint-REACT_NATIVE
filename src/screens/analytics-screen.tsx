// Kotlin ke AnalyticsScreen.kt ka port.
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { typography } from '../theme/typography';
import { AppCard, AppText, EmptyState, SectionHeader, TimerProgressBar } from '../ui/components';
import { FilterChip, IconButton } from '../ui/controls';
import {
  formatAnalyticsDuration as formatDuration,
  type AnalyticsUiState,
  type DayBar,
  type SubjectShare,
} from '../viewmodels/analytics-logic';
import { useAnalyticsViewModel } from '../viewmodels/use-analytics-view-model';

const BAR_AREA_HEIGHT = 120;

export function AnalyticsScreen({ onBack }: { onBack: () => void }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { state, setRange, retry } = useAnalyticsViewModel();

  let body;
  if (state.isLoading) {
    body = (
      <View style={{ width: '100%', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  } else if (state.isError) {
    body = (
      <EmptyState
        icon="alert-circle-outline"
        title="Couldn't load data"
        message="Something went wrong while calculating your analytics."
        actionLabel="Retry"
        onAction={retry}
      />
    );
  } else if (!state.hasData) {
    body = (
      <EmptyState
        icon="chart-bar"
        title="No data in this range"
        message="Stats will appear here once you finish a session."
      />
    );
  } else {
    body = <AnalyticsContent state={state} />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.sm,
        paddingBottom: insets.bottom + Spacing.xxl,
        paddingHorizontal: Spacing.screenHorizontal,
        gap: Spacing.xl,
      }}
    >
      <View style={{ gap: Spacing.xs }}>
        <IconButton
          icon="arrow-left"
          label="Back"
          color={colors.onBackground}
          onPress={onBack}
          style={{ marginLeft: -12 }}
        />
        <AppText variant="headlineLarge">Analytics</AppText>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          Your study sessions at a glance.
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
        <FilterChip label="7 days" selected={state.rangeDays === 7} onPress={() => setRange(7)} />
        <FilterChip label="30 days" selected={state.rangeDays === 30} onPress={() => setRange(30)} />
      </View>

      {body}
    </ScrollView>
  );
}

function AnalyticsContent({ state }: { state: AnalyticsUiState }) {
  const pace = state.pace;
  return (
    <>
      <AppCard>
        <View style={{ gap: Spacing.md }}>
          <StatRow label="Total focused" value={formatDuration(state.totalFocusedMs)} />
          <StatRow label="Daily average" value={formatDuration(state.dailyAverageMs)} />
          <StatRow label="Sessions" value={`${state.sessionCount}`} />
        </View>
      </AppCard>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Daily focus" />
        <AppCard>
          <DailyBars bars={state.bars} />
        </AppCard>
      </View>

      {state.subjects.length > 0 ? (
        <View style={{ gap: Spacing.md }}>
          <SectionHeader title="By subject" />
          <AppCard>
            <View style={{ gap: Spacing.lg }}>
              {state.subjects.map((share, index) => (
                <SubjectRow key={`${share.name}-${index}`} share={share} />
              ))}
            </View>
          </AppCard>
        </View>
      ) : null}

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Planned vs actual" />
        <AppCard>
          <View style={{ gap: Spacing.md }}>
            <StatRow label="Planned" value={formatDuration(pace.plannedMs)} />
            <StatRow label="Actual" value={formatDuration(pace.actualMs)} />
            {pace.plannedMs > 0 ? (
              <TimerProgressBar progress={pace.actualMs / pace.plannedMs} overrun={pace.actualMs > pace.plannedMs} />
            ) : null}
            <AppText variant="bodyMedium" color="onSurfaceVariant">
              Completed tasks only.
            </AppText>
          </View>
        </AppCard>
      </View>

      <View style={{ gap: Spacing.md }}>
        <SectionHeader title="Tasks" />
        <AppCard>
          <View style={{ gap: Spacing.md }}>
            <StatRow label="Completed" value={`${pace.completedTasks}`} />
            <StatRow label="Skipped" value={`${pace.skippedTasks}`} />
          </View>
        </AppCard>
      </View>
    </>
  );
}

function DailyBars({ bars }: { bars: DayBar[] }) {
  const { colors } = useAppTheme();
  const maxMs = bars.reduce((max, bar) => Math.max(max, bar.focusedMs), 0);
  const many = bars.length > 7;
  const gap = many ? 2 : Spacing.sm;

  return (
    <View style={{ gap: Spacing.sm }}>
      <AppText variant="bodyMedium" color="onSurfaceVariant">
        {maxMs > 0 ? `Peak: ${formatDuration(maxMs)}` : 'No focus time'}
      </AppText>

      <View style={{ flexDirection: 'row', height: BAR_AREA_HEIGHT, alignItems: 'flex-end', gap }}>
        {bars.map((bar) => {
          const fraction = maxMs > 0 ? bar.focusedMs / maxMs : 0;
          return (
            <View key={bar.dayStart} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              {bar.focusedMs > 0 ? (
                <View
                  style={{
                    width: '100%',
                    height: `${Math.max(fraction, 0.04) * 100}%`,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                    backgroundColor: colors.primary,
                  }}
                />
              ) : (
                <View style={{ width: '100%', height: 2, backgroundColor: colors.outlineVariant }} />
              )}
            </View>
          );
        })}
      </View>

      {/* Labels: 30 din mein har cell bahut patla hota hai, isliye text ko cell ke beech mein
          (overflow ke saath) rakha hai, taaki "25" jaise do ank kat na jayein. */}
      <View style={{ flexDirection: 'row', gap }}>
        {bars.map((bar) => (
          <View key={bar.dayStart} style={{ flex: 1, height: 16, alignItems: 'center' }}>
            {bar.label !== '' ? (
              <Text
                numberOfLines={1}
                style={[typography.labelMedium, { color: colors.onSurfaceVariant, width: 28, textAlign: 'center' }]}
              >
                {bar.label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function SubjectRow({ share }: { share: SubjectShare }) {
  const { colors } = useAppTheme();
  const palette = colors.subjectColors;
  const color = share.colorIndex >= 0 && share.colorIndex < palette.length ? palette[share.colorIndex] : colors.onSurfaceVariant;
  const fillFraction = Math.min(1, Math.max(0.02, share.fraction));

  return (
    <View style={{ gap: Spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
        <View style={{ flex: 1 }}>
          <AppText variant="titleMedium" color="onSurface">
            {share.name}
          </AppText>
        </View>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          {formatDuration(share.focusedMs)}
        </AppText>
      </View>
      <View style={{ width: '100%', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.surfaceVariant }}>
        <View style={{ width: `${fillFraction * 100}%`, height: '100%', borderRadius: 3, backgroundColor: color }} />
      </View>
    </View>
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
