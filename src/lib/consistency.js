/**
 * @typedef {{ workout_date: string; status: string }} ConsistencyLog
 * @typedef {{ day_of_week: number; is_rest_day: boolean }} ConsistencyScheduleDay
 * @typedef {{ streak: number; completedThisWeek: number; plannedThisWeek: number }} ConsistencyStats
 */

/** @param {Date} date */
function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Counts consecutive completed planned sessions, not calendar days.
 * Scheduled rest days are neutral and never break the streak.
 * @param {ConsistencyLog[]} logs
 * @param {ConsistencyScheduleDay[]} schedule
 * @param {Date} [today]
 * @returns {ConsistencyStats}
 */
function getConsistencyStats(logs, schedule, today = new Date()) {
  const trainingDays = new Set(
    schedule
      .filter(day => !day.is_rest_day && Number.isInteger(day.day_of_week))
      .map(day => day.day_of_week),
  );

  if (trainingDays.size === 0) {
    return { streak: 0, completedThisWeek: 0, plannedThisWeek: 0 };
  }

  const completedDates = new Set(
    logs
      .filter(log => log.status === 'completed' && log.workout_date)
      .map(log => String(log.workout_date).slice(0, 10)),
  );

  const currentDay = new Date(today);
  currentDay.setHours(0, 0, 0, 0);

  const weekStart = new Date(currentDay);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());

  let completedThisWeek = 0;
  let plannedThisWeek = 0;

  for (let offset = 0; offset <= currentDay.getDay(); offset += 1) {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + offset);
    if (!trainingDays.has(date.getDay())) continue;

    plannedThisWeek += 1;
    if (completedDates.has(localDateKey(date))) completedThisWeek += 1;
  }

  const cursor = new Date(currentDay);
  if (
    trainingDays.has(cursor.getDay()) &&
    !completedDates.has(localDateKey(cursor))
  ) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  for (let checked = 0; checked < 120; checked += 1) {
    if (trainingDays.has(cursor.getDay())) {
      if (!completedDates.has(localDateKey(cursor))) break;
      streak += 1;
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  return { streak, completedThisWeek, plannedThisWeek };
}

module.exports = { getConsistencyStats };
