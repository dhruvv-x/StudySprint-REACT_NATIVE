// Kotlin ke SummaryUiState ke computed fields + SegmentRow ka chip niyam, bina React ke.
import type { Segment } from '../domain/models';
import type { ChipKind } from '../ui/components';

/** Itna se zyada chal gaya ho to "Overrun", warna "Success" (auto-advance ka chhota farq ignore). */
export const OVERRUN_TOLERANCE_MS = 5_000;

export interface SummaryStats {
  focusedMs: number;
  plannedMs: number;
  actualMs: number;
  taskCount: number;
  finishedTasks: number;
  skippedTasks: number;
}

export function summarize(segments: Segment[]): SummaryStats {
  const tasks = segments.filter((s) => s.type === 'TASK');
  return {
    focusedMs: tasks.reduce((sum, s) => sum + s.actualMs, 0),
    plannedMs: segments.reduce((sum, s) => sum + s.plannedMs, 0),
    actualMs: segments.reduce((sum, s) => sum + s.actualMs, 0),
    taskCount: tasks.length,
    finishedTasks: tasks.filter((s) => s.status === 'COMPLETED').length,
    skippedTasks: tasks.filter((s) => s.status === 'SKIPPED').length,
  };
}

export function segmentChip(segment: Segment): { label: string; kind: ChipKind } {
  switch (segment.status) {
    case 'COMPLETED':
      return segment.actualMs > segment.plannedMs + OVERRUN_TOLERANCE_MS
        ? { label: 'Overrun', kind: 'Overrun' }
        : { label: 'Success', kind: 'Success' };
    case 'SKIPPED':
      return { label: 'Skipped', kind: 'Skipped' };
    default:
      return { label: 'Not started', kind: 'Neutral' };
  }
}
