// Kotlin ke TasksViewModel ka port.
import { useCallback, useMemo } from 'react';

import { subjectRepository, taskRepository } from '../app-container';
import type { Priority, Subject, Task } from '../domain/models';
import { useLiveQuery } from '../data/use-live-query';

export interface TasksUiState {
  isLoading: boolean;
  subjectName: string;
  colorIndex: number;
  pending: Task[];
  completed: Task[];
}

interface TasksQueryResult {
  subject: Subject | null;
  tasks: Task[];
}

const EMPTY: TasksQueryResult = { subject: null, tasks: [] };

export function useTasksViewModel(subjectId: number) {
  const { data, loaded } = useLiveQuery<TasksQueryResult>(
    async () => {
      const [subject, tasks] = await Promise.all([
        subjectRepository.getById(subjectId),
        taskRepository.listBySubject(subjectId),
      ]);
      return { subject, tasks };
    },
    EMPTY,
    [subjectId],
  );

  const uiState: TasksUiState = useMemo(
    () => ({
      isLoading: !loaded,
      subjectName: data.subject?.name ?? 'Tasks',
      colorIndex: data.subject?.colorIndex ?? 0,
      pending: data.tasks.filter((t) => !t.isCompleted),
      completed: data.tasks.filter((t) => t.isCompleted),
    }),
    [data, loaded],
  );

  const addTask = useCallback(
    (title: string, priority: Priority, estimatedMinutes: number) => {
      if (title.trim().length === 0) return;
      taskRepository
        .add(subjectId, title, priority, estimatedMinutes)
        .catch((e) => console.warn('[tasks] add failed', e));
    },
    [subjectId],
  );

  const updateTask = useCallback((task: Task, title: string, priority: Priority, estimatedMinutes: number) => {
    if (title.trim().length === 0) return;
    taskRepository
      .update({ ...task, title: title.trim(), priority, estimatedMinutes })
      .catch((e) => console.warn('[tasks] update failed', e));
  }, []);

  const setCompleted = useCallback((task: Task, completed: boolean) => {
    taskRepository.setCompleted(task.id, completed).catch((e) => console.warn('[tasks] toggle failed', e));
  }, []);

  const deleteTask = useCallback((task: Task) => {
    taskRepository.delete(task.id).catch((e) => console.warn('[tasks] delete failed', e));
  }, []);

  return { uiState, addTask, updateTask, setCompleted, deleteTask };
}
