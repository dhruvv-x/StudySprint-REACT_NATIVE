// Active Session + Summary ke saare text/format helpers (Kotlin ke private functions), bina React ke.
// Isliye inke tests tsx se chal jaate hain.
import type { EngineState, SessionEvent } from '../engine/engine-models';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Kotlin: SimpleDateFormat("h:mm a") -> "3:05 PM". Phone ke local time mein. */
export function formatClock12(epochMs: number): string {
  const date = new Date(epochMs);
  const hours24 = date.getHours();
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = date.getMinutes();
  return `${hours12}:${minutes < 10 ? `0${minutes}` : minutes} ${hours24 < 12 ? 'AM' : 'PM'}`;
}

/** Kotlin: SimpleDateFormat("d MMM, h:mm a") -> "27 Nov, 3:05 PM". */
export function formatStart(epochMs: number): string {
  const date = new Date(epochMs);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}, ${formatClock12(epochMs)}`;
}

/** Summary ka duration: 125000 ms -> "2 min 5 s". */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  return `${Math.floor(totalSeconds / 60)} min ${totalSeconds % 60} s`;
}

/** Whole minutes (Kotlin: plannedMs / 60_000L, integer division). */
export function wholeMinutes(ms: number): number {
  return Math.floor(ms / 60_000);
}

export function plural(count: number, unit: string): string {
  return count === 1 ? `${count} ${unit}` : `${count} ${unit}s`;
}

/** "About 42 min left in session", aur session chal raha ho to "ends ~3:05 PM". */
export function sessionLeftText(state: EngineState, now: number): string {
  const leftMin = Math.floor((state.remainingSessionMs + 59_999) / 60_000);
  const base = `About ${leftMin} min left in session`;
  if (!state.isRunning) return base;
  return `${base}, ends ~${formatClock12(now + state.remainingSessionMs)}`;
}

/**
 * Screen reader timer card ke liye ek poori line: "12 minutes 30 seconds remaining. ...".
 * Rounding TimerMath.formatClock jaisi hai, taaki jo bola jaaye wahi dikhe.
 */
export function timerDescription(state: EngineState, now: number): string {
  const current = state.current;
  if (current === null) return '';
  const ms = state.remainingMs;
  const overrun = ms < 0;
  const totalSeconds = overrun ? Math.floor(-ms / 1000) : Math.floor((ms + 999) / 1000);
  const spoken = `${plural(Math.floor(totalSeconds / 60), 'minute')} ${plural(totalSeconds % 60, 'second')}`;
  const timeText = overrun ? `${spoken} over the planned time` : `${spoken} remaining`;
  const planned = plural(wholeMinutes(current.plannedMs), 'minute');
  return `${timeText}. ${planned} planned. ${sessionLeftText(state, now)}`;
}

/** Engine event -> snackbar message (null = kuch dikhana nahi). Kotlin ActiveSessionScreen ka `when`. */
export function eventMessage(event: SessionEvent): string | null {
  switch (event.type) {
    case 'SegmentStarted':
      return `Now: ${event.label}`;
    case 'SegmentSkipped':
      return 'Segment skipped';
    case 'ScheduleAdjusted':
      return event.message;
    case 'PlannedTimeReached':
      return 'Planned time reached. Tap Done, or keep going to run over.';
    case 'Error':
      return `Error: ${event.message}`;
    default:
      return null;
  }
}
