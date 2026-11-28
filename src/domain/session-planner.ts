import { newSegment, type Segment, type Task } from './models';

/** Ek task aur uske liye is session mein chuna gaya duration. */
export interface PlannedTask {
  task: Task;
  minutes: number;
}

export const MINUTE_MS = 60_000;

/**
 * Session ka plan banane ke saaf-suthre rules. Koi AI nahi, sirf simple steps:
 *  1. Tasks usi order mein jaate hain jis order mein list diya gaya (priority order).
 *  2. Break sirf do tasks ke BEECH mein aata hai, kabhi pehle ya aakhir mein nahi.
 */
export const SessionPlanner = {
  totalFocusMinutes(tasks: PlannedTask[]): number {
    return tasks.reduce((sum, t) => sum + t.minutes, 0);
  },

  breakCount(taskCount: number, includeBreaks: boolean): number {
    return includeBreaks && taskCount > 1 ? taskCount - 1 : 0;
  },

  /** sessionId yahan 0 hai; asli id SessionRepository.createSession insert karte waqt laga deta hai. */
  buildSegments(tasks: PlannedTask[], includeBreaks: boolean, breakMinutes: number): Segment[] {
    const result: Segment[] = [];
    tasks.forEach((planned, index) => {
      if (includeBreaks && index > 0) {
        result.push(
          newSegment({
            sessionId: 0,
            orderIndex: result.length,
            type: 'BREAK',
            label: 'Break',
            plannedMs: breakMinutes * MINUTE_MS,
          }),
        );
      }
      result.push(
        newSegment({
          sessionId: 0,
          orderIndex: result.length,
          type: 'TASK',
          taskId: planned.task.id,
          subjectId: planned.task.subjectId,
          label: planned.task.title,
          plannedMs: planned.minutes * MINUTE_MS,
        }),
      );
    });
    return result;
  },
};
