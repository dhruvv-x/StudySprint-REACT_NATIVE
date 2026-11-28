import type {
  AnalyticsRow,
  Segment,
  Session,
  SessionBrief,
  TaskAverage,
} from '../domain/models';
import { MIN_RUNS } from '../domain/time-suggestion-rules';
import { getDatabase, type Database } from './db';
import { notifyChange } from './events';

const SESSION_COLUMNS =
  'status = ?, startedAt = ?, endedAt = ?, currentSegmentIndex = ?, accumulatedActiveMs = ?, lastResumedAt = ?, plannedTotalMs = ?';

const SEGMENT_COLUMNS =
  'sessionId = ?, orderIndex = ?, type = ?, taskId = ?, subjectId = ?, label = ?, plannedMs = ?, actualMs = ?, status = ?';

const sessionValues = (s: Session) => [
  s.status, s.startedAt, s.endedAt, s.currentSegmentIndex, s.accumulatedActiveMs, s.lastResumedAt, s.plannedTotalMs,
];

const segmentValues = (s: Segment) => [
  s.sessionId, s.orderIndex, s.type, s.taskId, s.subjectId, s.label, s.plannedMs, s.actualMs, s.status,
];

async function updateSessionRow(db: Database, session: Session): Promise<void> {
  await db.runAsync(`UPDATE sessions SET ${SESSION_COLUMNS} WHERE id = ?`, [...sessionValues(session), session.id]);
}

async function updateSegmentRow(db: Database, segment: Segment): Promise<void> {
  await db.runAsync(`UPDATE segments SET ${SEGMENT_COLUMNS} WHERE id = ?`, [...segmentValues(segment), segment.id]);
}

/**
 * Engine jis interface se baat karta hai. Tests mein isi ka fake bana kar engine ko
 * bina database ke chalaya ja sakta hai.
 */
export interface SessionStore {
  getActive(): Promise<Session | null>;
  getSession(id: number): Promise<Session | null>;
  getSegments(sessionId: number): Promise<Segment[]>;
  createSession(segments: Segment[], now: number): Promise<number>;
  saveProgress(session: Session, changedSegments: Segment[]): Promise<void>;
  updateSegment(segment: Segment): Promise<void>;
}

export class SessionRepository implements SessionStore {
  // ---------------------------------------------------------------- reads (live queries ke liye)

  /** Khatam ya roke gaye sessions ka brief, naye pehle. focusedMs = sirf TASK segments ka actual time. */
  async listRecentBriefs(limit: number): Promise<SessionBrief[]> {
    const db = await getDatabase();
    return db.getAllAsync<SessionBrief>(
      `SELECT s.id AS id, s.status AS status, s.startedAt AS startedAt,
              s.plannedTotalMs AS plannedTotalMs,
              COALESCE(SUM(CASE WHEN seg.type = 'TASK' THEN seg.actualMs ELSE 0 END), 0) AS focusedMs
       FROM sessions s
       LEFT JOIN segments seg ON seg.sessionId = s.id
       WHERE s.status IN ('COMPLETED', 'ABORTED')
       GROUP BY s.id
       ORDER BY s.startedAt DESC
       LIMIT ?`,
      [limit],
    );
  }

  /** `since` ke baad shuru hue finished sessions ke saare TASK segments (Analytics ka kaccha data). */
  async listAnalyticsRows(since: number): Promise<AnalyticsRow[]> {
    const db = await getDatabase();
    return db.getAllAsync<AnalyticsRow>(
      `SELECT s.id AS sessionId, s.startedAt AS startedAt, seg.subjectId AS subjectId,
              seg.plannedMs AS plannedMs, seg.actualMs AS actualMs, seg.status AS status
       FROM segments seg
       INNER JOIN sessions s ON s.id = seg.sessionId
       WHERE seg.type = 'TASK' AND s.status IN ('COMPLETED', 'ABORTED') AND s.startedAt >= ?
       ORDER BY s.startedAt ASC`,
      [since],
    );
  }

  /** `since` ke baad shuru hue sessions ka total focused time (TASK segments). */
  async focusedSince(since: number): Promise<number> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ total: number }>(
      `SELECT COALESCE(SUM(seg.actualMs), 0) AS total
       FROM segments seg
       INNER JOIN sessions s ON s.id = seg.sessionId
       WHERE seg.type = 'TASK' AND s.startedAt >= ?`,
      [since],
    );
    return row?.total ?? 0;
  }

  async activeSession(): Promise<Session | null> {
    return this.getActive();
  }

  /** History screen: khatam ya beech mein roke gaye sessions, naye pehle. */
  async listFinished(): Promise<Session[]> {
    const db = await getDatabase();
    return db.getAllAsync<Session>(
      `SELECT * FROM sessions WHERE status IN ('COMPLETED', 'ABORTED') ORDER BY startedAt DESC`,
    );
  }

  /** Har taskId ke COMPLETED TASK segments ka average actualMs (kam se kam MIN_RUNS baar poora hua ho). */
  async listTaskAverages(): Promise<TaskAverage[]> {
    const db = await getDatabase();
    return db.getAllAsync<TaskAverage>(
      `SELECT taskId AS taskId, COUNT(*) AS runs, CAST(AVG(actualMs) AS INTEGER) AS avgActualMs
       FROM segments
       WHERE type = 'TASK' AND status = 'COMPLETED' AND taskId IS NOT NULL
       GROUP BY taskId
       HAVING COUNT(*) >= ?`,
      [MIN_RUNS],
    );
  }

  // ---------------------------------------------------------------- single reads (engine / viewmodels)

  async getActive(): Promise<Session | null> {
    const db = await getDatabase();
    return db.getFirstAsync<Session>(
      `SELECT * FROM sessions WHERE status IN ('ACTIVE', 'PAUSED') ORDER BY startedAt DESC LIMIT 1`,
    );
  }

  async getSession(id: number): Promise<Session | null> {
    const db = await getDatabase();
    return db.getFirstAsync<Session>('SELECT * FROM sessions WHERE id = ?', [id]);
  }

  async getSegments(sessionId: number): Promise<Segment[]> {
    const db = await getDatabase();
    return db.getAllAsync<Segment>('SELECT * FROM segments WHERE sessionId = ? ORDER BY orderIndex ASC', [sessionId]);
  }

  // ---------------------------------------------------------------- writes

  /**
   * Session + uske saare segments ek hi transaction mein save hote hain.
   * Beech mein kuch fail ho to dono rollback ho jaate hain, aadha session nahi bachta.
   * Pehla segment ACTIVE ho jaata hai. Session ka id return hota hai.
   */
  async createSession(segments: Segment[], now: number): Promise<number> {
    const db = await getDatabase();
    let sessionId = 0;
    await db.withTransactionAsync(async () => {
      const plannedTotal = segments.reduce((sum, s) => sum + s.plannedMs, 0);
      const inserted = await db.runAsync(
        `INSERT INTO sessions (status, startedAt, endedAt, currentSegmentIndex, accumulatedActiveMs, lastResumedAt, plannedTotalMs)
         VALUES ('ACTIVE', ?, NULL, 0, 0, ?, ?)`,
        [now, now, plannedTotal],
      );
      sessionId = inserted.lastInsertRowId;
      for (let index = 0; index < segments.length; index++) {
        const s = segments[index];
        await db.runAsync(
          `INSERT INTO segments (sessionId, orderIndex, type, taskId, subjectId, label, plannedMs, actualMs, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
          [sessionId, index, s.type, s.taskId, s.subjectId, s.label, s.plannedMs, index === 0 ? 'ACTIVE' : 'PENDING'],
        );
      }
    });
    notifyChange();
    return sessionId;
  }

  /**
   * Engine ka har state-change yahin se save hota hai: session row + badle hue segments
   * ek transaction mein. App kill beech mein ho to ya sab save hoga ya kuch nahi.
   */
  async saveProgress(session: Session, changedSegments: Segment[]): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      await updateSessionRow(db, session);
      for (const segment of changedSegments) {
        await updateSegmentRow(db, segment);
      }
    });
    notifyChange();
  }

  async updateSession(session: Session): Promise<void> {
    const db = await getDatabase();
    await updateSessionRow(db, session);
    notifyChange();
  }

  async updateSegment(segment: Segment): Promise<void> {
    const db = await getDatabase();
    await updateSegmentRow(db, segment);
    notifyChange();
  }

  /** History se delete: sirf khatam/roke gaye session. Chalta session kabhi nahi. Segments cascade se jaate hain. */
  async deleteFinishedById(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(`DELETE FROM sessions WHERE id = ? AND status IN ('COMPLETED', 'ABORTED')`, [id]);
    notifyChange();
  }
}
