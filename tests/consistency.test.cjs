const test = require('node:test');
const assert = require('node:assert/strict');
const { getConsistencyStats } = require('../src/lib/consistency.js');

const schedule = [
  { day_of_week: 0, is_rest_day: false }, // Sunday
  { day_of_week: 1, is_rest_day: true },
  { day_of_week: 2, is_rest_day: false }, // Tuesday
  { day_of_week: 3, is_rest_day: true },
  { day_of_week: 4, is_rest_day: false }, // Thursday
  { day_of_week: 5, is_rest_day: true },
  { day_of_week: 6, is_rest_day: true },
];

test('consistency streak counts completed planned sessions and ignores rest days', () => {
  const stats = getConsistencyStats([
    { workout_date: '2026-12-06', status: 'completed' },
    { workout_date: '2026-12-08', status: 'completed' },
    { workout_date: '2026-12-10', status: 'completed' },
  ], schedule, new Date(2026, 11, 11));

  assert.deepEqual(stats, { streak: 3, completedThisWeek: 3, plannedThisWeek: 3 });
});

test('a missed planned session breaks the streak but a later completed session starts a new one', () => {
  const stats = getConsistencyStats([
    { workout_date: '2026-12-06', status: 'completed' },
    { workout_date: '2026-12-10', status: 'completed' },
  ], schedule, new Date(2026, 11, 11));

  assert.deepEqual(stats, { streak: 1, completedThisWeek: 2, plannedThisWeek: 3 });
});

test('an unfinished scheduled session today does not prematurely break the streak', () => {
  const fridaySchedule = schedule.map(day => day.day_of_week === 5
    ? { ...day, is_rest_day: false }
    : day);
  const stats = getConsistencyStats([
    { workout_date: '2026-12-06', status: 'completed' },
    { workout_date: '2026-12-08', status: 'completed' },
    { workout_date: '2026-12-10', status: 'completed' },
  ], fridaySchedule, new Date(2026, 11, 11));

  assert.equal(stats.streak, 3);
  assert.equal(stats.plannedThisWeek, 4);
});

test('in-progress logs do not count as completed sessions', () => {
  const stats = getConsistencyStats([
    { workout_date: '2026-12-10', status: 'in_progress' },
  ], schedule, new Date(2026, 11, 11));

  assert.equal(stats.streak, 0);
  assert.equal(stats.completedThisWeek, 0);
});

test('an unconfigured schedule returns zero rather than inventing a streak', () => {
  assert.deepEqual(
    getConsistencyStats([{ workout_date: '2026-12-10', status: 'completed' }], [], new Date(2026, 11, 11)),
    { streak: 0, completedThisWeek: 0, plannedThisWeek: 0 },
  );
});
