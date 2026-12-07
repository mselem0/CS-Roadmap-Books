// Weekly interleaved review, weekly summary and the pattern drill. Deterministic: seeded by ISO week / caller seed.
import { currentDay } from './plan.js';
import { addDays } from './dates.js';
import { solvedBetween } from './practice.js';
import { streakDays } from './views.js';
import { planProblems, CLASSIFIED_IDS, patternMeta } from './patterns.js';
import { patternStats, weakestPatterns } from './patternStats.js';
import { dueReviews, toDay } from './fsrs.js';

/** ISO-8601 week label "YYYY-Www" of a calendar day. */
export function isoWeek(day) {
  const d = new Date(day + 'T12:00:00Z'), dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow + 3);
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
/** Monday of the ISO week containing `day`. */
export const weekStartOf = day => addDays(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));

function seeded(seed) {
  let h = 1779033703;
  for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const reachedProblems = (plan, state) => {
  const cur = currentDay(plan, state), at = cur ? plan.days.indexOf(cur) : plan.days.length - 1;
  return planProblems(plan).filter(p => p.order <= at);
};

/**
 * `size` problems from reached lessons: weighted toward weak patterns and due FSRS items, never two in a row from the
 * same pattern (relaxed only when impossible), same result for the same ISO week.
 */
export function weeklyMix(state, plan, now = Date.now(), size = 6) {
  const day = toDay(now), rnd = seeded('mix:' + isoWeek(day));
  const stats = patternStats(state, plan), due = new Set(dueReviews(state, plan, day).filter(r => r.kind === 'problem').map(r => r.pkey));
  let pool = reachedProblems(plan, state).map(p => ({ ...p, due: due.has(p.key), weight: 1 + 4 * (stats[p.pattern]?.weakness || 0) + (due.has(p.key) ? 3 : 0) }));
  const out = [], per = {};
  while (out.length < size && pool.length) {
    const last = out.at(-1)?.pattern;
    let cands = pool.filter(p => p.pattern !== last && (per[p.pattern] || 0) < 2);
    if (!cands.length) cands = pool.filter(p => p.pattern !== last);
    if (!cands.length) break; // only one pattern left: honour the no-repeat rule
    let r = rnd() * cands.reduce((s, p) => s + p.weight, 0), pick = cands.at(-1);
    for (const c of cands) { r -= c.weight; if (r <= 0) { pick = c; break; } }
    out.push(pick); per[pick.pattern] = (per[pick.pattern] || 0) + 1;
    pool = pool.filter(p => p !== pick);
  }
  return out;
}

/** Week (Mon..Sun from `weekStart`) recap and what to focus on next. */
export function weeklySummary(state, plan, weekStart, now) {
  const to = addDays(weekStart, 6), end = now && toDay(now) < to ? toDay(now) : to; // `now` ends the streak early in a running week
  const minutes = Object.entries(state.activity || {}).filter(([d]) => d >= weekStart && d <= to).reduce((n, [, m]) => n + (m || 0), 0);
  const weak = weakestPatterns(patternStats(state, plan), 3);
  const dueCount = dueReviews(state, plan, to).filter(r => r.kind !== 'card').length;
  return {
    weekStart, weekEnd: to, solved: solvedBetween(state, weekStart, to), minutes, streak: streakDays(state, end),
    weakPatterns: weak.map(w => w.id), dueCount,
    focus: weak.slice(0, 2).map(w => ({ pattern: w.id, ar: patternMeta(w.id).ar, weakness: w.weakness })),
  };
}

/** `n` "which pattern is this?" questions from reached problems: { key, problem, answer, options: 4 pattern ids }. */
export function patternDrill(plan, state, n = 5, seed = 1) {
  const rnd = seeded('drill:' + seed), shuffle = a => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  return shuffle(reachedProblems(plan, state).filter(p => p.pattern !== 'other')).slice(0, n).map(p => ({
    key: p.key, problem: { src: p.src, id: p.id, name: p.name }, answer: p.pattern,
    options: shuffle([p.pattern, ...shuffle(CLASSIFIED_IDS.filter(id => id !== p.pattern)).slice(0, 3)]),
  }));
}
