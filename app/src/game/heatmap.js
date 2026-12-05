// Pure study heatmap: a GitHub-style grid of weeks (columns) x 7 weekday rows (Sunday first),
// ending with the week that contains `now`. Reads the same activity/doneAt/streak data as the game.
import { addDays, today as todayIso } from './dates.js';
import { studyWeekdays, isStudyDate } from './plan.js';
import { streakFor } from './engine.js';

export const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthName = date => AR_MONTHS[+date.slice(5, 7) - 1];
const dow = date => new Date(date + 'T12:00:00Z').getUTCDay();

/** Minutes -> intensity 0..4 (0 = nothing; an active day with no logged minutes is still level 1). */
export const heatLevel = (minutes, active) => (!active ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : minutes < 120 ? 3 : 4);

/** Accessible Arabic description of one cell (Latin digits). */
export function cellLabel(c) {
  const [, , d] = c.date.split('-');
  const what = c.minutes > 0 ? `${c.minutes} دقيقة مذاكرة` : c.active ? 'نشاط بدون وقت مسجّل' : c.frozen ? 'يوم محمي بـ ❄️' : c.rest ? 'يوم راحة' : 'بدون مذاكرة';
  return `${+d} ${monthName(c.date)}: ${what}${c.frozen && (c.minutes > 0 || c.active) ? ' · ❄️' : ''}`;
}

export function heatmap(state, now = todayIso(), weeks = 53) {
  const act = state.activity || {}, weekdays = studyWeekdays(state.settings);
  const stamped = new Set(Object.values(state.days || {}).map(x => x?.doneAt).filter(Boolean));
  const frozen = new Set(streakFor(state, now).used);
  const first = addDays(now, -dow(now) - 7 * (weeks - 1));
  const cols = [], months = [];
  let activeDays = 0, totalMinutes = 0, prevMonth = null;
  for (let c = 0; c < weeks; c++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const date = addDays(first, 7 * c + r), future = date > now;
      const minutes = future ? 0 : act[date] || 0, active = !future && (date in act || stamped.has(date));
      if (active) activeDays++;
      totalMinutes += minutes;
      col.push({ date, col: c, row: r, minutes, active, level: heatLevel(minutes, active), rest: !isStudyDate(date, weekdays), frozen: frozen.has(date), future, today: date === now });
    }
    cols.push(col);
    for (const cell of col) {
      const m = cell.date.slice(0, 7);
      if (m !== prevMonth && !cell.future) { months.push({ col: c, name: monthName(cell.date), month: m }); prevMonth = m; }
    }
  }
  // A month is labelled at the column where it first appears. Walk backwards so the current month always
  // keeps its label and an older one that would crowd it (< 3 columns) is dropped.
  const labelled = [];
  for (const m of [...months].reverse()) if (!labelled.length || labelled[0].col - m.col >= 3) labelled.unshift(m);
  return { weeks: cols, months: labelled, activeDays, totalMinutes, current: { month: now.slice(0, 7), name: monthName(now) } };
}
