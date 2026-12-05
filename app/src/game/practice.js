// Practice layer: problem log + goal, spaced review queue, weekly mock interviews, behavioral prep.
// Pure helpers (no store access) so the schedule is testable; the screens call them with state.
import { addDays, diffDays } from './dates.js';
import { currentDay } from './plan.js';
import { initCard, review, gradeFor, cardFromLegacy, RETIRE_DAYS } from './fsrs-core.js';
import { storyChecks } from './stories.js';

// Practice rules follow the curriculum's stages, not calendar weeks: the user's current stage
// (the stage of the first unfinished session) decides the weekly target and which prep rows are "live".
export const PRACTICE = {
  /** Problems per rolling 7 days by stage id. cpp has none; the DSA stages ask for the most. */
  weeklyTargets: { cpp: 0, ds: 6, algorithms: 12, engineering: 8, design: 8, systems: 8, backend: 8, frontend: 8, interview: 12 },
  mockFromStage: 'algorithms',   // weekly mock interviews are recommended from here
  storiesFromStage: 'backend',   // STAR stories + CV/apply checklist start here
};

/** LEGACY fixed ladder (1, 7, 21 days), kept only to migrate old entries; scheduling is FSRS-5 now (fsrs-core.js). */
export const REVIEW_STEPS = { solo: [1, 7, 21], hint: [1, 7, 21], solution: [1, 7, 21], help: [1, 7, 21], fail: [1, 7, 21] };
/** What a logged result means. `solved` counts toward the goal; `review` queues it. */
export const RESULTS = {
  solo: { t: 'لوحدي', i: '💪', c: 'solo', solved: true, review: true },
  hint: { t: 'بمساعدة', i: '💡', c: 'hint', solved: true, review: true },
  solution: { t: 'راجعت الحل', i: '📖', c: 'sol', solved: false, review: true },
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
  { id: 'pitch', t: 'Tell me about yourself — 30 ثانية بالإنجليزي' },
  { id: 'cv', t: 'الـ CV صفحة واحدة ومتراجع' },
  { id: 'projects', t: '2–3 مشاريع على GitHub بـ README واضح' },
  { id: 'linkedin', t: 'LinkedIn متحدّث' },
  { id: 'targets', t: 'قايمة 15 شركة مستهدفة' },
  { id: 'ask', t: '3 أسئلة تسألها للمُقابِل' },
  { id: 'apply', t: 'قدّمت على أول 5 وظايف' },
];

export const blankPractice = () => ({ log: {}, mocks: {}, stories: {}, prep: {}, storyBank: {} });

/** 1-based week number of `date` counted in 7-day blocks from the plan start. */
export function weekOf(start, date) {
  if (!start) return 1;
  return Math.max(1, Math.floor(diffDays(start, date) / 7) + 1);
}
export const weekRange = (start, week) => [addDays(start, (week - 1) * 7), addDays(start, week * 7 - 1)];

/** Index of a stage id in the plan's curriculum (-1 when unknown). */
const stageIdx = (plan, id) => (plan?.curriculum?.stages || []).findIndex(x => x.id === id);

/** Problems every core lesson asks for, deduplicated by canonical key. Optional lessons are not part of the goal. */
export function planProblemKeys(plan) {
  const keys = new Set();
  for (const d of plan?.days || []) for (const [src, id] of d.problems || []) keys.add(normKey(`${src}:${id}`));
  return keys;
}
/** The practice goal: how many distinct problems the curriculum itself assigns (never an invented round number). */
export const practiceGoal = plan => Math.max(1, planProblemKeys(plan).size);

/** Stage the learner is in now: the stage of the first unfinished session, else the last stage. */
export function currentStage(plan, state) {
  const stages = plan?.curriculum?.stages || [];
  const cur = currentDay(plan, state);
  return stages.find(s => s.id === cur?.stageId) || stages.at(-1) || null;
}

/** Weekly problem target for a stage id (0 before the data-structures stage). */
export const weeklyTarget = stageId => PRACTICE.weeklyTargets[stageId] ?? 0;

/**
 * Which parts of the practice layer are relevant at `stageId`. Nothing is locked: `open: false`
 * only means "not recommended yet" and carries the stage title it starts from.
 */
export function practiceGates(plan, stageId, state = null) {
  const i = stageIdx(plan, stageId), title = id => plan?.curriculum?.stages?.find(s => s.id === id)?.title || '';
  const gate = from => ({ open: i >= 0 && i >= stageIdx(plan, from), from: title(from) });
  const behavioral = gate(PRACTICE.storiesFromStage);
  // A learner who already wrote a good story is not told to wait for the stage.
  if (!behavioral.open && goodBankStories(state) > 0) behavioral.open = true;
  return { target: gate('ds'), mocks: gate(PRACTICE.mockFromStage), behavioral };
}

const problemUrl = (src, id) => src === 'lc' ? `https://leetcode.com/problems/${id}/` : `https://codeforces.com/problemset/problem/${id.slice(0, -1)}/${id.slice(-1)}`;

/**
 * Next problem to practise: the earliest unsolved one from lessons already reached (up to and
 * including the current session), otherwise the first unsolved one of a later lesson. Null when
 * everything is solved (callers fall back to a generic card).
 */
export function suggestNext(plan, state) {
  if (!plan?.days?.length) return null;
  const solved = new Set(problemSummary(state).filter(p => p.solved).map(p => p.key));
  const cur = currentDay(plan, state), at = cur ? plan.days.indexOf(cur) : plan.days.length - 1;
  for (const [from, to, reached] of [[0, at + 1, true], [at + 1, plan.days.length, false]]) {
    for (const d of plan.days.slice(from, to)) for (const [src, id, name, idea] of d.problems || []) {
      if (solved.has(normKey(`${src}:${id}`))) continue;
      return { key: `${src}:${id}`, src, id, name, idea, url: problemUrl(src, id), reached, lessonTitle: d.title, dayId: d.id, stageId: d.stageId };
    }
  }
  return null;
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
    problemKey: input.problemKey || canonicalProblem(input.url, input.name),
    accepted: input.accepted ?? result !== 'fail', aiHelp: Boolean(input.aiHelp),
    submission: safeSubmission(input.submission), complexity: input.complexity || '',
  };
  if (RESULTS[result].review) {
    e.card = review(initCard(date), gradeFor(result, { accepted: e.accepted, aiHelp: e.aiHelp, minutes: e.minutes }), date);
    e.due = e.card.due;
  }
  return e;
}

/**
 * Record a re-solve of a queued item and reschedule it with FSRS-5: the attempt is graded (solo+accepted Good/Easy,
 * hint or AI help Hard, solution/fail Again), which sets stability, difficulty and the next due date. Works for plan retries and practice-log entries.
 */
export function applyReview(x, level, date, now = Date.now(), evidence = {}) {
  if (x.at === date || x.attempts?.some(a => !a.deleted && a.at === date)) return x; // a same-day click is not spaced retrieval
  const accepted = evidence.accepted ?? (level === 'solo' || level === 'hint');
  const aiHelp = evidence.aiHelp ?? level !== 'solo';
  const r = { ...x, attempts: [...(x.attempts || []), { id: 'review-' + now, level, result: level, accepted, aiHelp, at: date }], level, u: now };
  const grade = gradeFor(level, { accepted, aiHelp, minutes: evidence.minutes });
  const prev = x.card || (x.due && !x.cleared ? cardFromLegacy(x) : null);
  r.card = review(prev, grade, date);
  r.due = r.card.due; delete r.rest; delete r.cleared;
  if (grade >= 3 && r.card.interval >= RETIRE_DAYS) { r.cleared = date; delete r.due; }
  return r;
}

/** Tombstones retain deletion across sync while the parent mirrors the latest live attempt. */
export function deletePlanAttempt(state, day, key, id, now = Date.now()) {
  const d = state.days?.[day], p = d?.problems?.[key];
  const attempt = p?.attempts?.find(a => a.id === id);
  if (!attempt) return;
  attempt.deleted = true;
  const latest = p.attempts.filter(a => !a.deleted).at(-1);
  for (const field of ['level', 'result', 'accepted', 'aiHelp', 'at', 'minutes', 'complexity', 'submission', 'startedAt']) delete p[field];
  if (latest) { Object.assign(p, latest); delete p.id; if (latest.accepted) p.level = latest.result; }
  d.u = Math.max(now, (d.u || 0) + 1);
  if (!Object.values(state.days).some(ds => { const q = ds.problems?.[key]; return q?.attempts?.some(a => !a.deleted) || q?.level; }) && !state.retry?.[key]?.attempts?.some(a => !a.deleted)) {
    state.retry[key] = { cleared: true, deleted: true, attempts: [], u: d.u };
  }
}

/** Everything due for re-solving on `date`, oldest first: plan retries and practice-log entries. */
export function reviewQueue(state, date) {
  const out = [];
  for (const [key, r] of Object.entries(state.retry || {})) if (r && !r.cleared && r.due && r.due <= date) out.push({ kind: 'plan', key, ...r });
  for (const e of logEntries(state)) if (!e.cleared && e.due && e.due <= date) out.push({ kind: 'log', key: e.id, ...e });
  const unique = new Map();
  out.sort((a, b) => a.due.localeCompare(b.due)).forEach(r => {
    const id = normKey(r.src ? `${r.src}:${r.id}` : r.problemKey || canonicalProblem(r.url, r.name));
    if (!unique.has(id)) unique.set(id, r);
  });
  return [...unique.values()];
}

/** Problems solved (alone or with help) inside [from, to], plan problems and logged ones. */
export function solvedBetween(state, from, to) {
  return problemSummary(state).filter(p => p.attempts.some(a => isSolved(a) && a.at >= from && a.at <= to)).length;
}
/** Total problems solved: every plan problem with a level plus every solved log entry. */
export function solvedTotal(state) {
  return problemSummary(state).filter(p => p.solved).length;
}

const normKey = k => (k.startsWith('lc:') ? k.toLowerCase() : k);
export function canonicalProblem(url = '', name = '') {
  const lc = url.match(/leetcode\.com\/problems\/([^/?#]+)/i);
  if (lc) return 'lc:' + lc[1].toLowerCase();
  const cf = url.match(/codeforces\.com\/problemset\/problem\/(\d+)\/([a-z]\d*)/i) || url.match(/codeforces\.com\/contest\/(\d+)\/problem\/([a-z]\d*)/i);
  if (cf) return `cf:${cf[1]}${cf[2].toUpperCase()}`;
  return 'manual:' + name.trim().toLowerCase().replace(/\s+/g, ' ');
}
export function safeSubmission(url = '') {
  try { const u = new URL(url); return u.protocol === 'https:' && ['leetcode.com', 'www.leetcode.com', 'codeforces.com', 'www.codeforces.com'].includes(u.hostname) ? u.href : ''; } catch { return ''; }
}
const isSolved = a => a.accepted !== false && ['solo', 'hint'].includes(a.result || a.level);
const independent = a => isSolved(a) && (a.result || a.level) === 'solo' && !a.aiHelp;
/** Canonical view; legacy evidence is retained and duplicate assignments never inflate totals. */
export function problemSummary(state) {
  const registry = new Map();
  const add = (k, a) => { const key = normKey(k); if (!registry.has(key)) registry.set(key, { key, attempts: [] }); registry.get(key).attempts.push(a); };
  for (const ds of Object.values(state.days || {})) for (const [key, p] of Object.entries(ds?.problems || {})) { if (p?.attempts?.length) { for (const a of p.attempts) if (!a.deleted) add(key, a); } else if (p?.level) add(key, p); }
  for (const e of logEntries(state)) { const key = e.problemKey || canonicalProblem(e.url, e.name); add(key, e); for (const a of e.attempts || []) if (!a.deleted) add(key, a); }
  for (const [key, r] of Object.entries(state.retry || {})) if (!r.deleted) for (const a of r.attempts || []) if (!a.deleted) add(key, a);
  return [...registry.values()].map(p => {
    const solo = p.attempts.filter(independent).sort((a, b) => (a.at || '').localeCompare(b.at || ''));
    return { ...p, solved: p.attempts.some(isSolved), independent: solo.length > 0, mastered: solo.some(a => solo.some(b => a.at && b.at && diffDays(a.at, b.at) >= 7)) };
  });
}

export const MOCK_TYPES = [['coding', 'كود'], ['design', 'تصميم'], ['behavioral', 'سلوكي']];
/** Mocks newest first; entries from before v2 read as `type: 'coding'`. */
export const mockEntries = state => live(state.practice?.mocks).map(m => ({ ...m, type: m.type || 'coding' })).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
export const mockThisWeek = (state, from, to) => mockEntries(state).find(m => m.at >= from && m.at <= to) || null;

const clampScore = n => (Number.isFinite(+n) && +n >= 1 ? Math.min(4, Math.max(1, Math.round(+n))) : null);
const mockFields = (input, old = {}) => {
  const pick = k => (k in input ? input[k] : old[k]);
  const type = pick('type');
  return {
    at: pick('at'), where: pick('where'), note: pick('note'),
    type: ['coding', 'design', 'behavioral'].includes(type) ? type : (old.type || 'coding'),
    company: pick('company') || '', score: clampScore(pick('score')), storyId: pick('storyId') || '',
    feedback: pick('feedback') && typeof pick('feedback') === 'object' ? { ...pick('feedback') } : {},
  };
};
/** Add a mock interview. `u` makes it merge-safe; returns its id. */
export function logMock(state, input, now = Date.now()) {
  const bag = ((state.practice ||= {}).mocks ||= {});
  let id = `mock-${now.toString(36)}`, n = 1;
  while (bag[id]) id = `mock-${now.toString(36)}-${n++}`;
  bag[id] = { ...mockFields(input), u: now };
  return id;
}
/** Edit a mock; `u` strictly increases so the edit wins a sync. Returns false for a missing/deleted mock. */
export function updateMock(state, id, patch, now = Date.now()) {
  const old = state.practice?.mocks?.[id];
  if (!old || old.deleted) return false;
  state.practice.mocks[id] = { ...old, ...mockFields(patch, old), u: Math.max(now, (old.u || 0) + 1) };
  return true;
}

export const prepDone = (state, id) => Boolean(state.practice?.prep?.[id]?.done);
const bankStories = state => Object.values(state?.practice?.storyBank || {}).filter(s => s && !s.deleted);
const goodBankStories = state => bankStories(state).filter(s => storyChecks(s).score >= 70).length;
/** A prompt story is done by the legacy flag, or once its migrated bank story scores >= 70. */
export const storyDone = (state, id) => Boolean(state.practice?.stories?.[id]?.done)
  || (() => { const s = state.practice?.storyBank?.[`legacy-${id}`]; return Boolean(s && !s.deleted && storyChecks(s).score >= 70); })();
/** [done, total]: prompt stories (legacy flag or good bank story) + extra good bank stories, capped at the prompts, plus prep items. */
export const behavioralProgress = state => {
  const slots = STORIES.filter(s => storyDone(state, s.id)).length;
  const extra = bankStories(state).filter(s => !(s.id || '').startsWith('legacy-') && storyChecks(s).score >= 70).length;
  return [Math.min(STORIES.length, slots + extra) + PREP.filter(p => prepDone(state, p.id)).length, STORIES.length + PREP.length];
};
