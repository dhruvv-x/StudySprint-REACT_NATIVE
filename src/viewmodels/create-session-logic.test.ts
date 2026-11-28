// Chalane ke liye: npx tsx --test src/viewmodels/create-session-logic.test.ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Subject, Task } from '../domain/models';
import { formatMinutes, paletteColor, priorityLabel } from '../ui/format';
import {
  buildCreateSessionState,
  clampBreakMinutes,
  suggestionText,
  toggleSelection,
  withTaskMinutes,
  type CreateSessionInput,
} from './create-session-logic';

const task = (id: number, subjectId: number, estimatedMinutes = 25, title = `Task ${id}`): Task => ({
  id,
  subjectId,
  title,
  priority: 'MEDIUM',
  estimatedMinutes,
  isCompleted: false,
  completedAt: null,
  createdAt: id,
});

const subject = (id: number, name: string, colorIndex: number): Subject => ({ id, name, colorIndex, createdAt: id });

const base = (over: Partial<CreateSessionInput> = {}): CreateSessionInput => ({
  isLoading: false,
  tasks: [task(1, 10), task(2, 10), task(3, 20)],
  subjects: [subject(10, 'Maths', 2), subject(20, 'Physics', 4)],
  suggestions: new Map(),
  selection: new Map(),
  includeBreaks: true,
  breakMinutes: 5,
  now: 1_000_000,
  isSaving: false,
  ...over,
});

describe('buildCreateSessionState', () => {
  it('nothing selected: zero totals, end time = now', () => {
    const s = buildCreateSessionState(base());
    assert.equal(s.selectedCount, 0);
    assert.equal(s.totalMinutes, 0);
    assert.equal(s.projectedEndMillis, 1_000_000);
    assert.equal(s.items.length, 3);
    assert.ok(s.items.every((i) => !i.isSelected));
  });

  it('minutes rule: user choice > history suggestion > task estimate', () => {
    const s = buildCreateSessionState(
      base({
        tasks: [task(1, 10, 25), task(2, 10, 25), task(3, 10, 40)],
        suggestions: new Map([
          [2, { minutes: 32, runs: 3 }],
          [1, { minutes: 50, runs: 2 }],
        ]),
        selection: new Map([[1, 45]]),
      }),
    );
    assert.equal(s.items[0].minutes, 45); // user ne chuna
    assert.equal(s.items[1].minutes, 32); // suggestion
    assert.equal(s.items[2].minutes, 40); // estimate
    assert.equal(s.items[1].suggestedMinutes, 32);
    assert.equal(s.items[1].suggestedRuns, 3);
    assert.equal(s.items[2].suggestedMinutes, null);
  });

  it('totals: 3 tasks, breaks between them', () => {
    const s = buildCreateSessionState(
      base({ selection: new Map([[1, 25], [2, 25], [3, 25]]) }),
    );
    assert.equal(s.selectedCount, 3);
    assert.equal(s.focusMinutes, 75);
    assert.equal(s.breakTotalMinutes, 10);
    assert.equal(s.totalMinutes, 85);
    assert.equal(s.projectedEndMillis, 1_000_000 + 85 * 60_000);
  });

  it('breaks off: no break minutes', () => {
    const s = buildCreateSessionState(base({ includeBreaks: false, selection: new Map([[1, 25], [2, 30]]) }));
    assert.equal(s.breakTotalMinutes, 0);
    assert.equal(s.totalMinutes, 55);
  });

  it('single task: no break even if breaks are on', () => {
    const s = buildCreateSessionState(base({ selection: new Map([[3, 20]]) }));
    assert.equal(s.breakTotalMinutes, 0);
    assert.equal(s.totalMinutes, 20);
  });

  it('custom break length is used', () => {
    const s = buildCreateSessionState(base({ breakMinutes: 10, selection: new Map([[1, 20], [2, 20]]) }));
    assert.equal(s.breakTotalMinutes, 10);
    assert.equal(s.totalMinutes, 50);
  });

  it('subject details; unknown subject falls back', () => {
    const s = buildCreateSessionState(base({ tasks: [task(1, 10), task(4, 99)] }));
    assert.equal(s.items[0].subjectName, 'Maths');
    assert.equal(s.items[0].colorIndex, 2);
    assert.equal(s.items[1].subjectName, 'Unknown subject');
    assert.equal(s.items[1].colorIndex, 0);
  });

  it('session order follows list (priority) order, not tap order', () => {
    const s = buildCreateSessionState(base({ selection: new Map([[3, 10], [1, 20]]) }));
    assert.deepEqual(
      s.items.filter((i) => i.isSelected).map((i) => i.task.id),
      [1, 3],
    );
  });

  it('isLoading and isSaving pass through', () => {
    const s = buildCreateSessionState(base({ isLoading: true, isSaving: true }));
    assert.equal(s.isLoading, true);
    assert.equal(s.isSaving, true);
  });
});

describe('selection helpers', () => {
  it('toggleSelection adds with shown minutes and removes on second tap, without mutating input', () => {
    const empty: ReadonlyMap<number, number> = new Map();
    const one = toggleSelection(empty, 7, 33);
    assert.equal(empty.size, 0);
    assert.equal(one.get(7), 33);
    const none = toggleSelection(one, 7, 33);
    assert.equal(none.has(7), false);
    assert.equal(one.has(7), true);
  });

  it('withTaskMinutes clamps to 1..480 and ignores unselected tasks', () => {
    const sel: ReadonlyMap<number, number> = new Map([[1, 25]]);
    assert.equal(withTaskMinutes(sel, 1, 0).get(1), 1);
    assert.equal(withTaskMinutes(sel, 1, 9999).get(1), 480);
    assert.equal(withTaskMinutes(sel, 1, 30).get(1), 30);
    assert.equal(withTaskMinutes(sel, 2, 30), sel);
  });

  it('clampBreakMinutes clamps to 1..60', () => {
    assert.equal(clampBreakMinutes(0), 1);
    assert.equal(clampBreakMinutes(61), 60);
    assert.equal(clampBreakMinutes(7), 7);
  });
});

describe('text helpers', () => {
  it('formatMinutes matches Kotlin', () => {
    assert.equal(formatMinutes(0), '0 min');
    assert.equal(formatMinutes(45), '45 min');
    assert.equal(formatMinutes(60), '1 h');
    assert.equal(formatMinutes(90), '1 h 30 min');
    assert.equal(formatMinutes(125), '2 h 5 min');
  });

  it('suggestionText uses run / runs', () => {
    assert.equal(suggestionText(30, 1), 'Averaged 30 min over your last 1 run');
    assert.equal(suggestionText(30, 4), 'Averaged 30 min over your last 4 runs');
  });

  it('priorityLabel and paletteColor', () => {
    assert.equal(priorityLabel('LOW'), 'Low');
    assert.equal(priorityLabel('MEDIUM'), 'Medium');
    assert.equal(priorityLabel('HIGH'), 'High');
    const palette = ['a', 'b', 'c'];
    assert.equal(paletteColor(palette, 1), 'b');
    assert.equal(paletteColor(palette, 99), 'c');
    assert.equal(paletteColor(palette, -5), 'a');
  });
});
