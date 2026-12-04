// Plan model: which steps a day has and when each step counts as done.
// `plan` is window.STUDY_VOLUME ({id, days:[...]}) from study-days-data.js.
import { addDays, diffDays, today as todayIso } from './dates.js';

export const pKey = (src, id) => `${src}:${id}`;
export const DEFAULT_BLOCKS = { read: 90, solve: 60, recall: 30 };

export function dayProblems(d) {
  return (d.problems || d.redo || []).map(([src, id, name, idea]) => ({ src, id, name, idea, key: pKey(src, id) }));
}

export function steps(d, blocks = DEFAULT_BLOCKS) {
  const P = dayProblems(d);
  const solveKeys = P.map(p => 'p:' + p.key).concat(d.exercises ? ['i:ex'] : [], d.extra ? ['i:extra'] : []);
  const recallKeys = (d.recall || []).map((_, i) => 'q:' + i).concat(d.spaced ? ['i:sp'] : [], d.kind === 'lesson' ? ['i:close'] : []);
  if (d.kind === 'lesson') return [
    { id: 'learn', icon: 'read', label: 'افهم', min: blocks.read, keys: ['read'] },
    { id: 'solve', icon: 'solve', label: 'طبّق', min: blocks.solve, keys: solveKeys },
    { id: 'recall', icon: 'recall', label: 'استرجع', min: blocks.recall, keys: recallKeys },
  ];
  if (d.kind === 'study') return [
    { id: 'read', icon: 'read', label: 'قراءة', min: blocks.read, keys: ['read'] },
    { id: 'solve', icon: 'solve', label: 'مسائل', min: blocks.solve, keys: solveKeys },
    { id: 'recall', icon: 'recall', label: 'مراجعة', min: blocks.recall, keys: recallKeys }];
  if (d.kind === 'practice') return [
    { id: 'solve', icon: 'solve', label: 'مسائل', min: blocks.read + blocks.solve, keys: solveKeys },
    { id: 'recall', icon: 'recall', label: 'مراجعة', min: blocks.recall, keys: recallKeys }];
  if (d.kind === 'project') return [
    { id: 'build', icon: 'build', label: 'المشروع', min: blocks.read + blocks.solve, keys: (d.project || []).map((_, i) => 'i:pj' + i) },
    { id: 'recall', icon: 'recall', label: 'مراجعة', min: blocks.recall, keys: recallKeys }];
  const review = [
    { id: 'solve', icon: 'redo', label: 'حل تاني', min: blocks.solve, keys: solveKeys },
    { id: 'recall', icon: 'recall', label: 'مراجعة', min: blocks.recall, keys: recallKeys.concat((d.checklist || []).map((_, i) => 'i:ck' + i)) },
    { id: 'video', icon: 'video', label: 'الفيديو', min: blocks.read, keys: ['i:video'] }];
  return d.videoOptional ? review.filter(s => s.id !== 'video') : review;
}

export function keyDone(dayState, k) {
  const s = dayState;
  if (!s) return false;
  if (k === 'read') return Boolean(s.read?.done);
  if (k.startsWith('p:')) return Boolean(s.problems?.[k.slice(2)]?.level);
  if (k.startsWith('q:')) return Boolean(s.recall?.[k.slice(2)]?.grade);
  if (k.startsWith('i:')) return Boolean(s.items?.[k.slice(2)]);
  return false;
}

export const stepDone = (d, ds, st) => st.keys.length > 0 && st.keys.every(k => keyDone(ds, k));
export const stepProgress = (d, ds, st) => [st.keys.filter(k => keyDone(ds, k)).length, st.keys.length];
export const dayDone = (d, ds, blocks) => steps(d, blocks).every(st => stepDone(d, ds, st));
export function dayProgress(d, ds, blocks) {
  return steps(d, blocks).reduce((a, st) => { const [x, y] = stepProgress(d, ds, st); return [a[0] + x, a[1] + y]; }, [0, 0]);
}

export const plannedDate = (start, n) => addDays(start, n - 1);
export const planSpan = plan => Math.ceil(Math.max(...plan.days.map(d => d.day)) / 7) * 7;
export function currentDay(plan, state) {
  return plan.days.find(d => !dayDone(d, state.days?.[d.day], state.settings?.blocks)) || null;
}

/**
 * Adaptive calendar. `plannedDate` is the original, start-based plan; `schedule` is what
 * actually happens: finished days keep the date they were done, the current day (first not
 * done) lands on `today` (or the next study date once a day was already finished today and the
 * user did not choose to start early), and everything after follows consecutively, rest slots
 * (missing day numbers) included, so the plan order and weekly rhythm survive any pause.
 *
 * Returns { dates: {n: 'YYYY-MM-DD'} for n in 1..planSpan, current, currentDate, finish,
 * originalFinish, shifted (days finish moved vs the original plan), gap, lastActive }.
 * `gap` = whole calendar days since the last activity when > 1, else 0.
 */
export function schedule(plan, state, today = todayIso()) {
  if (plan.version >= 2 || state.settings?.weekdays) return weekdaySchedule(plan, state, today);
  const start = state.settings?.start, blocks = state.settings?.blocks;
  const span = planSpan(plan), nums = new Set(plan.days.map(d => d.day));
  const lastNum = Math.max(...nums), done = new Set();
  for (const d of plan.days) if (dayDone(d, state.days?.[d.day], blocks)) done.add(d.day);
  const planned = n => (start ? plannedDate(start, n) : today);
  const doneDate = n => state.days?.[n]?.doneAt || planned(n);
  const cur = plan.days.find(d => !done.has(d.day))?.day ?? null;

  let lastActive = null;
  const seen = k => { if (k <= today && (!lastActive || k > lastActive)) lastActive = k; };
  for (const k of Object.keys(state.activity || {})) seen(k);
  for (const n of done) seen(doneDate(n));
  const gap = lastActive && diffDays(lastActive, today) > 1 ? diffDays(lastActive, today) : 0;

  const dates = {};
  let currentDate = null, prevDone = null;
  if (cur !== null) {
    const doneToday = [...done].some(n => doneDate(n) === today);
    const early = state.settings?.early === cur;
    let base = today;
    if (!lastActive && !done.size && start && start > today) base = start; // fresh plan that has not begun
    else if (doneToday && !early) {
      // Keep the rhythm: tomorrow at the earliest, later if rest slots sit between the two days.
      const before = [...done].filter(n => n < cur && doneDate(n) === today).sort((a, b) => b - a)[0];
      base = addDays(today, before ? Math.max(1, cur - before) : 1);
    }
    currentDate = base;
  }
  let chain = null;
  for (let n = 1; n <= span; n++) {
    if (cur === null || n < cur) { dates[n] = nums.has(n) && done.has(n) ? doneDate(n) : null; continue; }
    if (n === cur) { dates[n] = chain = currentDate; continue; }
    if (done.has(n)) { dates[n] = doneDate(n); continue; }
    dates[n] = chain = addDays(chain, 1);
  }
  // Rest slots before the current day sit right after the day before them.
  for (let n = 1; n <= span; n++) if (dates[n] === null) dates[n] = n === 1 ? planned(1) : addDays(dates[n - 1], 1);

  const finish = dates[lastNum], originalFinish = start ? plannedDate(start, lastNum) : finish;
  return { dates, current: cur, currentDate, finish, originalFinish, shifted: diffDays(originalFinish, finish), gap, lastActive };
}

export const DEFAULT_WEEKDAYS = [0, 1, 2, 3, 4];
export function studyWeekdays(settings = {}) {
  const valid = [...new Set(settings.weekdays || DEFAULT_WEEKDAYS)].filter(n => Number.isInteger(n) && n >= 0 && n <= 6);
  return valid.length ? valid : DEFAULT_WEEKDAYS;
}
export const isStudyDate = (date, weekdays) => weekdays.includes(new Date(date + 'T12:00:00Z').getUTCDay());
export function nextStudyDate(date, weekdays) {
  let out = date;
  while (!isStudyDate(out, weekdays)) out = addDays(out, 1);
  return out;
}

/** Calendar dates are projections, never evidence. Completed history is immutable on reschedule. */
export function weekdaySchedule(plan, state, now = todayIso()) {
  const weekdays = studyWeekdays(state.settings), dates = {}, done = new Map();
  const start = state.settings?.start || now;
  const initial = nextStudyDate(start, weekdays);
  let original = initial;
  plan.days.forEach(d => { if (dayDone(d, state.days?.[d.day], state.settings?.blocks)) done.set(d.day, state.days[d.day].doneAt || original); original = nextStudyDate(addDays(original, 1), weekdays); });
  const cur = plan.days.find(d => !done.has(d.day));
  const activity = [...Object.keys(state.activity || {}), ...done.values()].filter(d => d <= now).sort();
  const lastActive = activity.at(-1) || null;
  let chain = nextStudyDate(start > now ? start : now, weekdays);
  if ([...done.values()].includes(now) && state.settings?.early !== cur?.day) chain = nextStudyDate(addDays(now, 1), weekdays);
  if (state.settings?.early === cur?.day) chain = now;
  for (const d of plan.days) {
    if (done.has(d.day)) dates[d.day] = done.get(d.day);
    else { dates[d.day] = chain; chain = nextStudyDate(addDays(chain, 1), weekdays); }
  }
  const finish = Object.values(dates).sort().at(-1) || now;
  const originalFinish = (() => { let x = initial; for (let i = 1; i < plan.days.length; i++) x = nextStudyDate(addDays(x, 1), weekdays); return x; })();
  return { dates, current: cur?.day ?? null, currentDate: cur ? dates[cur.day] : null, finish, originalFinish, shifted: diffDays(originalFinish, finish), gap: lastActive && diffDays(lastActive, now) > 1 ? diffDays(lastActive, now) : 0, lastActive };
}
