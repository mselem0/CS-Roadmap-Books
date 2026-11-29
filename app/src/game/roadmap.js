// Whole-plan roadmap: phases -> units (chapters) -> days, with status/percent/dates/minutes/problem counts,
// plus a dated activity timeline. Pure: takes the plan, PLAN_PHASES, the progress state and today's date.
import { dayDone, dayProgress, dayProblems } from './plan.js';
import { schedule } from './plan.js';
import { addDays, parse } from './dates.js';

export const FUTURE_NOTE = 'هيتفصّل لما نوصل للمرحلة دي';
/** [startPage, chapter] of Lafore's chapters in the Vol 1 source. */
export const LAFORE_CHAPTERS = [[55, 2], [101, 3], [157, 4], [187, 5], [241, 6], [289, 7], [345, 8], [397, 9], [455, 10], [529, 11], [707, 14], [751, 15]];

const noProblems = () => ({ solo: 0, hint: 0, solution: 0, total: 0 });
const addP = (a, b) => { for (const k of ['solo', 'hint', 'solution', 'total']) a[k] += b[k]; return a; };
const pct = n => Math.round(n);
const maxDate = (a, b) => (!a || (b && b > a) ? b : a);
const minDate = (a, b) => (!a || (b && b < a) ? b : a);

export function laforeChapter(page) {
  let ch = LAFORE_CHAPTERS[0][1];
  for (const [p, c] of LAFORE_CHAPTERS) if (page >= p) ch = c;
  return ch;
}

/** Which unit a plan day belongs to: [key, title]. */
function unitKey(d) {
  if (d.kind === 'review') return ['review' + d.week, `مراجعة الأسبوع ${d.week}`];
  if (d.kind === 'practice') return ['practice' + d.day, 'يوم مسائل'];
  if (d.kind === 'project') return ['project', 'المشروع'];
  const r = d.read?.[0];
  if (r?.book === 'modern') return ['modern', 'Modern C++'];
  if (r) { const c = laforeChapter(r.from); return ['lafore' + c, `Lafore ف${c}`]; }
  return ['study' + d.day, d.title];
}

function dayNode(d, state, dateOf) {
  const ds = state.days?.[d.day] || {};
  const [a, b] = dayProgress(d, ds, state.settings?.blocks);
  const done = dayDone(d, ds, state.settings?.blocks);
  const problems = noProblems();
  let first = null;
  for (const p of Object.values(ds.problems || {})) {
    if (p?.level in problems) { problems[p.level]++; problems.total++; }
    first = minDate(first, p?.at);
  }
  const started = a > 0 || problems.total > 0 || !!ds.minutes || !!ds.read?.done;
  return {
    kind: 'day', id: 'day' + d.day, day: d.day, week: d.week, dayKind: d.kind, title: d.title,
    status: done ? 'done' : started ? 'active' : 'todo',
    percent: done ? 100 : b ? pct(a / b * 100) : 0,
    date: dateOf(d.day), doneAt: done ? ds.doneAt || null : null, started: first,
    minutes: ds.minutes || 0, problems, quiz: ds.quiz || null, notesWords: ds.notesWords || 0,
  };
}

function rollup(node, kids, extra) {
  const n = kids.length;
  node.children = kids;
  node.totalDays = kids.reduce((s, k) => s + (k.kind === 'day' ? 1 : k.totalDays), 0);
  node.doneDays = kids.reduce((s, k) => s + (k.kind === 'day' ? +(k.status === 'done') : k.doneDays), 0);
  node.percent = n ? pct(kids.reduce((s, k) => s + k.percent * (k.kind === 'day' ? 1 : k.totalDays || 0), 0) / (node.totalDays || 1)) : 0;
  node.minutes = kids.reduce((s, k) => s + k.minutes, 0);
  node.problems = kids.reduce((s, k) => addP(s, k.problems), noProblems());
  node.notesWords = kids.reduce((s, k) => s + (k.notesWords || 0), 0);
  node.doneAt = node.doneDays === node.totalDays && n ? kids.reduce((m, k) => maxDate(m, k.doneAt), null) : null;
  node.started = kids.reduce((m, k) => minDate(m, k.started || k.doneAt), null);
  Object.assign(node, extra);
  return node;
}

export function roadmap(plan, phasesData, state, today) {
  const S = schedule(plan, state, today);
  const dateOf = n => S.dates?.[n] || null;
  const dayNodes = plan.days.map(d => dayNode(d, state, dateOf));
  const cur = S.current;

  // Phase 1: group the plan's days into units, keeping first-appearance order.
  const groups = new Map();
  plan.days.forEach((d, i) => {
    const [key, title] = unitKey(d);
    if (!groups.has(key)) groups.set(key, { key, title, book: d.read?.[0]?.book, days: [] });
    groups.get(key).days.push(dayNodes[i]);
  });
  const p1units = [...groups.values()].map(g => {
    const u = rollup({ kind: 'unit', id: g.key, title: g.title, book: g.book }, g.days, {});
    const any = g.days.some(k => k.status !== 'todo') || g.days.some(k => k.day === cur);
    u.status = u.doneDays === u.totalDays ? 'done' : any ? 'active' : 'todo';
    return u;
  });

  const phases = (phasesData?.phases || []).map(ph => {
    if (ph.n === 1 || ph.volume === plan.id) {
      const p = rollup({ kind: 'phase', n: ph.n, id: 'phase' + ph.n, title: ph.title, weeks: ph.weeks, planned: true }, p1units, {});
      p.status = p.doneDays === p.totalDays ? 'done' : p.children.some(u => u.status !== 'todo') ? 'active' : 'todo';
      p.estDays = p.totalDays;
      return p;
    }
    const units = (ph.outline || []).map(o => ({
      kind: 'unit', id: `p${ph.n}_${o.id}`, title: o.title, book: o.book, estDays: o.estDays, status: 'todo', percent: 0,
      totalDays: 0, doneDays: 0, minutes: 0, problems: noProblems(), notesWords: 0, doneAt: null, started: null, children: [], note: FUTURE_NOTE,
    }));
    return {
      kind: 'phase', n: ph.n, id: 'phase' + ph.n, title: ph.title, weeks: ph.weeks, planned: false, status: 'todo', percent: 0,
      estDays: units.reduce((s, u) => s + u.estDays, 0) || ph.weeks * 6, totalDays: 0, doneDays: 0, minutes: 0,
      problems: noProblems(), notesWords: 0, doneAt: null, started: null, children: units, note: FUTURE_NOTE,
    };
  });

  const planned = phases.filter(p => p.planned), totalDays = phases.reduce((s, p) => s + p.estDays, 0) || plan.days.length;
  const doneDays = planned.reduce((s, p) => s + p.doneDays, 0);
  const sum = planned.reduce((s, p) => s + p.percent * p.totalDays, 0);
  const allDone = planned.length > 0 && planned.every(p => p.status === 'done');
  return {
    phases,
    percent: totalDays ? pct(sum / totalDays) : 0,
    doneDays, totalDays,
    dayNo: Math.min(totalDays, doneDays + (allDone ? 0 : 1)),
    currentPhase: (phases.find(p => p.status !== 'done') || phases[0] || {}).n ?? null,
    minutes: phases.reduce((s, p) => s + p.minutes, 0),
    problems: phases.reduce((s, p) => addP(s, p.problems), noProblems()),
  };
}

/** Saturday-based week start (Egyptian week). */
export const weekStart = date => addDays(date, -((parse(date).getDay() + 1) % 7));

const blankDay = date => ({ date, days: [], minutes: 0, problems: { ...noProblems(), items: [] }, quizzes: [], notes: [] });
const blankTotal = key => ({ key, minutes: 0, daysDone: 0, problems: noProblems(), quizzes: 0, activeDates: 0 });

/** Per-date activity log (newest first) with week and month totals. */
export function timeline(plan, state) {
  const by = new Map(), get = date => { if (!by.has(date)) by.set(date, blankDay(date)); return by.get(date); };
  const names = new Map();
  for (const d of plan.days) for (const p of dayProblems(d)) names.set(p.key, p.name);
  for (const [date, m] of Object.entries(state.activity || {})) get(date).minutes += m || 0;
  for (const d of plan.days) {
    const ds = state.days?.[d.day]; if (!ds) continue;
    if (ds.doneAt && dayDone(d, ds, state.settings?.blocks)) {
      const t = get(ds.doneAt); t.days.push({ day: d.day, title: d.title });
      if (ds.notesWords) t.notes.push({ day: d.day, words: ds.notesWords });
    }
    for (const [key, p] of Object.entries(ds.problems || {})) {
      if (!p?.at) continue;
      const t = get(p.at); if (!(p.level in t.problems)) continue;
      t.problems[p.level]++; t.problems.total++; t.problems.items.push({ key, name: names.get(key) || key, level: p.level, day: d.day });
    }
    if (ds.quiz?.at) get(ds.quiz.at).quizzes.push({ day: d.day, score: ds.quiz.score, total: ds.quiz.total });
  }
  for (const [key, r] of Object.entries(state.retry || {})) for (const a of r.attempts || []) {
    if (!a?.at) continue;
    const t = get(a.at); if (!(a.level in t.problems)) continue;
    t.problems[a.level]++; t.problems.total++; t.problems.items.push({ key, name: r.name || names.get(key) || key, level: a.level, retry: true });
  }
  // A date only counts if something happened: minutes, a finished day, a problem or a quiz.
  const dates = [...by.values()].filter(t => t.minutes || t.days.length || t.problems.total || t.quizzes.length).sort((a, b) => (a.date < b.date ? 1 : -1));
  const rollTo = (map, key, t) => {
    if (!map.has(key)) map.set(key, blankTotal(key));
    const w = map.get(key); w.minutes += t.minutes; w.daysDone += t.days.length; w.quizzes += t.quizzes.length; w.activeDates++;
    addP(w.problems, t.problems);
  };
  const weeks = new Map(), months = new Map();
  for (const t of dates) { rollTo(weeks, weekStart(t.date), t); rollTo(months, t.date.slice(0, 7), t); }
  const list = m => [...m.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
  return { dates, weeks: list(weeks).map(w => ({ ...w, from: w.key, to: addDays(w.key, 6) })), months: list(months) };
}
