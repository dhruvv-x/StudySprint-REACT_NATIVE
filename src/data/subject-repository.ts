import type { Subject, SubjectWithCounts } from '../domain/models';
import { getDatabase } from './db';
import { notifyChange } from './events';

export class SubjectRepository {
  /** Subject + pending/completed tasks ki ginti, purane pehle. */
  async listWithCounts(): Promise<SubjectWithCounts[]> {
    const db = await getDatabase();
    return db.getAllAsync<SubjectWithCounts>(
      `SELECT s.id AS id, s.name AS name, s.colorIndex AS colorIndex,
              COALESCE(SUM(CASE WHEN t.isCompleted = 0 THEN 1 ELSE 0 END), 0) AS pendingCount,
              COALESCE(SUM(CASE WHEN t.isCompleted = 1 THEN 1 ELSE 0 END), 0) AS completedCount
       FROM subjects s
       LEFT JOIN tasks t ON t.subjectId = s.id
       GROUP BY s.id
       ORDER BY s.createdAt ASC`,
    );
  }

  async listAll(): Promise<Subject[]> {
    const db = await getDatabase();
    return db.getAllAsync<Subject>('SELECT * FROM subjects ORDER BY createdAt ASC');
  }

  async getById(id: number): Promise<Subject | null> {
    const db = await getDatabase();
    return db.getFirstAsync<Subject>('SELECT * FROM subjects WHERE id = ?', [id]);
  }

  async add(name: string, colorIndex: number): Promise<number> {
    const db = await getDatabase();
    const result = await db.runAsync(
      'INSERT INTO subjects (name, colorIndex, createdAt) VALUES (?, ?, ?)',
      [name.trim(), colorIndex, Date.now()],
    );
    notifyChange();
    return result.lastInsertRowId;
  }

  async update(subject: Subject): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE subjects SET name = ?, colorIndex = ?, createdAt = ? WHERE id = ?', [
      subject.name,
      subject.colorIndex,
      subject.createdAt,
      subject.id,
    ]);
    notifyChange();
  }

  /** Subject delete hone par uske tasks bhi (cascade) delete ho jaate hain. */
  async delete(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM subjects WHERE id = ?', [id]);
    notifyChange();
  }
}
