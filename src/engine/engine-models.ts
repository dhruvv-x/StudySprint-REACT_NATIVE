// Kotlin ke EngineModels.kt ka port: EngineState (UI sirf isko dekhti hai) aur SessionEvent (ek-baar ke signals).
import type { Segment, SessionStatus } from '../domain/models';
import { TimerMath } from '../domain/timer-math';

/**
 * Engine ka live state. Kotlin mein derived values getters thi; yahan state banate waqt
 * ek baar nikal li jaati hain, taaki React ko har baar wahi object mile (useSyncExternalStore ke liye zaroori).
 *
 * sessionId === null  ->  koi session chal nahi raha.
 * Session khatam hone par bhi (COMPLETED / ABORTED) state tab tak rehti hai jab tak
 * dismissFinished() na bulaya jaaye, taaki UI Summary par ja sake.
 */
export interface EngineState {
  sessionId: number | null;
  status: SessionStatus | null;
  segments: Segment[];
  currentIndex: number;
  /** Current segment ka ab tak ka active time. Ticker isko refresh karta hai. */
  segmentElapsedMs: number;
  /** true = app restart ke baad session wapas mila hai (PAUSED), user ko Resume/End poochna hai. */
  recovered: boolean;

  // ---- derived ----
  isIdle: boolean;
  isRunning: boolean;
  isPaused: boolean;
  current: Segment | null;
  /** Negative = planned time se aage nikal gaye. */
  remainingMs: number;
  /** Planned time se aage nikal gaye (exactly 0 par abhi overrun nahi). */
  isOverrun: boolean;
  progress: number;
  completedCount: number;
  skippedCount: number;
  /**
   * Poore session mein abhi kitna time bacha: current ka bacha hua (overrun mein 0)
   * plus agle saare segments ka planned time.
   */
  remainingSessionMs: number;
  /** Current ke baad ke segments. */
  upcoming: Segment[];
}

export interface EngineStateInput {
  sessionId: number | null;
  status: SessionStatus | null;
  segments: Segment[];
  currentIndex: number;
  segmentElapsedMs: number;
  recovered: boolean;
}

const EMPTY_SEGMENTS: Segment[] = [];

export function createEngineState(input: EngineStateInput): EngineState {
  const { sessionId, status, segments, currentIndex, segmentElapsedMs, recovered } = input;
  const current = segments[currentIndex] ?? null;
  const plannedMs = current?.plannedMs ?? 0;
  const remainingMs = TimerMath.remainingMs(plannedMs, segmentElapsedMs);
  const upcoming = currentIndex + 1 < segments.length ? segments.slice(currentIndex + 1) : EMPTY_SEGMENTS;

  return {
    sessionId,
    status,
    segments,
    currentIndex,
    segmentElapsedMs,
    recovered,
    isIdle: sessionId === null,
    isRunning: status === 'ACTIVE',
    isPaused: status === 'PAUSED',
    current,
    remainingMs,
    isOverrun: current !== null && remainingMs < 0,
    progress: TimerMath.progress(plannedMs, segmentElapsedMs),
    completedCount: segments.filter((s) => s.status === 'COMPLETED').length,
    skippedCount: segments.filter((s) => s.status === 'SKIPPED').length,
    remainingSessionMs:
      current === null
        ? 0
        : Math.max(remainingMs, 0) + upcoming.reduce((sum, s) => sum + s.plannedMs, 0),
    upcoming,
  };
}

export const IDLE_ENGINE_STATE: EngineState = createEngineState({
  sessionId: null,
  status: null,
  segments: EMPTY_SEGMENTS,
  currentIndex: 0,
  segmentElapsedMs: 0,
  recovered: false,
});

/** Ek-baar ke signals: snackbar, haptic, navigation jaise kaam. State mein nahi rakhte. */
export type SessionEvent =
  | { type: 'SegmentStarted'; index: number; label: string }
  | { type: 'SegmentFinished'; index: number; auto: boolean }
  | { type: 'SegmentSkipped'; index: number }
  /** Auto-advance OFF hai aur planned time pura ho gaya: ab overrun shuru. */
  | { type: 'PlannedTimeReached'; index: number }
  /** Adaptive rule ne schedule badla (break chhota, break hata, ya jaldi khatam). */
  | { type: 'ScheduleAdjusted'; message: string }
  | { type: 'Paused' }
  | { type: 'Resumed' }
  | { type: 'SessionFinished'; sessionId: number }
  | { type: 'SessionAborted'; sessionId: number }
  | { type: 'Error'; message: string };
