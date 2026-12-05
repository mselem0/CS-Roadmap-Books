// Per-pattern statistics from attempts + the mistake log, and the weakest patterns.
import { problemSummary, logEntries, canonicalProblem } from './practice.js';
import { planProblems, patternFromLabel, PATTERN_IDS } from './patterns.js';
import { mistakeEntries } from './mistakes.js';

const normKey = k => (k.startsWith('lc:') ? k.toLowerCase() : k);
const hinted = a => (a.result || a.level) === 'hint' || a.aiHelp || (a.result || a.level) === 'solution';

/** Map of problem key -> pattern id for the plan plus practice-log entries (legacy labels). */
export function patternIndex(state, plan) {
  const m = new Map(planProblems(plan).map(p => [p.key, p.pattern]));
  for (const e of logEntries(state)) { const k = normKey(e.problemKey || canonicalProblem(e.url, e.name)); if (!m.has(k)) m.set(k, patternFromLabel(e.pattern)); }
  return m;
}

/**
 * pattern id -> { id, total (problems in the plan), attempted, solved, solvedSolo, attempts, hintRate, mistakes, weakness }.
 * weakness (0..1) = 0.4 * not-solved-solo + 0.25 * hint rate + 0.15 * unsolved + 0.2 * mistakes per problem; 0 when untouched.
 */
export function patternStats(state, plan) {
  const idx = patternIndex(state, plan), out = {};
  for (const id of PATTERN_IDS) out[id] = { id, total: 0, attempted: 0, solved: 0, solvedSolo: 0, attempts: 0, hinted: 0, hintRate: 0, mistakes: 0, weakness: 0 };
  for (const p of planProblems(plan)) out[p.pattern].total++;
  for (const p of problemSummary(state)) {
    const s = out[idx.get(p.key) || 'other'];
    s.attempted++; if (p.solved) s.solved++; if (p.independent) s.solvedSolo++;
    s.attempts += p.attempts.length; s.hinted += p.attempts.filter(hinted).length;
  }
  for (const [key, m] of Object.entries(state.mistakes || {})) out[idx.get(normKey(key)) || 'other'].mistakes += mistakeEntries(state, key).length;
  for (const s of Object.values(out)) {
    if (!s.attempted && !s.mistakes) continue;
    const n = Math.max(1, s.attempted);
    s.hintRate = s.attempts ? s.hinted / s.attempts : 0;
    s.weakness = Math.round(Math.min(1, 0.4 * (1 - s.solvedSolo / n) + 0.25 * s.hintRate + 0.15 * (1 - s.solved / n) + 0.2 * Math.min(1, s.mistakes / n)) * 1000) / 1000;
  }
  return out;
}

/** The `n` weakest touched patterns (never `other`), worst first. Pass precomputed stats to avoid recomputing. */
export function weakestPatterns(stats, n = 3) {
  return Object.values(stats).filter(s => s.id !== 'other' && (s.attempted > 0 || s.mistakes > 0))
    .sort((a, b) => b.weakness - a.weakness || b.attempted - a.attempted || a.id.localeCompare(b.id)).slice(0, n);
}
