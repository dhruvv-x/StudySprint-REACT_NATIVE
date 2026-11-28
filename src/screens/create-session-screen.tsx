// Kotlin ke CreateSessionScreen.kt ka port.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import {
  AppCard,
  AppText,
  EmptyState,
  PrimaryButton,
  SectionHeader,
  StatusChip,
} from '../ui/components';
import { AppSwitch, Checkbox, IconButton, MinutesStepper, Snackbar, useSnackbar } from '../ui/controls';
import { formatClockTime, formatMinutes, paletteColor, priorityLabel } from '../ui/format';
import {
  MAX_BREAK_MINUTES,
  MAX_TASK_MINUTES,
  MIN_BREAK_MINUTES,
  MIN_TASK_MINUTES,
  suggestionText,
  type PlanItem,
} from '../viewmodels/create-session-logic';
import { useCreateSessionViewModel } from '../viewmodels/use-create-session-view-model';

interface CreateSessionScreenProps {
  onBack: () => void;
  /** Engine ne session shuru kar diya: Active Session par jao (create screen pop hogi). */
  onSessionStarted: () => void;
}

export function CreateSessionScreen({ onBack, onSessionStarted }: CreateSessionScreenProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const vm = useCreateSessionViewModel();
  const { state } = vm;
  const snackbar = useSnackbar();
  const [barHeight, setBarHeight] = useState(0);

  // Screen hat gayi ho to navigate mat karo (Kotlin mein events tab sunne wala hi nahi hota).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const onStart = async () => {
    const result = await vm.startSession();
    if (result === null || !mounted.current) return;
    if (result.ok) onSessionStarted();
    else snackbar.show(`Couldn't start the session: ${result.message}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.sm,
          paddingBottom: Spacing.xl,
          paddingHorizontal: Spacing.screenHorizontal,
          gap: Spacing.md,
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
          <AppText variant="headlineLarge">New session</AppText>
          <AppText variant="bodyMedium" color="onSurfaceVariant">
            Pick tasks and set a time for each.
          </AppText>
        </View>

        <AppCard>
          <View style={{ gap: Spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="titleMedium" color="onSurface">
                  Breaks between tasks
                </AppText>
                <AppText variant="bodyMedium" color="onSurfaceVariant">
                  Added automatically between tasks
                </AppText>
              </View>
              <AppSwitch checked={state.includeBreaks} onChange={vm.setIncludeBreaks} label="Breaks between tasks" />
            </View>
            {state.includeBreaks ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AppText variant="labelLarge" color="onSurfaceVariant">
                  Break length
                </AppText>
                <MinutesStepper
                  value={state.breakMinutes}
                  onValueChange={vm.setBreakMinutes}
                  min={MIN_BREAK_MINUTES}
                  max={MAX_BREAK_MINUTES}
                  step={1}
                />
              </View>
            ) : null}
          </View>
        </AppCard>

        {!state.isLoading && state.items.length === 0 ? (
          <EmptyState
            icon="checkbox-marked-circle-outline"
            title="No pending tasks"
            message="Add a task to a subject first, then plan a session."
            actionLabel="Back to subjects"
            onAction={onBack}
          />
        ) : null}

        {state.items.length > 0 ? (
          <>
            <SectionHeader title={`Pending tasks (${state.items.length})`} />
            {state.items.map((item) => (
              <PlanTaskCard
                key={item.task.id}
                item={item}
                dotColor={paletteColor(colors.subjectColors, item.colorIndex)}
                onToggle={() => vm.toggleTask(item.task)}
                onMinutesChange={(minutes) => vm.setTaskMinutes(item.task.id, minutes)}
              />
            ))}
          </>
        ) : null}
      </ScrollView>

      <Snackbar message={snackbar.message} nonce={snackbar.nonce} onDismiss={snackbar.dismiss} bottomOffset={barHeight} />

      <SummaryBar
        selectedCount={state.selectedCount}
        totalMinutes={state.totalMinutes}
        focusMinutes={state.focusMinutes}
        breakMinutes={state.breakTotalMinutes}
        projectedEndMillis={state.projectedEndMillis}
        isSaving={state.isSaving}
        onStart={() => void onStart()}
        onHeight={setBarHeight}
      />
    </View>
  );
}

function PlanTaskCard({
  item,
  dotColor,
  onToggle,
  onMinutesChange,
}: {
  item: PlanItem;
  dotColor: string;
  onToggle: () => void;
  onMinutesChange: (minutes: number) => void;
}) {
  return (
    <AppCard onPress={onToggle}>
      <View style={{ gap: Spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <Checkbox checked={item.isSelected} onChange={() => onToggle()} label={`Select ${item.task.title}`} />
          <View style={{ flex: 1, gap: 6 }}>
            <AppText variant="titleMedium" color="onSurface">
              {item.task.title}
            </AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
              <AppText variant="bodyMedium" color="onSurfaceVariant" style={{ flexShrink: 1 }}>
                {item.subjectName}
              </AppText>
              <StatusChip label={priorityLabel(item.task.priority)} kind="Neutral" style={{ alignSelf: 'center' }} />
            </View>
            {/* History se suggestion: saaf niyam, pichhli baar ka average. */}
            {item.suggestedMinutes !== null && item.suggestedRuns !== null ? (
              <AppText variant="bodyMedium" color="onSurfaceVariant">
                {suggestionText(item.suggestedMinutes, item.suggestedRuns)}
              </AppText>
            ) : null}
          </View>
        </View>

        {item.isSelected ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AppText variant="labelLarge" color="onSurfaceVariant">
              Time for this session
            </AppText>
            <MinutesStepper
              value={item.minutes}
              onValueChange={onMinutesChange}
              min={MIN_TASK_MINUTES}
              max={MAX_TASK_MINUTES}
              step={5}
            />
          </View>
        ) : null}
      </View>
    </AppCard>
  );
}

function SummaryBar({
  selectedCount,
  totalMinutes,
  focusMinutes,
  breakMinutes,
  projectedEndMillis,
  isSaving,
  onStart,
  onHeight,
}: {
  selectedCount: number;
  totalMinutes: number;
  focusMinutes: number;
  breakMinutes: number;
  projectedEndMillis: number;
  isSaving: boolean;
  onStart: () => void;
  onHeight: (height: number) => void;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={{ backgroundColor: colors.surface, paddingBottom: insets.bottom }}
    >
      <View style={{ height: 1, backgroundColor: colors.outlineVariant }} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing.lg,
          paddingHorizontal: Spacing.screenHorizontal,
          paddingVertical: Spacing.md,
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          {selectedCount === 0 ? (
            <>
              <AppText variant="titleMedium" color="onSurface">
                No tasks selected
              </AppText>
              <AppText variant="bodyMedium" color="onSurfaceVariant">
                Tick tasks above
              </AppText>
            </>
          ) : (
            <>
              <AppText variant="titleMedium" color="onSurface">
                {`${selectedCount} tasks \u00B7 ${formatMinutes(totalMinutes)}`}
              </AppText>
              <AppText variant="bodyMedium" color="onSurfaceVariant">
                {`Focus ${formatMinutes(focusMinutes)} \u00B7 Breaks ${formatMinutes(breakMinutes)} \u00B7 ends ~${formatClockTime(projectedEndMillis)}`}
              </AppText>
            </>
          )}
        </View>
        <PrimaryButton
          text={isSaving ? 'Starting...' : 'Start session'}
          onPress={onStart}
          enabled={selectedCount > 0 && !isSaving}
        />
      </View>
    </View>
  );
}
