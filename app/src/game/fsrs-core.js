// FSRS card maths, free of any app state so practice.js can use it without import cycles.
// Algorithm: FSRS-5 (open-spaced-repetition, 2024) with its 19 published default weights.
// Cards live on local calendar days ("YYYY-MM-DD", see dates.js): elapsed time is whole days and
// intervals are whole days (>= 1), which is also what the review queue compares against.
import { addDays, diffDays, iso } from './dates.js';

export const FSRS_VERSION = 'FSRS-5';
/** FSRS-5 default parameters w0..w18. */
export const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
export const DECAY = -0.5;
export const FACTOR = 19 / 81;            // makes retrievability exactly 0.9 when elapsed == stability
export const REQUEST_RETENTION = 0.9;
export const MAX_INTERVAL = 36500;
/** A card whose next interval reaches this many days after a Good/Easy answer is retired from the queue. */
export const RETIRE_DAYS = 120;

/** Grades: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export const GRADES = { again: 1, hard: 2, good: 3, easy: 4 };
/** Self-graded recall answers stored by the Recall screen. */
export const RECALL_GRADES = { yes: 3, partly: 2, no: 1 };
/** A solo, accepted solve at or under this many minutes counts as Easy. */
export const EASY_MINUTES = 8;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const clampD = d => clamp(d, 1, 10);

/** Accept "YYYY-MM-DD", a Date or epoch milliseconds; returns a calendar day string. */
export const toDay = now => (typeof now === 'string' ? now.slice(0, 10) : iso(now instanceof Date ? now : new Date(now ?? Date.now())));

/** A card that has never been reviewed; it is due on `now`. */
export const initCard = now => ({ state: 'new', stability: 0, difficulty: 0, due: toDay(now), last: null, reps: 0, lapses: 0 });

/** Probability of recalling the card on `now` (1 for a new card, never reviewed). */
export function retrievability(card, now) {
  if (!card?.last || !(card.stability > 0)) return 1;
  const t = Math.max(0, diffDays(card.last, toDay(now)));
  return Math.pow(1 + FACTOR * t / card.stability, DECAY);
}

/** Days until retrievability drops to `retention`. */
export const nextInterval = (stability, retention = REQUEST_RETENTION) =>
  clamp(Math.round(stability / FACTOR * (Math.pow(retention, 1 / DECAY) - 1)), 1, MAX_INTERVAL);

const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
const initS = g => Math.max(W[g - 1], 0.1);
function nextD(d, g) {
  const stepped = d + (-W[6] * (g - 3)) * (10 - d) / 9;
  return clampD(W[7] * initD(4) + (1 - W[7]) * stepped); // mean reversion toward the Easy difficulty
}
function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hard * easy);
}
const forgetS = (d, s, r) => Math.min(W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]), s);
const sameDayS = (s, g) => { const x = s * Math.exp(W[17] * (g - 3 + W[18])); return g >= 3 ? Math.max(x, s) : x; };

/** Review `card` with grade 1-4 on `now`; returns a new card (the input is untouched). */
export function review(card, grade, now) {
  const g = clamp(Math.round(grade), 1, 4), day = toDay(now);
  const c = card && card.reps > 0 ? card : initCard(day);
  let stability, difficulty;
  if (!(card && card.reps > 0)) { stability = initS(g); difficulty = initD(g); }
  else {
    const elapsed = c.last ? Math.max(0, diffDays(c.last, day)) : 0;
    const r = retrievability(c, day);
    difficulty = nextD(c.difficulty, g);
    if (elapsed < 1) stability = sameDayS(c.stability, g);
    else stability = g === 1 ? forgetS(c.difficulty, c.stability, r) : recallS(c.difficulty, c.stability, r, g);
  }
  stability = Math.max(stability, 0.1);
  const interval = g === 1 ? 1 : nextInterval(stability);
  return { state: 'review', stability: round(stability), difficulty: round(difficulty), due: addDays(day, interval), last: day, reps: (c.reps || 0) + 1, lapses: (c.lapses || 0) + (g === 1 && c.reps > 0 ? 1 : 0), interval };
}
const round = x => Math.round(x * 10000) / 10000;

/**
 * Map an app attempt to a grade. Solo + accepted is Good (Easy when it was quick); hint, or solo with AI help, is Hard;
 * seeing the solution, failing, or finishing without an accepted result is Again.
 */
export function gradeFor(level, { accepted, aiHelp = false, minutes = null } = {}) {
  const ok = accepted ?? (level === 'solo' || level === 'hint');
  if (!ok || level === 'solution' || level === 'fail') return GRADES.again;
  if (level === 'hint' || aiHelp) return GRADES.hard;
  if (level === 'solo') return minutes > 0 && minutes <= EASY_MINUTES ? GRADES.easy : GRADES.good;
  return GRADES.hard; // 'help' and anything unknown that was accepted
}

const LEGACY_STEPS = [1, 7, 21];
/**
 * Derive a card from a pre-FSRS review entry ({level, due, rest}). Pure and deterministic, so every device
 * migrates identically: the interval the old schedule had just assigned becomes the stability.
 */
export function cardFromLegacy(x) {
  const level = x.level || x.result || 'solo';
  const g = gradeFor(level, { accepted: x.accepted, aiHelp: x.aiHelp });
  const left = Array.isArray(x.rest) ? x.rest.length : 2;
  const taken = clamp(2 - left, 0, 2), interval = LEGACY_STEPS[taken];
  const due = x.due || toDay(Date.now());
  return { state: 'review', stability: interval, difficulty: round(initD(g)), due, last: addDays(due, -interval), reps: 1 + taken, lapses: g === 1 ? 1 : 0, interval };
}

/**
 * Chat hint ladder -> attempt level: no hint is solo, levels 1-4 are a hint, level 5 is the full solution.
 * `maxLevel` is the highest `onHintUsed(problemKey, level)` seen during the attempt.
 */
export function attemptLevelFromHint(maxLevel) {
  const n = Number(maxLevel) || 0;
  return n >= 5 ? 'solution' : n >= 1 ? 'hint' : 'solo';
}
