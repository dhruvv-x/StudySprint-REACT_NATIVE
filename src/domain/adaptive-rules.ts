import type { Segment, SegmentStatus } from './models';

/** What changes for the upcoming segment after a segment finishes. */
export interface ScheduleAdjustment {
  /** true = drop the next BREAK (it will be marked SKIPPED). */
  dropNextBreak: boolean;
  /** null = keep the break's planned time. Otherwise the new planned time in ms. */
  newBreakPlannedMs: number | null;
  /** Short message shown to the user. null = nothing changed. */
  message: string | null;
}

const noChange = (): ScheduleAdjustment => ({ dropNextBreak: false, newBreakPlannedMs: null, message: null });

export const OVERRUN_TOLERANCE_MS = 5_000;
export const MIN_BREAK_MS = 60_000;
export const QUICK_SKIP_MS = 60_000;
export const EARLY_NOTICE_MS = 60_000;

export function formatMs(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1_000);
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

/**
 * Transparent rule-based scheduling. This is not AI; it is three simple rules:
 *
 *  1. A task ran past its planned time (overrun): the next break is shortened by half
 *     of the overrun, but a break never goes below half its planned time or 1 minute.
 *  2. A task was skipped after less than 1 minute: the break that follows is pointless,
 *     so it is removed.
 *  3. A task finished early (by 1 minute or more): just tell the user the session will
 *     end sooner.
 *
 * Pure function (no timers, no React), so it is easy to unit test.
 */
export const AdaptiveRules = {
  /**
   * finished = the segment that just ended (actualMs and plannedMs are both filled in).
   * outcome = COMPLETED or SKIPPED. next = the segment after it, if any.
   */
  adjustAfter(finished: Segment, outcome: SegmentStatus, next: Segment | null): ScheduleAdjustment {
    if (finished.type !== 'TASK') return noChange();

    const actual = finished.actualMs;
    const planned = finished.plannedMs;
    const nextIsBreak = next !== null && next.type === 'BREAK';

    // Rule 2: quick skip.
    if (outcome === 'SKIPPED') {
      if (nextIsBreak && actual < QUICK_SKIP_MS) {
        return {
          dropNextBreak: true,
          newBreakPlannedMs: null,
          message: 'Task skipped early, so the next break was removed',
        };
      }
      return noChange();
    }
    if (outcome !== 'COMPLETED') return noChange();

    // Rule 1: overrun.
    const overrun = actual - planned;
    if (overrun > OVERRUN_TOLERANCE_MS && nextIsBreak && next !== null) {
      const breakPlanned = next.plannedMs;
      const floor = Math.max(Math.floor(breakPlanned / 2), MIN_BREAK_MS);
      const reduced = Math.max(breakPlanned - Math.floor(overrun / 2), floor);
      if (reduced < breakPlanned) {
        return {
          dropNextBreak: false,
          newBreakPlannedMs: reduced,
          message: `Task ran over, so the break was shortened from ${formatMs(breakPlanned)} to ${formatMs(reduced)}`,
        };
      }
      return noChange();
    }

    // Rule 3: finished early.
    const early = planned - actual;
    if (early >= EARLY_NOTICE_MS) {
      return {
        dropNextBreak: false,
        newBreakPlannedMs: null,
        message: `Finished ${Math.floor(early / 60_000)} min ahead of plan, so the session will end earlier`,
      };
    }
    return noChange();
  },
};
