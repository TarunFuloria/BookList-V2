import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Habit } from '../src/models/Habit.js';
import { isValidYmd, normalizeHabitItem, normalizeHabitData, MAX_HABITS } from '../src/controllers/habitController.js';

describe('Habits Model & Normalization Tests', () => {
  it('validates YYYY-MM-DD calendar dates strictly', () => {
    assert.strictEqual(isValidYmd('2026-12-09'), true);
    assert.strictEqual(isValidYmd('2026-02-29'), false);
    assert.strictEqual(isValidYmd('2024-02-29'), true);
    assert.strictEqual(isValidYmd('2026-13-01'), false);
    assert.strictEqual(isValidYmd('not-a-date'), false);
  });

  it('normalizes habit items with defaults, deduplicated sorted days, and max lengths', () => {
    const item = normalizeHabitItem({
      id: 'h1',
      name: '  Read 10 pages  ',
      emoji: '📖',
      days: [4, 0, 4, 9, -1, 2],
      created: '2026-12-01'
    });
    assert.strictEqual(item.id, 'h1');
    assert.strictEqual(item.name, 'Read 10 pages');
    assert.strictEqual(item.emoji, '📖');
    assert.deepStrictEqual(item.days, [0, 2, 4]);
    assert.strictEqual(item.created, '2026-12-01');

    const emptyDaysItem = normalizeHabitItem({ name: 'Water', days: [] }, '2026-12-09');
    assert.deepStrictEqual(emptyDaysItem.days, [0, 1, 2, 3, 4, 5, 6]);
    assert.strictEqual(emptyDaysItem.emoji, '✅');
    assert.strictEqual(emptyDaysItem.created, '2026-12-09');
  });

  it('prunes orphan log entries, invalid dates, and caps habits at MAX_HABITS', () => {
    const manyHabits = Array.from({ length: MAX_HABITS + 5 }, (_, i) => ({
      id: `h_${i}`,
      name: `Habit ${i}`,
      days: [0, 1, 2, 3, 4, 5, 6],
      created: '2026-12-01'
    }));

    const data = normalizeHabitData({
      habits: manyHabits,
      log: {
        '2026-12-09': ['h_0', 'h_0', 'missing_id'],
        '2026-02-30': ['h_0'],
        '2026-12-08': ['missing_only']
      }
    });

    assert.strictEqual(data.habits.length, MAX_HABITS);
    assert.deepStrictEqual(data.log, {
      '2026-12-09': ['h_0']
    });
  });

  it('constructs a Habit Mongoose document cleanly', () => {
    const doc = new Habit({
      userId: '507f1f77bcf86cd799439011',
      habits: [{ id: 'h1', name: 'Meditate', emoji: '🧘', days: [0, 1, 2, 3, 4], created: '2026-12-09' }],
      log: { '2026-12-09': ['h1'] }
    });

    assert.strictEqual(doc.habits.length, 1);
    assert.strictEqual(doc.habits[0].name, 'Meditate');
    assert.deepStrictEqual(doc.log.get('2026-12-09'), ['h1']);
  });
});
