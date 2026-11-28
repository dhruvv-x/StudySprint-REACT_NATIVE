// Home + Settings ka pure logic (Kotlin HomeViewModel/HomeScreen/SettingsViewModel ke chhote functions).
import type { EngineState } from '../engine/engine-models';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Chalta ya paused session ki jhalak (Resume card ke liye). */
export interface LiveSessionInfo {
  label: string;
  isPaused: boolean;
  segmentNumber: number;
  segmentCount: number;
}

export function liveInfoFrom(state: EngineState): LiveSessionInfo | null {
  const current = state.current;
  if ((state.isRunning || state.isPaused) && current !== null) {
    return {
      label: current.label,
      isPaused: state.isPaused,
      segmentNumber: state.currentIndex + 1,
      segmentCount: state.segments.length,
    };
  }
  return null;
}

/** distinctUntilChanged: engine har 250 ms state badalta hai, par ye tabhi naya object deta hai jab kuch sach mein badle. */
export function sameLiveInfo(a: LiveSessionInfo | null, b: LiveSessionInfo | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.label === b.label &&
    a.isPaused === b.isPaused &&
    a.segmentNumber === b.segmentNumber &&
    a.segmentCount === b.segmentCount
  );
}

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Kotlin: SimpleDateFormat("EEEE, d MMM") -> "Friday, 27 Nov". */
export function formatHeaderDate(date: Date): string {
  return `${DAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** Aaj subah 12 baje (phone ke local time mein), epoch ms. */
export function startOfToday(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Today card ka progress (0 se zyada; bar khud 0..1 par rok deta hai). */
export function todayProgress(focusedMs: number, goalMinutes: number): number {
  return goalMinutes > 0 ? focusedMs / (goalMinutes * 60_000) : 0;
}

// ---- Settings limits (Kotlin SettingsViewModel companion) ----
export const MIN_BREAK = 1;
export const MAX_BREAK = 60;
export const MIN_GOAL = 15;
export const MAX_GOAL = 600;

export const clampInt = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
