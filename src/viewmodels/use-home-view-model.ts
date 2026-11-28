// Kotlin ke HomeViewModel ka port.
import { useEffect, useState, useSyncExternalStore } from 'react';

import { engine, sessionRepository, taskRepository } from '../app-container';
import { useLiveQuery } from '../data/use-live-query';
import { useSettings } from '../data/use-settings';
import type { SessionBrief, Task } from '../domain/models';
import { liveInfoFrom, sameLiveInfo, startOfToday, type LiveSessionInfo } from './home-logic';

const RECENT_LIMIT = 3;
const DAY_CHECK_MS = 60_000;

const NO_TASKS: Task[] = [];
const NO_BRIEFS: SessionBrief[] = [];

// Engine har 250 ms state badalta hai: Home ko sirf "live hai ya nahi" chahiye, isliye
// pichla object tab tak wahi lautate hain jab tak kuch badla na ho (distinctUntilChanged).
let liveCache: LiveSessionInfo | null = null;
const getLiveInfo = (): LiveSessionInfo | null => {
  const next = liveInfoFrom(engine.getState());
  if (!sameLiveInfo(liveCache, next)) liveCache = next;
  return liveCache;
};
const subscribeLive = (listener: () => void) => engine.subscribe(listener);

/** Har minute check: raat 12 ke baad "Today" khud reset ho jaata hai. */
function useDayStart(): number {
  const [dayStart, setDayStart] = useState(() => startOfToday(Date.now()));
  useEffect(() => {
    const handle = setInterval(() => setDayStart(startOfToday(Date.now())), DAY_CHECK_MS);
    return () => clearInterval(handle);
  }, []);
  return dayStart;
}

export interface HomeUiState {
  isLoading: boolean;
  liveSession: LiveSessionInfo | null;
  todayFocusedMs: number;
  dailyGoalMinutes: number;
  pendingTasks: number;
  recent: SessionBrief[];
}

export function useHomeViewModel(): HomeUiState {
  const liveSession = useSyncExternalStore(subscribeLive, getLiveInfo, getLiveInfo);
  const dayStart = useDayStart();
  const settings = useSettings();

  const today = useLiveQuery<number>(() => sessionRepository.focusedSince(dayStart), 0, [dayStart]);
  const pending = useLiveQuery<Task[]>(() => taskRepository.listPending(), NO_TASKS);
  const recent = useLiveQuery<SessionBrief[]>(() => sessionRepository.listRecentBriefs(RECENT_LIMIT), NO_BRIEFS);

  return {
    isLoading: !(today.loaded && pending.loaded && recent.loaded),
    liveSession,
    todayFocusedMs: today.data,
    dailyGoalMinutes: settings.dailyGoalMinutes,
    pendingTasks: pending.data.length,
    recent: recent.data,
  };
}
