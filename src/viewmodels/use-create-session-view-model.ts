// Kotlin ke CreateSessionViewModel ka port. Hisaab create-session-logic.ts mein hai (tested).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { engine, sessionRepository, subjectRepository, taskRepository } from '../app-container';
import { useLiveQuery } from '../data/use-live-query';
import { useSettings } from '../data/use-settings';
import type { Subject, Task, TaskAverage } from '../domain/models';
import { SessionPlanner } from '../domain/session-planner';
import { TimeSuggestionRules, type TimeSuggestion } from '../domain/time-suggestion-rules';
import {
  buildCreateSessionState,
  clampBreakMinutes,
  toggleSelection,
  withTaskMinutes,
  type CreateSessionUiState,
} from './create-session-logic';

const NO_TASKS: Task[] = [];
const NO_SUBJECTS: Subject[] = [];
const NO_AVERAGES: TaskAverage[] = [];
const NOW_TICK_MS = 30_000;

export type StartResult = { ok: true; sessionId: number } | { ok: false; message: string };

/** Har 30 second mein "abhi ka time", taaki projected end time ruka na rahe. Screen band to timer band. */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const handle = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(handle);
  }, [intervalMs]);
  return now;
}

export function useCreateSessionViewModel() {
  const tasksQuery = useLiveQuery<Task[]>(() => taskRepository.listPending(), NO_TASKS);
  const subjectsQuery = useLiveQuery<Subject[]>(() => subjectRepository.listAll(), NO_SUBJECTS);
  const averagesQuery = useLiveQuery<TaskAverage[]>(() => sessionRepository.listTaskAverages(), NO_AVERAGES);
  const settings = useSettings();
  const now = useNow(NOW_TICK_MS);

  // taskId -> chuna gaya duration. Khaali = kuch select nahi.
  const [selection, setSelection] = useState<ReadonlyMap<number, number>>(() => new Map());
  const [includeBreaks, setIncludeBreaksState] = useState(true);
  // null = Settings wali default break length use karo.
  const [breakOverride, setBreakOverride] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  const suggestions = useMemo(() => {
    const map = new Map<number, TimeSuggestion>();
    for (const average of averagesQuery.data) {
      const suggestion = TimeSuggestionRules.suggest(average);
      if (suggestion !== null) map.set(average.taskId, suggestion);
    }
    return map;
  }, [averagesQuery.data]);

  const state: CreateSessionUiState = useMemo(
    () =>
      buildCreateSessionState({
        isLoading: !(tasksQuery.loaded && subjectsQuery.loaded && averagesQuery.loaded),
        tasks: tasksQuery.data,
        subjects: subjectsQuery.data,
        suggestions,
        selection,
        includeBreaks,
        breakMinutes: breakOverride ?? settings.breakMinutes,
        now,
        isSaving,
      }),
    [
      tasksQuery.loaded,
      tasksQuery.data,
      subjectsQuery.loaded,
      subjectsQuery.data,
      averagesQuery.loaded,
      suggestions,
      selection,
      includeBreaks,
      breakOverride,
      settings.breakMinutes,
      now,
      isSaving,
    ],
  );

  const toggleTask = useCallback(
    (task: Task) => {
      const shown = state.items.find((i) => i.task.id === task.id)?.minutes ?? task.estimatedMinutes;
      setSelection((current) => toggleSelection(current, task.id, shown));
    },
    [state.items],
  );

  const setTaskMinutes = useCallback((taskId: number, minutes: number) => {
    setSelection((current) => withTaskMinutes(current, taskId, minutes));
  }, []);

  const setIncludeBreaks = useCallback((enabled: boolean) => setIncludeBreaksState(enabled), []);

  const setBreakMinutes = useCallback((minutes: number) => setBreakOverride(clampBreakMinutes(minutes)), []);

  /**
   * Plan ko engine ke hawale karta hai (engine purane adhoore sessions khud abort kar deta hai).
   * Screen unmount ho jaaye tab bhi engine.start queue mein poora hota hai.
   * null = kuch nahi hua (pehle se save ho raha hai ya kuch select nahi).
   */
  const startSession = useCallback(async (): Promise<StartResult | null> => {
    if (savingRef.current || state.selectedCount === 0) return null;
    const planned = state.items.filter((i) => i.isSelected).map((i) => ({ task: i.task, minutes: i.minutes }));

    savingRef.current = true;
    setIsSaving(true);
    try {
      const segments = SessionPlanner.buildSegments(planned, state.includeBreaks, state.breakMinutes);
      const sessionId = await engine.start(segments);
      setSelection(new Map());
      return { ok: true, sessionId };
    } catch (e) {
      return { ok: false, message: e instanceof Error && e.message ? e.message : 'Unknown error' };
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }, [state]);

  return { state, toggleTask, setTaskMinutes, setIncludeBreaks, setBreakMinutes, startSession };
}
