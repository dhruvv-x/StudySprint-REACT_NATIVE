// Kotlin ke SubjectsViewModel ka port.
import { useCallback, useSyncExternalStore } from 'react';

import { engine, subjectRepository } from '../app-container';
import type { SubjectWithCounts } from '../domain/models';
import { useLiveQuery } from '../data/use-live-query';

const NO_SUBJECTS: SubjectWithCounts[] = [];

const subscribeLive = (listener: () => void) => engine.subscribe(listener);
const getHasLive = (): boolean => {
  const s = engine.getState();
  return s.isRunning || s.isPaused;
};

/**
 * Koi session chal raha ya paused hai ya nahi. Engine har 250 ms state badalta hai, lekin yahan
 * sirf true/false return hota hai, isliye React tabhi screen banata hai jab ye badle (distinctUntilChanged).
 */
export function useHasLiveSession(): boolean {
  return useSyncExternalStore(subscribeLive, getHasLive, getHasLive);
}

export function useSubjectsViewModel() {
  const { data, loaded } = useLiveQuery<SubjectWithCounts[]>(() => subjectRepository.listWithCounts(), NO_SUBJECTS);
  const hasLiveSession = useHasLiveSession();

  /** null = abhi load ho raha hai, khaali list = koi subject nahi. */
  const subjects: SubjectWithCounts[] | null = loaded ? data : null;

  const addSubject = useCallback((name: string, colorIndex: number) => {
    if (name.trim().length === 0) return;
    subjectRepository.add(name, colorIndex).catch((e) => console.warn('[subjects] add failed', e));
  }, []);

  const updateSubject = useCallback((id: number, name: string, colorIndex: number) => {
    if (name.trim().length === 0) return;
    void (async () => {
      try {
        const existing = await subjectRepository.getById(id);
        if (existing === null) return;
        await subjectRepository.update({ ...existing, name: name.trim(), colorIndex });
      } catch (e) {
        console.warn('[subjects] update failed', e);
      }
    })();
  }, []);

  const deleteSubject = useCallback((id: number) => {
    void (async () => {
      try {
        const existing = await subjectRepository.getById(id);
        if (existing === null) return;
        await subjectRepository.delete(id);
      } catch (e) {
        console.warn('[subjects] delete failed', e);
      }
    })();
  }, []);

  return { subjects, hasLiveSession, addSubject, updateSubject, deleteSubject };
}
