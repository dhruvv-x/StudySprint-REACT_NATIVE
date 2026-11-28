// Create Session screen ka saara hisaab-kitaab, bina React ke (Kotlin CreateSessionViewModel ka uiState wala hissa).
// Isliye ye pure functions hain aur tsx se test ho jaate hain.
import type { Subject, Task } from '../domain/models';
import { MINUTE_MS, SessionPlanner, type PlannedTask } from '../domain/session-planner';
import type { TimeSuggestion } from '../domain/time-suggestion-rules';

export const MIN_TASK_MINUTES = 1;
export const MAX_TASK_MINUTES = 480;
export const MIN_BREAK_MINUTES = 1;
export const MAX_BREAK_MINUTES = 60;

/** Screen par dikhne wali ek task ki row. */
export interface PlanItem {
  task: Task;
  subjectName: string;
  colorIndex: number;
  isSelected: boolean;
  minutes: number;
  /** History se suggestion mili ho to: suggested minutes aur kitni baar ke average se. */
  suggestedMinutes: number | null;
  suggestedRuns: number | null;
}

export interface CreateSessionUiState {
  isLoading: boolean;
  items: PlanItem[];
  includeBreaks: boolean;
  breakMinutes: number;
  selectedCount: number;
  focusMinutes: number;
  breakTotalMinutes: number;
  totalMinutes: number;
  projectedEndMillis: number;
  isSaving: boolean;
}

export interface CreateSessionInput {
  isLoading: boolean;
  /** Pending tasks, priority order mein (repository ne order kar diya hai). */
  tasks: Task[];
  subjects: Subject[];
  /** taskId -> history suggestion */
  suggestions: ReadonlyMap<number, TimeSuggestion>;
  /** taskId -> is session ke liye chuna gaya duration (minutes). Khaali = kuch select nahi. */
  selection: ReadonlyMap<number, number>;
  includeBreaks: boolean;
  breakMinutes: number;
  now: number;
  isSaving: boolean;
}

export function buildCreateSessionState(input: CreateSessionInput): CreateSessionUiState {
  const subjectById = new Map(input.subjects.map((s) => [s.id, s]));

  const items: PlanItem[] = input.tasks.map((task) => {
    const subject = subjectById.get(task.subjectId);
    const suggestion = input.suggestions.get(task.id);
    const chosenMinutes = input.selection.get(task.id);
    return {
      task,
      subjectName: subject?.name ?? 'Unknown subject',
      colorIndex: subject?.colorIndex ?? 0,
      isSelected: chosenMinutes !== undefined,
      // Niyam: user ne badla ho to wahi, warna history suggestion, warna task ka estimate.
      minutes: chosenMinutes ?? suggestion?.minutes ?? task.estimatedMinutes,
      suggestedMinutes: suggestion?.minutes ?? null,
      suggestedRuns: suggestion?.runs ?? null,
    };
  });

  const planned: PlannedTask[] = items.filter((i) => i.isSelected).map((i) => ({ task: i.task, minutes: i.minutes }));
  const focus = SessionPlanner.totalFocusMinutes(planned);
  const breakTotal = SessionPlanner.breakCount(planned.length, input.includeBreaks) * input.breakMinutes;
  const total = focus + breakTotal;

  return {
    isLoading: input.isLoading,
    items,
    includeBreaks: input.includeBreaks,
    breakMinutes: input.breakMinutes,
    selectedCount: planned.length,
    focusMinutes: focus,
    breakTotalMinutes: breakTotal,
    totalMinutes: total,
    projectedEndMillis: input.now + total * MINUTE_MS,
    isSaving: input.isSaving,
  };
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Tick karte waqt wahi minutes lo jo row par dikh rahe hain (suggestion ya estimate). */
export function toggleSelection(
  selection: ReadonlyMap<number, number>,
  taskId: number,
  shownMinutes: number,
): Map<number, number> {
  const next = new Map(selection);
  if (next.has(taskId)) next.delete(taskId);
  else next.set(taskId, shownMinutes);
  return next;
}

/** Sirf selected task ke minutes badalte hain, MIN..MAX ke beech. */
export function withTaskMinutes(
  selection: ReadonlyMap<number, number>,
  taskId: number,
  minutes: number,
): ReadonlyMap<number, number> {
  if (!selection.has(taskId)) return selection;
  const next = new Map(selection);
  next.set(taskId, clamp(minutes, MIN_TASK_MINUTES, MAX_TASK_MINUTES));
  return next;
}

export const clampBreakMinutes = (minutes: number): number => clamp(minutes, MIN_BREAK_MINUTES, MAX_BREAK_MINUTES);

export function suggestionText(minutes: number, runs: number): string {
  return `Averaged ${minutes} min over your last ${runs} ${runs === 1 ? 'run' : 'runs'}`;
}
