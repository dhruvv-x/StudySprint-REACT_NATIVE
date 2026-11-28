// Kotlin ke SettingsViewModel ka port: limits mein clamp karke save.
import { useCallback } from 'react';

import { settingsStore } from '../app-container';
import { useSettings } from '../data/use-settings';
import type { ThemeMode } from '../data/settings-store';
import { clampInt, MAX_BREAK, MAX_GOAL, MIN_BREAK, MIN_GOAL } from './home-logic';

/** Save fail ho to store ki memory wali value hi dikhti rehti hai (Kotlin jaisa: error nigal lete hain). */
function save(task: Promise<void>): void {
  task.catch((e) => console.warn('[settings] save failed', e));
}

export function useSettingsViewModel() {
  const settings = useSettings();

  const setBreakMinutes = useCallback(
    (minutes: number) => save(settingsStore.setBreakMinutes(clampInt(minutes, MIN_BREAK, MAX_BREAK))),
    [],
  );
  const setAutoAdvance = useCallback((enabled: boolean) => save(settingsStore.setAutoAdvance(enabled)), []);
  const setDailyGoalMinutes = useCallback(
    (minutes: number) => save(settingsStore.setDailyGoalMinutes(clampInt(minutes, MIN_GOAL, MAX_GOAL))),
    [],
  );
  const setThemeMode = useCallback((mode: ThemeMode) => save(settingsStore.setThemeMode(mode)), []);

  return { settings, setBreakMinutes, setAutoAdvance, setDailyGoalMinutes, setThemeMode };
}
