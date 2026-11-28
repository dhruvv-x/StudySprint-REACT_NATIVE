// Kotlin ke AnalyticsCalculator.kt + AnalyticsViewModel.compute ka port.
// Pure functions (React / database ke bina), isliye inke tests tsx se chalte hain.
import type { AnalyticsRow, Subject } from '../domain/models';
import { dayStartOf } from './history-logic';

export const DEFAULT_DAYS = 7;

export interface DayBar {
  dayStart: number;
  label: string;
  focusedMs: number;
}

export interface SubjectShare {
  name: string;
  /** -1 = subject delete ho chuka hai (screen grey dikhata hai). */
  colorIndex: number;
  focusedMs: number;
  fraction: number;
}

export interface PaceTotals {
  plannedMs: number;
  actualMs: number;
  completedTasks: number;
  skippedTasks: number;
}

export interface AnalyticsUiState {
  isLoading: boolean;
  isError: boolean;
  rangeDays: number;
  hasData: boolean;
  totalFocusedMs: number;
  dailyAverageMs: number;
  sessionCount: number;
  bars: DayBar[];
  subjects: SubjectShare[];
  pace: PaceTotals;
}

export const INITIAL_ANALYTICS_STATE: AnalyticsUiState = {
  isLoading: true,
  isError: false,
  rangeDays: DEFAULT_DAYS,
  hasData: false,
  totalFocusedMs: 0,
  dailyAverageMs: 0,
  sessionCount: 0,
  bars: [],
  subjects: [],
  pace: { plannedMs: 0, actualMs: 0, completedTasks: 0, skippedTasks: 0 },
};

export const analyticsErrorState = (rangeDays: number): AnalyticsUiState => ({
  ...INITIAL_ANALYTICS_STATE,
  isLoading: false,
  isError: true,
  rangeDays,
});

/** Aaj ko milakar pichhle `days` din ki shuruaat. */
export function windowStart(days: number, now: number): number {
  const d = new Date(dayStartOf(now));
  d.setDate(d.getDate() - (days - 1));
  return d.getTime();
}

const WEEKDAY_NARROW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Har din ka focused time (jis din session shuru hua us din ginte hain). */
export function dailyBars(rows: AnalyticsRow[], days: number, now: number): DayBar[] {
  const totals = new Map<number, number>();
  for (const row of rows) {
    const day = dayStartOf(row.startedAt);
    totals.set(day, (totals.get(day) ?? 0) + row.actualMs);
  }

  const cal = new Date(windowStart(days, now));
  const bars: DayBar[] = [];
  for (let index = 0; index < days; index++) {
    const day = cal.getTime();
    let label: string;
    if (days <= 7) label = WEEKDAY_NARROW[cal.getDay()];
    else if (index % 5 === 0) label = String(cal.getDate());
    else label = '';
    cal.setDate(cal.getDate() + 1);
    bars.push({ dayStart: day, label, focusedMs: totals.get(day) ?? 0 });
  }
  return bars;
}

/** Subject-wise focused time, zyada se kam. Fraction sabse bade subject ke hisaab se hai. */
export function subjectShares(rows: AnalyticsRow[], subjects: Subject[]): SubjectShare[] {
  const byId = new Map<number, Subject>();
  for (const s of subjects) byId.set(s.id, s);

  const totals = new Map<number, number>();
  for (const row of rows) {
    if (row.subjectId === null || row.actualMs <= 0) continue;
    totals.set(row.subjectId, (totals.get(row.subjectId) ?? 0) + row.actualMs);
  }
  if (totals.size === 0) return [];

  let max = 0;
  for (const ms of totals.values()) max = Math.max(max, ms);

  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([subjectId, focusedMs]) => {
      const subject = byId.get(subjectId);
      return {
        name: subject?.name ?? 'Deleted subject',
        colorIndex: subject?.colorIndex ?? -1,
        focusedMs,
        fraction: focusedMs / max,
      };
    });
}

/** Planned vs actual sirf COMPLETED tasks par (skipped adhoore hote hain, unka muqabla seedha nahi). */
export function pace(rows: AnalyticsRow[]): PaceTotals {
  const completed = rows.filter((r) => r.status === 'COMPLETED');
  return {
    plannedMs: completed.reduce((sum, r) => sum + r.plannedMs, 0),
    actualMs: completed.reduce((sum, r) => sum + r.actualMs, 0),
    completedTasks: completed.length,
    skippedTasks: rows.filter((r) => r.status === 'SKIPPED').length,
  };
}

/** Teeno hisaab ek jagah (Kotlin: AnalyticsViewModel.compute). */
export function computeAnalytics(rows: AnalyticsRow[], subjects: Subject[], days: number, now: number): AnalyticsUiState {
  const total = rows.reduce((sum, r) => sum + r.actualMs, 0);
  return {
    isLoading: false,
    isError: false,
    rangeDays: days,
    hasData: rows.length > 0,
    totalFocusedMs: total,
    dailyAverageMs: Math.floor(total / days),
    sessionCount: new Set(rows.map((r) => r.sessionId)).size,
    bars: dailyBars(rows, days, now),
    subjects: subjectShares(rows, subjects),
    pace: pace(rows),
  };
}

/** Analytics ka apna format: 135 min -> "2 h 15 min", 45 min -> "45 min". */
export function formatAnalyticsDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}
