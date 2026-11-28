import type { Priority, Task } from '../domain/models';
import { getDatabase } from './db';
import { notifyChange } from './events';

type TaskRow = Omit<Task, 'isCompleted'> & { isCompleted: number };

const toTask = (row: TaskRow): Task => ({ ...row, isCompleted: row.isCompleted === 1 });

// Priority ke hisaab se: HIGH pehle, phir MEDIUM, phir LOW.
const PRIORITY_ORDER = "CASE priority WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END";

export class TaskRepository {
  async listBySubject(subjectId: number): Promise<Task[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<TaskRow>(
      `SELECT * FROM tasks WHERE subjectId = ?
       ORDER BY isCompleted ASC, ${PRIORITY_ORDER}, createdAt ASC`,
      [subjectId],
    );
    return rows.map(toTask);
  }

  async listPending(): Promise<Task[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<TaskRow>(
      `SELECT * FROM tasks WHERE isCompleted = 0
       ORDER BY ${PRIORITY_ORDER}, createdAt ASC`,
    );
    return rows.map(toTask);
  }

  async getById(id: number): Promise<Task | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<TaskRow>('SELECT * FROM tasks WHERE id = ?', [id]);
    return row ? toTask(row) : null;
  }

  async add(subjectId: number, title: string, priority: Priority, estimatedMinutes: number): Promise<number> {
    const db = await getDatabase();
    const result = await db.runAsync(
      `INSERT INTO tasks (subjectId, title, priority, estimatedMinutes, isCompleted, completedAt, createdAt)
       VALUES (?, ?, ?, ?, 0, NULL, ?)`,
      [subjectId, title.trim(), priority, estimatedMinutes, Date.now()],
    );
    notifyChange();
    return result.lastInsertRowId;
  }

  async update(task: Task): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE tasks SET subjectId = ?, title = ?, priority = ?, estimatedMinutes = ?,
                        isCompleted = ?, completedAt = ?, createdAt = ?
       WHERE id = ?`,
      [
        task.subjectId,
        task.title,
        task.priority,
        task.estimatedMinutes,
        task.isCompleted ? 1 : 0,
        task.completedAt,
        task.createdAt,
        task.id,
      ],
    );
    notifyChange();
  }

  async delete(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM tasks WHERE id = ?', [id]);
    notifyChange();
  }

  async setCompleted(id: number, completed: boolean): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE tasks SET isCompleted = ?, completedAt = ? WHERE id = ?', [
      completed ? 1 : 0,
      completed ? Date.now() : null,
      id,
    ]);
    notifyChange();
  }
}
