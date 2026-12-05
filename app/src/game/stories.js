// Behavioral story bank (STAR) + per-company coverage + interview readiness.
// state.practice.storyBank[id] = { id, title, s, t, a, r, metrics, tags:['amazon:ownership'], updatedAt, u, deleted?, migratedFrom? }
// Pure helpers; the only mutators are saveStory/deleteStory (they edit the state they are handed, like other actions).
import { STORIES } from './practice.js';
import { companyById } from '../data/companies.js';
import { patternStats } from './patternStats.js';

const bank = state => state?.practice?.storyBank || {};
const clean = v => (typeof v === 'string' ? v.trim() : '');

/** Live (non-deleted) stories as an array, newest first. */
export const storyList = source => Object.values(source?.practice ? bank(source) : source || {})
  .filter(s => s && !s.deleted).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0) || String(a.id).localeCompare(String(b.id)));

const newId = (b, now) => { let id = `st-${now.toString(36)}`, n = 1; while (b[id]) id = `st-${now.toString(36)}-${n++}`; return id; };

/** Create or update a story. `u` always grows so a later edit beats an older device's copy. Returns the stored story. */
export function saveStory(state, input, now = Date.now()) {
  const p = (state.practice ||= {}); const b = (p.storyBank ||= {});
  const id = input.id || newId(b, now), old = b[id];
  const story = {
    ...(old && !old.deleted ? old : {}), id,
    title: clean(input.title ?? old?.title), s: clean(input.s ?? old?.s), t: clean(input.t ?? old?.t), a: clean(input.a ?? old?.a), r: clean(input.r ?? old?.r),
    metrics: clean(input.metrics ?? old?.metrics), tags: [...new Set(input.tags ?? old?.tags ?? [])],
    updatedAt: now, u: Math.max(now, (old?.u || 0) + 1),
  };
  delete story.deleted;
  b[id] = story;
  return story;
}

/** Tombstone so the deletion syncs; the story is not resurrected by an older device. */
export function deleteStory(state, id, now = Date.now()) {
  const b = (state.practice ||= {}).storyBank ||= {}; const old = b[id];
  if (!old) return false;
  b[id] = { id, deleted: true, updatedAt: now, u: Math.max(now, (old.u || 0) + 1) };
  return true;
}

/** Merge two story banks by `u` (tombstones included). */
export function mergeStoryBank(a = {}, b = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = (b[k]?.u || 0) > (a[k]?.u || 0) ? b[k] : (a[k] || b[k]);
  return out;
}

/**
 * Turn old free-text `stories[id]` into bank stories (`legacy-<id>`). Idempotent and deterministic:
 * an existing bank entry (even a tombstone) is never replaced, and `u`/`updatedAt` stay 0 so any real edit wins.
 * The old field stays untouched. Mutates and returns `practice`.
 */
export function migrateLegacyStories(practice) {
  const legacy = practice.stories || {}; const b = (practice.storyBank ||= {});
  for (const [oldId, old] of Object.entries(legacy)) {
    const text = clean(old?.text), id = `legacy-${oldId}`;
    if (!text || b[id]) continue;
    const prompt = STORIES.find(x => x.id === oldId);
    b[id] = { id, title: prompt?.ar || oldId, s: text, t: '', a: '', r: '', metrics: '', tags: [], updatedAt: 0, u: 0, migratedFrom: oldId };
  }
  return practice;
}

const L4_WORDS = [
  'ambiguous', 'ambiguity', 'unclear', 'scope', 'stakeholder', 'stakeholders', 'cross-team', 'cross-functional', 'across teams', 'influenced', 'convinced', 'persuaded',
  'aligned', 'proposed', 'designed', 'architecture', 'roadmap', 'strategy', 'trade-off', 'tradeoff', 'trade-offs', 'mentored', 'led', 'drove', 'owned', 'priorit',
];
const words = text => (text.match(/[\p{L}\p{N}'%-]+/gu) || []);

/** Checks on one story. Arabic tips; English text is what is analysed for I/we and L4 signals. */
export function storyChecks(story) {
  const parts = { s: clean(story?.s), t: clean(story?.t), a: clean(story?.a), r: clean(story?.r) };
  const text = [...Object.values(parts), clean(story?.metrics)].join(' ').trim();
  const w = words(text), lower = text.toLowerCase();
  const count = re => (lower.match(re) || []).length;
  const i = count(/\b(i|i'm|i've|i'd|i'll|my|me|myself)\b/g), we = count(/\b(we|we're|we've|our|us|ourselves)\b/g);
  const iWeRatio = { i, we, ratio: i + we ? i / (i + we) : null };
  const hasMetric = /\d|%/.test(clean(story?.r) + ' ' + clean(story?.metrics)) || /\d|%/.test(text);
  const missing = ['s', 't', 'a', 'r'].filter(k => parts[k].length < 8);
  const l4Signals = L4_WORDS.filter(x => lower.includes(x));
  const speakSec = Math.round(w.length / 150 * 60);
  let score = (4 - missing.length) * 10;
  if (hasMetric) score += 15;
  if (iWeRatio.ratio !== null) score += Math.round(Math.min(1, iWeRatio.ratio / 0.6) * 15);
  score += speakSec >= 90 && speakSec <= 180 ? 20 : speakSec >= 60 && speakSec <= 210 ? 10 : speakSec > 0 ? 3 : 0;
  score += l4Signals.length >= 2 ? 10 : l4Signals.length ? 5 : 0;
  score = Math.max(0, Math.min(100, score));
  const tips = [];
  const names = { s: 'الموقف (Situation)', t: 'المهمة (Task)', a: 'الإجراء (Action)', r: 'النتيجة (Result)' };
  for (const k of missing) tips.push(`ناقص جزء ${names[k]}.`);
  if (!hasMetric) tips.push('ضيف رقم أو نسبة للنتيجة (وقت وفّرته، نسبة تحسن، عدد مستخدمين).');
  if (iWeRatio.ratio !== null && iWeRatio.ratio < 0.5) tips.push('كتر "we" وقل "I": المقابِل عايز يعرف دورك إنت بالظبط.');
  if (w.length && speakSec < 90) tips.push('القصة قصيرة، الهدف من 90 لـ 180 ثانية؛ زوّد تفاصيل الإجراء.');
  if (speakSec > 180) tips.push('القصة طويلة (أكتر من 3 دقايق)؛ اختصر الموقف وركّز على الإجراء والنتيجة.');
  if (!l4Signals.length && w.length) tips.push('لمّح لمستوى L4: نطاق أكبر، غموض اتعاملت معاه، أو تأثير على ناس مش بتتبعك.');
  return { iWeRatio, hasMetric, words: w.length, speakSec, missing, l4Signals, score, tips };
}

/** A story is "good" (counts as done) once its checks score at least 70. */
export const storyIsGood = story => storyChecks(story).score >= 70;

/**
 * Which stories answer each value of `companyId`. `gaps` are value ids with no story; `overused` are story ids tagged on
 * more than 4 of that company's values (a story stretched too thin).
 */
export function coverage(bankOrState, companyId) {
  const company = companyById(companyId), list = storyList(bankOrState?.practice ? bankOrState : bankOrState || {});
  if (!company) return { rows: [], gaps: [], overused: [] };
  const tagged = new Map();
  const rows = company.values.map(value => {
    const ids = list.filter(s => (s.tags || []).includes(`${companyId}:${value.id}`)).map(s => s.id);
    for (const id of ids) tagged.set(id, (tagged.get(id) || 0) + 1);
    return { value, stories: ids };
  });
  return { rows, gaps: rows.filter(r => !r.stories.length).map(r => r.value.id), overused: [...tagged].filter(([, n]) => n > 4).map(([id]) => id) };
}

const clamp = n => Math.max(0, Math.min(100, Math.round(n)));
const typeOf = m => m.type || 'coding';

/** Weight of each value when computing behavioral readiness: Amazon wants 2 stories for each of its top 8 LPs. */
export function valueTargets(companyId, values) {
  return values.map((v, i) => (companyId === 'amazon' ? (i < 8 ? { target: 2, weight: 1 } : { target: 1, weight: 0.5 }) : { target: 1, weight: 1 }));
}

/**
 * Readiness 0-100 for `companyId`, with parts coding / design / behavioral / mocks (each 0-100).
 *  coding: mean over plan patterns of solo solves vs a small target (min(problems, 4)).
 *  design: design mocks scored >= 3 (3 = ready).
 *  behavioral: weighted value coverage by stories scoring >= 50.
 *  mocks: mean over coding/design/behavioral of min(1, mocks of that type / 2), mocks of this company or untagged.
 */
export function readiness(state, plan, companyId) {
  const company = companyById(companyId);
  const stats = Object.values(patternStats(state, plan)).filter(s => s.total > 0);
  const coding = stats.length ? clamp(100 * stats.reduce((n, s) => n + Math.min(1, s.solvedSolo / Math.min(s.total, 4)), 0) / stats.length) : 0;

  const mocks = Object.values(state.practice?.mocks || {}).filter(m => m && !m.deleted && (!m.company || m.company === companyId));
  const design = clamp(100 * Math.min(1, mocks.filter(m => typeOf(m) === 'design' && (m.score || 0) >= 3).length / 3));
  const mockPart = clamp(100 * ['coding', 'design', 'behavioral'].reduce((n, t) => n + Math.min(1, mocks.filter(m => typeOf(m) === t).length / 2), 0) / 3);

  let behavioral = 0;
  if (company) {
    const good = storyList(state).filter(s => storyChecks(s).score >= 50), targets = valueTargets(companyId, company.values);
    let got = 0, total = 0;
    company.values.forEach((v, i) => {
      const n = good.filter(s => (s.tags || []).includes(`${companyId}:${v.id}`)).length, { target, weight } = targets[i];
      got += weight * Math.min(1, n / target); total += weight;
    });
    behavioral = clamp(100 * got / total);
  }
  const score = clamp(0.35 * coding + 0.2 * design + 0.3 * behavioral + 0.15 * mockPart);
  return { score, parts: { coding, design, behavioral, mocks: mockPart } };
}
