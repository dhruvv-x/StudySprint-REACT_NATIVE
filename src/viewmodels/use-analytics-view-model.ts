// Kotlin ke AnalyticsViewModel ka port.
//  - Range ya retry badalte hi poori query naye sire se (purani ka jawab ignore: ticket).
//  - Sessions ya subjects badle (koi bhi DB write) to hisaab dobara.
//  - Error aaye to isError state, Retry se dobara koshish.
import { useCallback, useEffect, useState } from 'react';

import { sessionRepository, subjectRepository } from '../app-container';
import { subscribeToChanges } from '../data/events';
import {
  analyticsErrorState,
  computeAnalytics,
  DEFAULT_DAYS,
  INITIAL_ANALYTICS_STATE,
  windowStart,
  type AnalyticsUiState,
} from './analytics-logic';

export function useAnalyticsViewModel(): {
  state: AnalyticsUiState;
  setRange: (days: number) => void;
  retry: () => void;
} {
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState<AnalyticsUiState>(INITIAL_ANALYTICS_STATE);

  useEffect(() => {
    let active = true;
    let latest = 0;

    const run = () => {
      const ticket = ++latest;
      const now = Date.now();
      Promise.all([sessionRepository.listAnalyticsRows(windowStart(days, now)), subjectRepository.listAll()])
        .then(([rows, subjects]) => {
          if (active && ticket === latest) setState(computeAnalytics(rows, subjects, days, now));
        })
        .catch(() => {
          if (active && ticket === latest) setState(analyticsErrorState(days));
        });
    };

    run();
    const unsubscribe = subscribeToChanges(run);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [days, retryCount]);

  const setRange = useCallback((value: number) => setDays(value), []);
  const retry = useCallback(() => setRetryCount((n) => n + 1), []);

  return { state, setRange, retry };
}
