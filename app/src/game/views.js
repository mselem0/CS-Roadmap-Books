// View-models and small state mutators extracted from the screens. Everything here is pure:
// no DOM, no store singleton, no window globals (the plan is always passed in), so it is unit-testable.
// Mutators take the state object `st` and are meant to run inside `update(...)` / `act(...)`.
import { currentDay, dayDone, dayProgress, steps, schedule, studyWeekdays, isStudyDate, dayProblems } from './plan.js';
import { stageProgress } from '../data/plan.js';
import { addDays, today as todayIso } from './dates.js';
import { problemSummary, solvedBetween, reviewQueue, safeSubmission, practiceGoal, currentStage, weeklyTarget, practiceGates, suggestNext, mockThisWeek } from './practice.js';
import { initCard, review, gradeFor, cardFromLegacy } from './fsrs-core.js';
import { clearDayProgress, clearProgress, restoreProgress } from '../sync/store.js';

const stamp = (o, now) => { if (o) o.u = now; return o; };
const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);

/* ------------------------------------------------------------------ Today */

/**
 * Consecutive study days with recorded activity, ending today. Rest days (not one of the study
 * weekdays) are skipped without breaking the run, and a study day that has no activity yet today
 * doesn't break it either (the day is still in progress).
 */
export function streakDays(state, now = todayIso()) {
  const weekdays = studyWeekdays(state.settings), activity = state.activity || {};
  let n = 0, d = now;
  for (let i = 0; i < 400; i++, d = addDays(d, -1)) {
    if (activity[d] > 0 || (state.days && hasDoneStamp(state, d))) { n++; continue; }
    if (!isStudyDate(d, weekdays)) continue;
    if (d === now) continue;
    break;
  }
  return n;
}
const hasDoneStamp = (state, date) => Object.values(state.days || {}).some(x => x?.doneAt === date);

/** Everything the Today screen shows, from the plan + state. */
export function todaySummary(plan, state, now = todayIso()) {
  const blocksCfg = state.settings?.blocks;
  const S = schedule(plan, state, now);
  const cur = currentDay(plan, state);
  const stages = stageProgress(plan, state, dayDone);
  const stage = stages.find(s => !s.passed) || stages.at(-1);
  const [doneTasks, totalTasks] = cur ? dayProgress(cur, state.days?.[cur.day], blocksCfg) : [0, 0];
  const next = cur ? plan.days[plan.days.indexOf(cur) + 1] || null : null;
  const weekFrom = addDays(now, -6);
  const minutes = Object.entries(state.activity || {}).filter(([d]) => d >= weekFrom && d <= now).reduce((n, [, m]) => n + m, 0);
  const doneToday = plan.days.filter(d => state.days?.[d.day]?.doneAt === now && dayDone(d, state.days[d.day], blocksCfg));
  const problems = problemSummary(state);
  const mastered = problems.filter(p => p.mastered).length;
  const gatePending = Boolean(stage) && stage.completed === stage.days.length && !stage.passed;
  const blocks = cur ? steps(cur, blocksCfg) : [];
  const stepRows = blocks.map(b => {
    const [done, total] = [b.keys.filter(k => keyDoneIn(state.days?.[cur.day], k)).length, b.keys.length];
    return { id: b.id, icon: b.icon, label: b.label, min: b.min, done, total, complete: total > 0 && done === total };
  });
  const totalMinutes = sum(blocks, b => b.min);
  const completedSessions = plan.days.filter(d => dayDone(d, state.days?.[d.day], blocksCfg)).length;
  const passedStages = stages.filter(s => s.passed).length;
  const queue = reviewQueue(state, now);
  return {
    now, schedule: S, dates: S.dates, cur, stage, stages, next, nextDate: next ? S.dates[next.day] : null,
    doneTasks, totalTasks, taskFraction: totalTasks ? doneTasks / totalTasks : 0,
    steps: stepRows, totalMinutes, gatePending, started: doneTasks > 0,
    minutes, weekSolved: solvedBetween(state, weekFrom, now), mastered,
    todayMinutes: state.activity?.[now] || 0, doneToday,
    streak: streakDays(state, now), reviewDue: queue.length,
    completedSessions, remainingSessions: plan.days.length - completedSessions,
    passedStages, remainingStages: stages.length - passedStages,
    sessionPercent: plan.days.length ? Math.round(completedSessions / plan.days.length * 100) : 0,
  };
}
const keyDoneIn = (ds, k) => {
  if (!ds) return false;
  if (k === 'read') return Boolean(ds.read?.done);
  if (k.startsWith('p:')) return Boolean(ds.problems?.[k.slice(2)]?.level);
  if (k.startsWith('q:')) return Boolean(ds.recall?.[k.slice(2)]?.grade);
  if (k.startsWith('i:')) return Boolean(ds.items?.[k.slice(2)]);
  return false;
};

/* ------------------------------------------------------------------- Plan */

/** Edit (and stamp) a stage's mastery-gate assessment record: `fn(record)`. */
export function editAssessment(st, stageId, fn, now = Date.now()) {
  st.assessments ||= {};
  const x = st.assessments[stageId] ||= { checks: {}, version: 2 };
  fn(x); stamp(x, now);
  return x;
}


export const PLAN_PAGE_SIZE = 8;
export const searchText = value => String(value ?? '').toLocaleLowerCase();

/**
 * Plan screen model: stage selection, search across lessons + sources, status filter,
 * pagination and the week window. `opts`: { stageId, filter, status, page, weekOffset, now }.
 */
export function planView(plan, state, opts = {}) {
  const { stageId, filter = '', status = 'all', page = 0, weekOffset = 0, now = todayIso() } = opts;
  const blocks = state.settings?.blocks;
  const done = d => dayDone(d, state.days?.[d.day], blocks);
  const S = schedule(plan, state, now), dates = S.dates;
  const current = currentDay(plan, state);
  const stages = stageProgress(plan, state, dayDone);
  const selectedId = stages.some(s => s.id === stageId) ? stageId : (current?.stageId || stages[0]?.id);
  const stage = stages.find(s => s.id === selectedId) || stages[0];
  const total = plan.days.length, completed = plan.days.filter(done).length;
  const selectedOptional = plan.optionalDays.filter(d => d.stageId === stage.id);
  const focusDay = current || plan.days.find(d => !done(d)) || plan.days.at(-1);
  const focusDone = Boolean(focusDay) && done(focusDay);

  const query = searchText(filter.trim());
  const stageTitle = id => plan.curriculum.stages.find(s => s.id === id)?.title;
  const resourceText = day => (day.lesson?.resources || []).map(r => `${r.title} ${r.why}`).join(' ');
  const lessonMatches = (day, title = '') => searchText([day.title, day.lesson?.learn, day.lesson?.focus, day.lesson?.apply, resourceText(day), title].join(' ')).includes(query);
  const allDays = [...plan.days.map(day => ({ ...day, optional: false })), ...plan.optionalDays.map(day => ({ ...day, optional: true }))];
  const searchResults = query ? allDays.filter(day => lessonMatches(day, stageTitle(day.stageId))) : [];
  const sourceMatches = query ? stages.flatMap(s => s.sources.filter(source => searchText([source.title, source.scope, source.why, source.skip, s.title].join(' ')).includes(query)).map(source => ({ stage: s, source }))) : [];
  const combinedResults = [
    ...searchResults.map(day => ({ type: 'lesson', day, stage: stages.find(s => s.id === day.stageId) })),
    ...sourceMatches.map(match => ({ type: 'source', ...match })),
  ];
  const searchPageCount = Math.ceil(combinedResults.length / PLAN_PAGE_SIZE);
  const searchPageResults = combinedResults.slice(page * PLAN_PAGE_SIZE, (page + 1) * PLAN_PAGE_SIZE);
  const visibleDays = stage.days.filter(day => status === 'all' || (status === 'completed' ? done(day) : !done(day)));
  const pageCount = Math.ceil(visibleDays.length / PLAN_PAGE_SIZE);
  const pageDays = visibleDays.slice(page * PLAN_PAGE_SIZE, (page + 1) * PLAN_PAGE_SIZE);

  const weekStart = addDays(now, -new Date(now + 'T12:00:00').getDay() + weekOffset * 7);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return {
    now, dates, current, stages, stage, total, completed, passedStages: stages.filter(s => s.passed).length,
    selectedOptional, focusDay, focusDone, query, searchResults, sourceMatches, combinedResults,
    searchPageCount, searchPageResults, visibleDays, pageCount, pageDays, weekDates,
    weekDays: weekDates.map(date => ({ date, isToday: date === now, days: plan.days.filter(d => dates[d.day] === date) })),
  };
}

const problemUrl = (src, id) => src === 'lc' ? `https://leetcode.com/problems/${id}/` : `https://codeforces.com/problemset/problem/${id.slice(0, -1)}/${id.slice(-1)}`;

/** One stage's sessions grouped by study week, with per-session done/progress/date. `status`: all | remaining | completed. */
export function stageSessions(plan, state, { stageId, status = 'all', now = todayIso() } = {}) {
  const blocks = state.settings?.blocks, S = schedule(plan, state, now), current = currentDay(plan, state);
  const stages = stageProgress(plan, state, dayDone);
  const stage = stages.find(s => s.id === stageId);
  if (!stage) return null;
  const rows = stage.days.map(day => {
    const ds = state.days?.[day.day], done = dayDone(day, ds, blocks), [a, b] = dayProgress(day, ds, blocks);
    return { day, done, progress: [a, b], date: S.dates[day.day] || null, current: current?.id === day.id };
  });
  const shown = rows.filter(r => status === 'all' || (status === 'completed' ? r.done : !r.done));
  const groups = [];
  for (const r of shown) {
    const week = r.day.week || 0;
    let g = groups.at(-1);
    if (!g || g.week !== week) groups.push(g = { week, from: r.date, to: r.date, rows: [] });
    g.rows.push(r); if (r.date) { if (!g.from || r.date < g.from) g.from = r.date; if (!g.to || r.date > g.to) g.to = r.date; }
  }
  const optional = plan.optionalDays.filter(d => d.stageId === stage.id).map(day => ({ day, done: dayDone(day, state.days?.[day.day], blocks) }));
  return { stage, stageIndex: stages.indexOf(stage), stageCount: stages.length, groups, total: rows.length, shown: shown.length, optional, current };
}

/** Everything a session preview shows: goal, learn/apply/recall/evidence, resources, problems, date and neighbours. */
export function sessionInfo(plan, state, dayId, now = todayIso()) {
  const all = [...plan.days, ...plan.optionalDays];
  const day = all.find(d => d.id === dayId || String(d.day) === String(dayId));
  if (!day) return null;
  const blocks = state.settings?.blocks, ds = state.days?.[day.day], l = day.lesson || {};
  const S = schedule(plan, state, now);
  const optional = plan.optionalDays.includes(day);
  const idx = plan.days.indexOf(day);
  const read = (day.read || []).map(r => ({ title: `${plan.books?.[r.book] || r.book} · ص ${r.from}–${r.to}`, why: [r.start, r.stop].filter(Boolean).join(' ← '), minutes: 0 }));
  const focus = Array.isArray(day.focus) ? day.focus : [];
  const [a, b] = dayProgress(day, ds, blocks);
  return {
    day, id: day.id, stage: plan.curriculum.stages.find(s => s.id === day.stageId), optional,
    goal: l.goal || '', learn: l.learn || '', apply: l.apply || day.extra || '', evidence: l.evidence || '',
    focus, recall: (day.recall || []).filter(Boolean), resources: [...(l.resources || []), ...read],
    problems: dayProblems(day).map(p => ({ ...p, url: problemUrl(p.src, p.id) })),
    date: S.dates[day.day] || null, done: dayDone(day, ds, blocks), progress: [a, b],
    prev: !optional && idx > 0 ? plan.days[idx - 1] : null, next: !optional && idx >= 0 ? plan.days[idx + 1] || null : null,
  };
}

/** Search results grouped by stage: [{ stage, lessons: [day], sources: [source] }]. */
export function searchPlan(plan, state, query, now = todayIso()) {
  const v = planView(plan, state, { filter: query, now }), groups = [];
  for (const r of v.combinedResults) {
    let g = groups.find(x => x.stage.id === r.stage.id);
    if (!g) groups.push(g = { stage: r.stage, lessons: [], sources: [] });
    if (r.type === 'lesson') g.lessons.push(r.day); else g.sources.push(r.source);
  }
  return { query: v.query, groups, count: v.combinedResults.length, dates: v.dates };
}

/* --------------------------------------------------------------- Practice */

/**
 * Everything the Practice screen and the Today tiles need, in one place. `plan` is optional so
 * the totals work without a curriculum; with it the goal, stage rules and suggestion are derived.
 */
export function practiceInfo(state, t = todayIso(), plan = null) {
  const problems = problemSummary(state), from = addDays(t, -6);
  const stage = plan ? currentStage(plan, state) : null;
  const gates = plan && stage ? practiceGates(plan, stage.id) : null;
  return {
    t, solved: problems.filter(p => p.solved).length,
    independent: problems.filter(p => p.independent).length,
    mastered: problems.filter(p => p.mastered).length,
    queue: reviewQueue(state, t),
    goal: plan ? practiceGoal(plan) : null,
    stage: stage ? { id: stage.id, title: stage.title } : null,
    weekSolved: solvedBetween(state, from, t),
    weekTarget: stage ? weeklyTarget(stage.id) : 0,
    targetFrom: gates?.target.from || '',
    mocks: gates ? { ...gates.mocks, doneThisWeek: Boolean(mockThisWeek(state, from, t)) } : { open: true, from: '', doneThisWeek: false },
    behavioral: gates?.behavioral || { open: true, from: '' },
    next: plan ? suggestNext(plan, state) : null,
  };
}

/* ------------------------------------------------------ Settings / account */

/** Mutate settings and stamp them so the change wins the sync merge. */
export function applySetting(st, fn, now = Date.now()) { fn(st.settings); stamp(st.settings, now); }
export const THEMES = ['system', 'light', 'dark'];
export const blocksValid = b => Object.values(b).every(x => x >= 5 && x <= 240);
export function setBlocks(st, nb, now = Date.now()) {
  if (!blocksValid(nb)) return false;
  applySetting(st, s => { s.blocks = { read: +nb.read, solve: +nb.solve, recall: +nb.recall }; }, now);
  return true;
}
export function setWeekdays(st, days, now = Date.now()) {
  if (days.length !== 5) return false;
  applySetting(st, s => { s.weekdays = [...days]; }, now);
  return true;
}
export function toggleWeekday(days, n) { return days.includes(n) ? days.filter(d => d !== n) : [...days, n]; }
export function setTheme(st, theme, now = Date.now()) { if (THEMES.includes(theme)) applySetting(st, s => { s.theme = theme; }, now); }
export function setMuted(st, muted, now = Date.now()) { applySetting(st, s => { s.muted = Boolean(muted); }, now); }
export function setStart(st, date, now = Date.now()) { if (date) applySetting(st, s => { s.start = date; }, now); }

/** The effective colour scheme for a theme setting. */
export const effectiveTheme = (theme, prefersDark) => (theme === 'dark' || (theme !== 'light' && prefersDark) ? 'dark' : 'light');

/** Days that have recorded evidence (what "clear day" can act on). */
export function recordedDays(plan, state) {
  return plan.days.filter(day => {
    const d = state.days?.[day.day];
    return d && (d.read?.done || d.doneAt || d.quiz || Object.values(d.items || {}).some(Boolean)
      || Object.values(d.problems || {}).some(p => p.level)
      || Object.values(d.recall || {}).some(r => r.grade));
  });
}
/** Clear one day's evidence and the stage-gate ticks that may have depended on it. */
export function clearDay(st, day, now = Date.now()) {
  clearDayProgress(st, day.day, now);
  const old = st.assessments?.[day.stageId];
  if (old) st.assessments[day.stageId] = { ...old, checks: {}, u: now };
}
export const resetAllProgress = (st, now = Date.now()) => clearProgress(st, now);

/** Backup files are accepted only for these shapes. Throws an Error with a user-facing message. */
export function validateBackup(data, size = 0) {
  if (size > 10_000_000) throw Error('ملف كبير جدًا.');
  if (!data || ![5, 6].includes(data.version) || !data.days || !data.settings || typeof data.days !== 'object' || Array.isArray(data.days)) throw Error('صيغة النسخة غير مدعومة.');
  return data;
}
export const restoreBackup = (st, data, now = Date.now()) => restoreProgress(st, data, now);

/* ------------------------------------------------ Study: focus + problems */

const blankDay = () => ({ items: {}, read: {}, problems: {}, recall: {} });

/** Tick/untick a focus item (key "f<i>") on a day's checklist. */
export function toggleFocusItem(st, dayNum, key, now = Date.now()) {
  const d = st.days[dayNum] ||= blankDay();
  d.items ||= {};
  if (d.items[key]) delete d.items[key]; else d.items[key] = 'focus';
  stamp(d, now);
}

/** Start the clock on a plan problem. */
export function startProblem(st, dayNum, p, now = Date.now()) {
  const d = st.days[dayNum] ||= blankDay();
  d.problems ||= {};
  d.problems[p.key] = { ...(d.problems[p.key] || {}), startedAt: now };
  stamp(d, now);
}

/** Record an attempt result (level: solo | hint | solution | fail) and schedule its next review with FSRS-5. */
export function finishProblem(st, dayNum, p, level, evidence = {}, { now = Date.now(), date = todayIso(), id } = {}) {
  const d = st.days[dayNum], q = d.problems[p.key];
  const { accepted = false, aiHelp = false, submission = '', complexity = '' } = evidence;
  const minutes = q.startedAt ? Math.max(1, Math.round((now - q.startedAt) / 60000)) : null;
  const attempt = {
    id: id || globalThis.crypto?.randomUUID?.() || `${now}-${Math.random().toString(36).slice(2)}`,
    at: date, result: level, accepted: Boolean(accepted && level !== 'fail'), aiHelp: Boolean(aiHelp),
    minutes, time: minutes, complexity: complexity.trim(), submission: safeSubmission(submission),
  };
  q.attempts = [...(q.attempts || []), attempt];
  q.result = level; q.accepted = attempt.accepted; q.aiHelp = attempt.aiHelp; q.minutes = minutes; q.complexity = attempt.complexity; q.submission = attempt.submission;
  if (attempt.accepted) { q.level = level; q.at = date; }
  else { delete q.level; q.at = date; }
  delete q.startedAt;
  const prev = st.retry[p.key], open = prev && !prev.cleared && !prev.deleted;
  const card = review(open ? prev.card || (prev.due ? cardFromLegacy(prev) : initCard(date)) : initCard(date), gradeFor(level, { accepted: attempt.accepted, aiHelp: attempt.aiHelp, minutes }), date);
  st.retry[p.key] = { src: p.src, id: p.id, name: p.name, level, due: card.due, card, attempts: prev?.attempts || [], u: now };
  stamp(d, now);
  return attempt;
}

/** Abandon a running attempt / un-record the level (attempt history is kept). */
export function resetProblem(st, dayNum, key, now = Date.now()) {
  const d = st.days[dayNum], q = d?.problems?.[key];
  if (!q) return;
  delete q.startedAt; delete q.level; q.u = now; stamp(d, now);
}
