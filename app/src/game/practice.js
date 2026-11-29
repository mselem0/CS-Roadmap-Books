// Practice layer: problem log + goal, spaced review queue, weekly mock interviews, behavioral prep.
// Pure helpers (no store access) so the schedule is testable; the screens call them with state.
import { addDays, diffDays } from './dates.js';

export const PRACTICE = {
  goal: 250,            // total problems (NeetCode 150 by pattern + extras)
  phaseStartFallback: 18, // week phase 3 begins when PLAN_PHASES is missing
  weeklyTargets: [12, 15], // phase 3, then phase 4+
  mockFromWeek: 14,     // weekly mock interview starts
  storiesFromWeek: 18,  // STAR stories + CV/apply checklist start
};

/** Days until each review, counted from the last attempt: 3 days, then 7 days. */
export const REVIEW_STEPS = { solo: [14], hint: [3, 7], solution: [3, 7], help: [3, 7], fail: [3, 7] };
/** What a logged result means. `solved` counts toward the goal; `review` queues it. */
export const RESULTS = {
  solo: { t: 'لوحدي', i: '💪', c: 'solo', solved: true, review: false },
  hint: { t: 'بمساعدة', i: '💡', c: 'hint', solved: true, review: true },
  fail: { t: 'معرفتش', i: '🔁', c: 'sol', solved: false, review: true },
};
export const DIFFS = [['easy', 'سهل'], ['medium', 'متوسط'], ['hard', 'صعب']];
export const PATTERNS = [
  'Arrays & Hashing', 'Two Pointers', 'Sliding Window', 'Stack', 'Binary Search', 'Linked List', 'Trees', 'Tries',
  'Heap / Priority Queue', 'Backtracking', 'Graphs', 'Advanced Graphs', '1-D DP', '2-D DP', 'Greedy', 'Intervals',
  'Math & Bits', 'SQL', 'Other',
];
export const MOCK_PLACES = [['pramp', 'Pramp'], ['interviewing', 'interviewing.io'], ['friend', 'صاحبي'], ['other', 'حاجة تانية']];

export const STORIES = [
  { id: 'hard', en: 'A hard project / challenge', ar: 'مشروع أو تحدّي صعب' },
  { id: 'conflict', en: 'Conflict with a teammate', ar: 'خلاف مع زميل' },
  { id: 'mistake', en: 'A mistake and how I fixed it', ar: 'غلطة وإزاي صلّحتها' },
  { id: 'lead', en: 'Taking initiative / leading', ar: 'مبادرة أو قيادة' },
  { id: 'learn', en: 'Learning something fast', ar: 'اتعلمت حاجة جديدة بسرعة' },
  { id: 'pressure', en: 'Deadline under pressure', ar: 'ديدلاين وضغط' },
  { id: 'feedback', en: 'Hard feedback I used', ar: 'فيدباك صعب استفدت منه' },
  { id: 'proud', en: 'Something I am proud of', ar: 'إنجاز فخور بيه' },
];
export const PREP = [
  { id: 'pitch', t: 'Tell me about yourself — ٣٠ ثانية بالإنجليزي' },
  { id: 'cv', t: 'الـ CV صفحة واحدة ومتراجع' },
  { id: 'projects', t: '٢–٣ مشاريع على GitHub بـ README واضح' },
  { id: 'linkedin', t: 'LinkedIn متحدّث' },
  { id: 'targets', t: 'قايمة ١٥ شركة مستهدفة' },
  { id: 'ask', t: '٣ أسئلة تسألها للمُقابِل' },
  { id: 'apply', t: 'قدّمت على أول ٥ وظايف' },
];

export const blankPractice = () => ({ log: {}, mocks: {}, stories: {}, prep: {} });

/** 1-based week number of `date` counted in 7-day blocks from the plan start. */
export function weekOf(start, date) {
  if (!start) return 1;
  return Math.max(1, Math.floor(diffDays(start, date) / 7) + 1);
}
export const weekRange = (start, week) => [addDays(start, (week - 1) * 7), addDays(start, week * 7 - 1)];

/** First week of phase `n` from PLAN_PHASES ({phases:[{weeks}]}), else the fallback. */
export function phaseStartWeek(phasesData, n = 3) {
  const list = phasesData?.phases;
  if (!list || list.length < n) return PRACTICE.phaseStartFallback;
  return 1 + list.slice(0, n - 1).reduce((s, p) => s + (p.weeks || 0), 0);
}
/** Weekly problem target for a calendar week (0 before phase 3). */
export function weeklyTarget(week, p3 = PRACTICE.phaseStartFallback, p4 = null) {
  if (week < p3) return 0;
  return p4 && week >= p4 ? PRACTICE.weeklyTargets[1] : PRACTICE.weeklyTargets[0];
}

const live = o => Object.entries(o || {}).filter(([, v]) => v && !v.deleted).map(([id, v]) => ({ id, ...v }));
export const logEntries = state => live(state.practice?.log).sort((a, b) => (b.at || '').localeCompare(a.at || '') || (b.u || 0) - (a.u || 0));

/** Turn "https://leetcode.com/problems/two-sum/…" or "Two Sum" into {name, url}. */
export function parseProblem(text) {
  const raw = String(text || '').trim();
  const m = raw.match(/https?:\/\/\S+/);
  if (!m) return { name: raw, url: '' };
  const url = m[0];
  const slug = url.match(/leetcode\.com\/problems\/([^/?#]+)/)?.[1];
  const rest = raw.replace(url, '').trim();
  const name = rest || (slug ? slug.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') : url.replace(/^https?:\/\/(www\.)?/, '').split(/[?#]/)[0]);
  return { name, url };
}

/** A fresh practice-log entry, with its first review scheduled when it needs one. */
export function makeEntry(input, date, now = Date.now()) {
  const result = RESULTS[input.result] ? input.result : 'solo';
  const e = {
    name: input.name, url: input.url || '', pattern: input.pattern || 'Other', diff: input.diff || 'medium',
    timed: Boolean(input.timed), minutes: input.timed && input.minutes > 0 ? Math.round(input.minutes) : null,
    result, at: date, attempts: [], u: now,
  };
  if (RESULTS[result].review) { const [a, ...rest] = REVIEW_STEPS[result]; e.due = addDays(date, a); e.rest = rest; }
  return e;
}

/**
 * Record a re-solve of a queued item: solving alone moves it to its next interval (or clears it);
 * needing help or failing restarts the 3 -> 7 day cycle. Works for plan retries and practice-log entries.
 */
export function applyReview(x, level, date, now = Date.now()) {
  const r = { ...x, attempts: [...(x.attempts || []), { level, at: date }], level, u: now };
  if (level === 'solo') {
    if (r.rest?.length) { r.rest = [...r.rest]; r.due = addDays(date, r.rest.shift()); }
    else { r.cleared = date; delete r.due; }
  } else {
    const [a, ...rest] = REVIEW_STEPS[level] || REVIEW_STEPS.help;
    r.due = addDays(date, a); r.rest = rest; delete r.cleared;
  }
  return r;
}

/** Everything due for re-solving on `date`, oldest first: plan retries and practice-log entries. */
export function reviewQueue(state, date) {
  const out = [];
  for (const [key, r] of Object.entries(state.retry || {})) if (r && !r.cleared && r.due && r.due <= date) out.push({ kind: 'plan', key, ...r });
  for (const e of logEntries(state)) if (!e.cleared && e.due && e.due <= date) out.push({ kind: 'log', key: e.id, ...e });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/** Problems solved (alone or with help) inside [from, to], plan problems and logged ones. */
export function solvedBetween(state, from, to) {
  let n = 0;
  const inside = d => d && d >= from && d <= to;
  for (const ds of Object.values(state.days || {})) for (const p of Object.values(ds?.problems || {})) if (p?.level && inside(p.at)) n++;
  for (const e of logEntries(state)) if (RESULTS[e.result]?.solved && inside(e.at)) n++;
  return n;
}
/** Total problems solved: every plan problem with a level plus every solved log entry. */
export function solvedTotal(state) {
  let n = 0;
  for (const ds of Object.values(state.days || {})) for (const p of Object.values(ds?.problems || {})) if (p?.level) n++;
  for (const e of logEntries(state)) if (RESULTS[e.result]?.solved) n++;
  return n;
}

export const mockEntries = state => live(state.practice?.mocks).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
export const mockThisWeek = (state, from, to) => mockEntries(state).find(m => m.at >= from && m.at <= to) || null;

/** Which parts of the practice layer are open in `week`. */
export const practiceGates = week => ({ mocks: week >= PRACTICE.mockFromWeek, behavioral: week >= PRACTICE.storiesFromWeek });

export const storyDone = (state, id) => Boolean(state.practice?.stories?.[id]?.done);
export const prepDone = (state, id) => Boolean(state.practice?.prep?.[id]?.done);
export const behavioralProgress = state => [
  STORIES.filter(s => storyDone(state, s.id)).length + PREP.filter(p => prepDone(state, p.id)).length,
  STORIES.length + PREP.length,
];
