// Kotlin ke SummaryViewModel ka port. Data DB se aata hai (sessionId se), engine ki memory se nahi,
// isliye History se bhi yahi screen khul sakti hai. Load hone ke baad engine ko idle kar dete hain.
import { useEffect, useState } from 'react';

import { engine, sessionRepository } from '../app-container';
import type { Segment, Session } from '../domain/models';

export interface SummaryUiState {
  isLoading: boolean;
  session: Session | null;
  segments: Segment[];
}

const LOADING: SummaryUiState = { isLoading: true, session: null, segments: [] };

export function useSummaryViewModel(sessionId: number): SummaryUiState {
  const [state, setState] = useState<SummaryUiState>(LOADING);

  useEffect(() => {
    let active = true;
    setState(LOADING);
    void (async () => {
      try {
        // Session aur segments ek dusre par depend nahi karte: dono ek saath.
        const [session, segments] = await Promise.all([
          sessionRepository.getSession(sessionId),
          sessionRepository.getSegments(sessionId),
        ]);
        if (active) setState({ isLoading: false, session, segments });
      } catch (e) {
        console.warn('[summary] load failed', e);
        if (active) setState({ isLoading: false, session: null, segments: [] });
      }
      // Data mil gaya: engine ka finished state saaf. Live session ho to ye kuch nahi karta.
      // (Screen hat gayi ho tab bhi chalta hai, Kotlin mein bhi viewModelScope ke bahar ki baat nahi thi.)
      engine.dismissFinished().catch((e) => console.warn('[summary] dismissFinished failed', e));
    })();
    return () => {
      active = false;
    };
  }, [sessionId]);

  return state;
}
