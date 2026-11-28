import { useEffect, useState, type DependencyList } from 'react';

import { subscribeToChanges } from './events';

/**
 * Kotlin ke `Flow` + collectAsState ka jodidaar.
 * query ek baar turant chalti hai, aur phir har database write ke baad dobara.
 * deps badalne par (jaise subjectId) query naye sire se shuru hoti hai.
 */
export function useLiveQuery<T>(
  query: () => Promise<T>,
  initial: T,
  deps: DependencyList = [],
): { data: T; loaded: boolean } {
  const [state, setState] = useState<{ data: T; loaded: boolean }>({ data: initial, loaded: false });

  useEffect(() => {
    let active = true;
    let latest = 0;

    const run = () => {
      const ticket = ++latest;
      query()
        .then((data) => {
          // Purani query ka jawab naye ke baad aaye to ignore.
          if (active && ticket === latest) setState({ data, loaded: true });
        })
        .catch((e) => console.warn('[useLiveQuery]', e));
    };

    run();
    const unsubscribe = subscribeToChanges(run);
    return () => {
      active = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
