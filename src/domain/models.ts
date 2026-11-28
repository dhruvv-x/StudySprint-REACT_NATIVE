// Kotlin ke Enums.kt + Entities.kt + Daos.kt ke data classes yahin hain.
// Saare timestamps epoch milliseconds (Date.now()) mein hain.

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type SessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ABORTED';
export type SegmentType = 'TASK' | 'BREAK';
export type SegmentStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'SKIPPED';

export interface Subject {
  id: number;
  name: string;
  /** 0..5, theme ke subjectColors list ka index */
  colorIndex: number;
  createdAt: number;
}

export interface Task {
  id: number;
  subjectId: number;
  title: string;
  priority: Priority;
  estimatedMinutes: number;
  isCompleted: boolean;
  completedAt: number | null;
  createdAt: number;
}

/**
 * Ek study session. Timer ka source of truth yahi row hai (loop nahi).
 * Current segment ka elapsed = accumulatedActiveMs + (lastResumedAt != null ? now - lastResumedAt : 0)
 * lastResumedAt == null  ->  session paused hai.
 */
export interface Session {
  id: number;
  status: SessionStatus;
  startedAt: number;
  endedAt: number | null;
  currentSegmentIndex: number;
  accumulatedActiveMs: number;
  lastResumedAt: number | null;
  plannedTotalMs: number;
}

/** Session ka ek hissa: task ya break. (taskId/subjectId par FK jaan-bujhkar nahi: history bachi rahe.) */
export interface Segment {
  id: number;
  sessionId: number;
  orderIndex: number;
  type: SegmentType;
  taskId: number | null;
  subjectId: number | null;
  label: string;
  plannedMs: number;
  actualMs: number;
  status: SegmentStatus;
}

type RequiredSegmentFields = Pick<Segment, 'sessionId' | 'orderIndex' | 'type' | 'label' | 'plannedMs'>;

/** Kotlin ke SegmentEntity(...) constructor jaisa: baaki fields ke defaults. */
export function newSegment(init: RequiredSegmentFields & Partial<Segment>): Segment {
  return {
    id: 0,
    taskId: null,
    subjectId: null,
    actualMs: 0,
    status: 'PENDING',
    ...init,
  };
}

/** Subject list ke liye: subject + uske pending/completed tasks ki ginti. */
export interface SubjectWithCounts {
  id: number;
  name: string;
  colorIndex: number;
  pendingCount: number;
  completedCount: number;
}

/** Home aur History ke liye: finished session ka chhota hissaab. */
export interface SessionBrief {
  id: number;
  status: SessionStatus;
  startedAt: number;
  plannedTotalMs: number;
  focusedMs: number;
}

/** Analytics ke liye: finished sessions ke ek TASK segment ki ek row. */
export interface AnalyticsRow {
  sessionId: number;
  startedAt: number;
  subjectId: number | null;
  plannedMs: number;
  actualMs: number;
  status: SegmentStatus;
}

/** Time suggestion ke liye: ek task ke COMPLETED segments ka average. */
export interface TaskAverage {
  taskId: number;
  runs: number;
  avgActualMs: number;
}
