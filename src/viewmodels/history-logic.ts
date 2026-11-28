// Kotlin ke HistoryViewModel.groupByDay ka port (pure, React ke bina: tests tsx se chalte hain).
import type { SessionBrief } from '../domain/models';

/** Ek din ke sessions (Today, Yesterday ya tareekh ke naam se). */
export interface HistoryGroup {
  label: string;
  sessions: SessionBrief[];
}

export const HISTORY_LIMIT = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Us din subah 12 baje (phone ke local time mein), epoch ms. */
export function dayStartOf(epochMs: number): number {
  const d = new Date(epochMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Kotlin: SimpleDateFormat("EEE, d MMM") -> "Mon, 3 Nov". */
export function formatGroupDate(dayMs: number): string {
  const d = new Date(dayMs);
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

/**
 * Din ke hisaab se grouping. List pehle se naye-pehle aati hai, isliye groups bhi naye-pehle
 * (Map insertion order = Kotlin groupBy ka order).
 */
export function groupByDay(list: SessionBrief[], now: number): HistoryGroup[] {
  const today = dayStartOf(now);
  const yesterday = today - DAY_MS;

  const byDay = new Map<number, SessionBrief[]>();
  for (const brief of list) {
    const day = dayStartOf(brief.startedAt);
    const bucket = byDay.get(day);
    if (bucket) bucket.push(brief);
    else byDay.set(day, [brief]);
  }

  const groups: HistoryGroup[] = [];
  for (const [day, sessions] of byDay) {
    const label = day === today ? 'Today' : day === yesterday ? 'Yesterday' : formatGroupDate(day);
    groups.push({ label, sessions });
  }
  return groups;
}
