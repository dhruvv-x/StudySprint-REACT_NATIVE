// Kotlin ke HistoryViewModel ka port.
import { useCallback, useMemo } from 'react';

import { sessionRepository } from '../app-container';
import { useLiveQuery } from '../data/use-live-query';
import type { SessionBrief } from '../domain/models';
import { groupByDay, HISTORY_LIMIT, type HistoryGroup } from './history-logic';

const NO_BRIEFS: SessionBrief[] = [];

export interface HistoryUiState {
  isLoading: boolean;
  groups: HistoryGroup[];
  totalSessions: number;
}

export function useHistoryViewModel(): HistoryUiState & { delete: (sessionId: number) => Promise<void> } {
  const briefs = useLiveQuery<SessionBrief[]>(() => sessionRepository.listRecentBriefs(HISTORY_LIMIT), NO_BRIEFS);

  const groups = useMemo(() => groupByDay(briefs.data, Date.now()), [briefs.data]);

  const remove = useCallback(async (sessionId: number) => {
    try {
      await sessionRepository.deleteFinishedById(sessionId);
    } catch {
      // Delete fail hua to list jaisi thi waisi rahegi.
    }
  }, []);

  return { isLoading: !briefs.loaded, groups, totalSessions: briefs.data.length, delete: remove };
}
