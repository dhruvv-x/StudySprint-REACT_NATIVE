// Engine ko React se jodne wale hooks.
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { engine } from '../app-container';
import type { EngineState, SessionEvent } from './engine-models';

/** Engine ka live state. Timer tick par screen apne aap dobara banti hai. */
export function useEngineState(): EngineState {
  return useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);
}

/** true = app start ki recovery khatam ho chuki hai (session mila ho ya na mila ho). */
export function useRecoveryFinished(): boolean {
  return useSyncExternalStore(engine.subscribeRecovery, engine.getRecoveryFinished, engine.getRecoveryFinished);
}

/**
 * Ek-baar ke events (snackbar, navigation). Handler badalne par dobara subscribe nahi hota,
 * isliye koi event beech mein chhoot nahi sakta.
 */
export function useEngineEvents(handler: (event: SessionEvent) => void): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => engine.subscribeEvents((event) => ref.current(event)), []);
}
