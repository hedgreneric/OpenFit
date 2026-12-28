// Streak + weekly numbers. Pure functions: dates are YYYY-MM-DD strings.

const toUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (iso, n) => new Date(toUTC(iso) + n * 864e5).toISOString().slice(0, 10);
export const weekdayIndex = (iso) => (new Date(toUTC(iso)).getUTCDay() + 6) % 7; // Monday = 0

// Consecutive workout days, counting back from today.
//   sessions:   finished workouts, any order: [{ date }]
//   isWorkoutDay(date, session): was a workout planned that date? `session` is
//               the last workout done before it, so past gaps can be judged by
//               the routine being followed at the time.
// Rest days neither add to nor break the streak; a missed workout day ends it.
// Today only counts once it's done, and never breaks the streak.
export function countStreak(sessions, today, isWorkoutDay) {
  const byDate = new Map();
  for (const s of sessions) if (s.date <= today && !byDate.has(s.date)) byDate.set(s.date, s);
  const dates = [...byDate.keys()].sort().reverse();
  let count = 0;
  let later = today;
  for (const date of dates) {
    for (let d = addDays(date, 1); d < later; d = addDays(d, 1)) {
      if (isWorkoutDay(d, byDate.get(date))) return count;
    }
    count++;
    later = date;
  }
  return count;
}
