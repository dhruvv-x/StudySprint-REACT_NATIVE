// Kotlin ke ActiveSessionScreen.kt + ActiveSessionViewModel.kt ka port.
// Screen sirf engine ko commands bhejti hai; engine app-level hai, screen band hone se kuch cancel nahi hota.
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { engine } from '../app-container';
import { TimerMath } from '../domain/timer-math';
import { useEngineEvents, useEngineState, useRecoveryFinished } from '../engine/use-engine';
import type { EngineState } from '../engine/engine-models';
import { NeuButton } from '../theme/neumorphic';
import { Spacing } from '../theme/spacing';
import { useAppTheme } from '../theme/theme-provider';
import { TimerTextStyle, typography } from '../theme/typography';
import {
  AppCard,
  AppText,
  RaisedCard,
  SectionHeader,
  StatusChip,
  TextButton,
  TimerProgressBar,
  type ChipKind,
} from '../ui/components';
import { AppDialog, DialogButton, DialogText, Snackbar, useSnackbar } from '../ui/controls';
import { eventMessage, sessionLeftText, timerDescription, wholeMinutes } from '../viewmodels/session-text';

/** Do taps ke beech itna gap na ho to doosra ignore (galti se do segment skip na ho). */
const ACTION_COOLDOWN_MS = 800;
const MAX_UPCOMING = 5;
const KEEP_AWAKE_TAG = 'active-session';

interface ActiveSessionScreenProps {
  /** Engine idle ho gaya (Summary ne dismiss kiya): ye screen band karo. */
  onClosed: () => void;
  /** Session khatam ya stop: Summary par jao (ye screen pop hogi). */
  onFinished: (sessionId: number) => void;
}

export function ActiveSessionScreen({ onClosed, onFinished }: ActiveSessionScreenProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const state = useEngineState();
  const recoveryFinished = useRecoveryFinished();
  const snackbar = useSnackbar();
  const [showStopDialog, setShowStopDialog] = useState(false);
  const lastActionAt = useRef(0);

  const live = state.isRunning || state.isPaused;
  const finished = state.status === 'COMPLETED' || state.status === 'ABORTED';

  // Callbacks ka latest version (Kotlin: rememberUpdatedState).
  const onClosedRef = useRef(onClosed);
  const onFinishedRef = useRef(onFinished);
  onClosedRef.current = onClosed;
  onFinishedRef.current = onFinished;

  // Doosra tap bahut jaldi aaye to ignore.
  const runGuarded = useCallback((action: () => Promise<void>) => {
    const now = Date.now();
    if (now - lastActionAt.current >= ACTION_COOLDOWN_MS) {
      lastActionAt.current = now;
      void action();
    }
  }, []);

  // Session khatam ya stop: Summary par jao (data DB se aata hai).
  useEffect(() => {
    const id = state.sessionId;
    if (finished && id !== null) onFinishedRef.current(id);
  }, [finished, state.sessionId]);

  // Engine idle ho gaya: screen band. Recovery chal rahi ho to idle ka matlab sirf "load ho raha hai".
  useEffect(() => {
    if (state.isIdle && recoveryFinished) onClosedRef.current();
  }, [state.isIdle, recoveryFinished]);

  // Session ke dauran screen on rakho.
  useEffect(() => {
    if (!live) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [live]);

  // Live session mein back (Android button) band: sirf snackbar.
  useEffect(() => {
    if (!live) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      snackbar.show('A session is in progress. Tap Stop to end it.');
      return true;
    });
    return () => subscription.remove();
  }, [live, snackbar.show]);

  // Ek-baar ke engine events -> snackbar.
  useEngineEvents((event) => {
    const message = eventMessage(event);
    if (message !== null) snackbar.show(message);
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* iOS ka swipe-back bhi live session mein band (Android ke BackHandler jaisa). */}
      <Stack.Screen options={{ gestureEnabled: !live }} />

      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.lg,
          paddingBottom: insets.bottom + Spacing.lg,
          paddingHorizontal: Spacing.screenHorizontal,
          gap: Spacing.xl,
        }}
      >
        {state.isIdle || finished ? null : (
          <LiveContent
            state={state}
            onPauseResume={() => runGuarded(() => (state.isPaused ? engine.resume() : engine.pause()))}
            onDone={() => runGuarded(() => engine.completeCurrent())}
            onSkip={() => runGuarded(() => engine.skipCurrent())}
            onStop={() => setShowStopDialog(true)}
          />
        )}
      </ScrollView>

      <Snackbar
        message={snackbar.message}
        nonce={snackbar.nonce}
        onDismiss={snackbar.dismiss}
        bottomOffset={insets.bottom}
      />

      {showStopDialog ? (
        <AppDialog
          title="Stop this session?"
          onDismiss={() => setShowStopDialog(false)}
          dismissButton={<DialogButton text="Keep going" onPress={() => setShowStopDialog(false)} />}
          confirmButton={
            <DialogButton
              text="Stop"
              color={colors.error}
              onPress={() => {
                setShowStopDialog(false);
                void engine.stop();
              }}
            />
          }
        >
          <DialogText>The time so far will be saved. The current segment will count as skipped.</DialogText>
        </AppDialog>
      ) : null}
    </View>
  );
}

function LiveContent({
  state,
  onPauseResume,
  onDone,
  onSkip,
  onStop,
}: {
  state: EngineState;
  onPauseResume: () => void;
  onDone: () => void;
  onSkip: () => void;
  onStop: () => void;
}) {
  const { colors } = useAppTheme();
  const current = state.current;
  if (current === null) return null;

  const isBreak = current.type === 'BREAK';
  const timerColor = state.isOverrun ? colors.overrun : colors.onBackground;
  let chipLabel: string;
  let chipKind: ChipKind;
  if (state.isPaused) {
    chipLabel = 'Paused';
    chipKind = 'Neutral';
  } else if (state.isOverrun) {
    chipLabel = 'Overrun';
    chipKind = 'Overrun';
  } else {
    chipLabel = 'Running';
    chipKind = 'Success';
  }

  // Har render par (engine ke 250 ms tick par) "abhi ka time": "ends ~" text isi se banta hai.
  const now = Date.now();
  const upcoming = state.upcoming;

  return (
    <View style={{ gap: Spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="labelLarge" color="onSurfaceVariant">
          {`Segment ${state.currentIndex + 1} of ${state.segments.length}`}
        </AppText>
        <StatusChip label={chipLabel} kind={chipKind} />
      </View>

      {state.recovered ? (
        <AppCard>
          <View style={{ gap: Spacing.xs }}>
            <AppText variant="titleMedium" color="onSurface">
              Session restored
            </AppText>
            <AppText variant="bodyMedium" color="onSurfaceVariant">
              The app was closed, so this session is paused. Resume it, or tap Stop to end it.
            </AppText>
          </View>
        </AppCard>
      ) : null}

      <View style={{ gap: Spacing.xs }}>
        <Text accessibilityRole="header" style={[typography.headlineMedium, { color: colors.onBackground }]}>
          {current.label}
        </Text>
        <AppText variant="bodyMedium" color="onSurfaceVariant">
          {isBreak ? 'Break' : 'Focus'}
        </AppText>
      </View>

      {/* Poore timer card ke liye ek hi bola gaya description (screen reader). */}
      <View accessible accessibilityLabel={timerDescription(state, now)}>
        <RaisedCard>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[TimerTextStyle, { color: timerColor, textAlign: 'center', width: '100%' }]}
          >
            {TimerMath.formatClock(state.remainingMs)}
          </Text>
          <AppText variant="bodyMedium" color="onSurfaceVariant" style={{ textAlign: 'center', width: '100%' }}>
            {`of ${wholeMinutes(current.plannedMs)} min planned`}
          </AppText>
          <TimerProgressBar progress={state.progress} overrun={state.isOverrun} />
          <AppText variant="bodyMedium" color="onSurfaceVariant" style={{ textAlign: 'center', width: '100%' }}>
            {sessionLeftText(state, now)}
          </AppText>
        </RaisedCard>
      </View>

      <View style={{ flexDirection: 'row', gap: Spacing.lg, paddingVertical: Spacing.sm }}>
        <NeuButton text={state.isPaused ? 'Resume' : 'Pause'} onPress={onPauseResume} primary style={{ flex: 1 }} />
        <NeuButton text={isBreak ? 'End break' : 'Done'} onPress={onDone} style={{ flex: 1 }} />
        <NeuButton text="Skip" onPress={onSkip} style={{ flex: 1 }} />
      </View>

      <View style={{ alignItems: 'center' }}>
        <TextButton text="Stop session" onPress={onStop} color={colors.error} />
      </View>

      {upcoming.length > 0 ? (
        <View style={{ gap: Spacing.md }}>
          <SectionHeader title="Up next" />
          {upcoming.slice(0, MAX_UPCOMING).map((segment, index) => (
            <AppCard key={`${segment.id}-${index}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                <AppText variant="titleMedium" color="onSurface" style={{ flex: 1 }}>
                  {segment.label}
                </AppText>
                <StatusChip label={`${wholeMinutes(segment.plannedMs)} min`} kind="Neutral" />
              </View>
            </AppCard>
          ))}
          {upcoming.length > MAX_UPCOMING ? (
            <AppText variant="bodyMedium" color="onSurfaceVariant">
              {`+${upcoming.length - MAX_UPCOMING} more`}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
