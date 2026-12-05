import { describe, it, expect } from 'vitest';
import { makeEntry, applyReview, reviewQueue, parseProblem, weekOf, weekRange, weeklyTarget, planProblemKeys, practiceGoal, currentStage, suggestNext, solvedBetween, solvedTotal, practiceGates, mockThisWeek, behavioralProgress, problemSummary, canonicalProblem, safeSubmission, deletePlanAttempt } from './practice.js';
import { tally, XP } from './engine.js';
import { buildPlan } from '../data/plan.js';
import { finishProblem } from './views.js';

const D = '2026-11-02';
const base = (extra = {}) => ({ version: 6, settings: { start: D }, days: {}, retry: {}, activity: {}, practice: { log: {}, mocks: {}, stories: {}, prep: {} }, ...extra });
const withLog = (...es) => base({ practice: { log: Object.fromEntries(es.map((e, i) => ['e' + i, e])), mocks: {}, stories: {}, prep: {} } });

describe('makeEntry', () => {
  it('solved alone still needs spaced retrieval', () => {
    const e = makeEntry({ name: 'Two Sum', result: 'solo' }, D);
    expect(e.due).toBe('2026-11-05'); // FSRS-5: first Good is ~3 days
    expect(e.card).toMatchObject({ reps: 1, lapses: 0, due: e.due });
  });
  it('help or failure comes back sooner than a clean solve', () => {
    const solo = makeEntry({ name: 'X', result: 'solo' }, D);
    const hint = makeEntry({ name: 'X', result: 'hint' }, D), fail = makeEntry({ name: 'X', result: 'fail' }, D);
    expect(fail.due).toBe('2026-11-03');
    expect(hint.due <= solo.due).toBe(true);
    expect(fail.due <= hint.due).toBe(true);
  });
  it('keeps minutes only for timed solves', () => {
    expect(makeEntry({ name: 'a', timed: true, minutes: 24.4 }, D).minutes).toBe(24);
    expect(makeEntry({ name: 'a', timed: false, minutes: 24 }, D).minutes).toBeNull();
  });
});

describe('applyReview', () => {
  it('Good reviews stretch the interval and eventually retire the card', () => {
    let e = makeEntry({ name: 'X', result: 'fail' }, D), last = 1, date = '2026-11-03';
    for (let i = 0; i < 12 && !e.cleared; i++) {
      e = applyReview(e, 'solo', date);
      if (!e.cleared) { expect(e.card.interval).toBeGreaterThan(last); last = e.card.interval; date = e.due; }
    }
    expect(e.cleared).toBe(date);
    expect(e.due).toBeUndefined();
  });
  it('failing again shrinks the interval and counts a lapse', () => {
    let e = makeEntry({ name: 'X', result: 'hint' }, D);
    e = applyReview(e, 'solo', e.due);
    const before = e.card.interval;
    e = applyReview(e, 'fail', e.due);
    expect(e.card.interval).toBe(1);
    expect(e.card.interval).toBeLessThan(before);
    expect(e.card.lapses).toBe(1);
  });
  it('migrates a legacy entry (due + rest) without a card', () => {
    const r = applyReview({ name: 'X', level: 'solo', at: D, due: '2026-11-08', rest: [21], attempts: [], u: 1 }, 'solo', '2026-11-08');
    expect(r.card.reps).toBe(3);
    expect(r.card.interval).toBeGreaterThan(7);
  });
  it('does not mutate the original', () => {
    const e = makeEntry({ name: 'X', result: 'hint' }, D), snap = structuredClone(e);
    applyReview(e, 'solo', '2026-11-05');
    expect(e).toEqual(snap);
  });
});

describe('reviewQueue', () => {
  it('lists due log entries and plan retries, oldest first, skipping cleared/deleted/future', () => {
    const st = withLog(
      makeEntry({ name: 'A', result: 'fail' }, D),                         // due 11-05
      { ...makeEntry({ name: 'B', result: 'hint' }, D), deleted: true },
      { ...makeEntry({ name: 'C', result: 'hint' }, '2026-11-10') },       // due 11-13
      { ...makeEntry({ name: 'D', result: 'fail' }, D), cleared: '2026-11-05', due: undefined },
    );
    st.retry = { 'lc:x': { src: 'lc', id: 'x', name: 'X', level: 'solution', due: '2026-11-04', rest: [] }, 'lc:y': { name: 'Y', due: '2026-11-04', cleared: '2026-11-04' } };
    const q = reviewQueue(st, '2026-11-06');
    expect(q.map(x => x.name)).toEqual(['A', 'X']);
    expect(q.map(x => x.kind)).toEqual(['log', 'plan']);
    expect(reviewQueue(st, '2026-11-13').map(x => x.name)).toEqual(['A', 'X', 'C']);
  });
  it('is empty for old progress without a practice bag', () => {
    expect(reviewQueue({ retry: {}, days: {} }, D)).toEqual([]);
  });
});

describe('weeks and targets', () => {
  it('counts 7-day weeks from the start date', () => {
    expect(weekOf(D, D)).toBe(1);
    expect(weekOf(D, '2026-11-08')).toBe(1);
    expect(weekOf(D, '2026-11-09')).toBe(2);
    expect(weekRange(D, 2)).toEqual(['2026-11-09', '2026-11-15']);
    expect(weekOf(null, D)).toBe(1);
  });
});

// Tiny curriculum shaped like the real stage order, one problem per lesson (a1 repeats a slug on purpose).
const mkLesson = (id, slug) => ({ id, title: 'Lesson ' + id, learn: 'l', focus: 'f', apply: 'a', recall: 'q', problems: slug ? [['lc', slug, slug.toUpperCase(), 'idea']] : [] });
const mkStage = (id, lessons) => ({ id, title: 'Stage ' + id, goal: 'g', gate: ['g'], sources: [], lessons });
const ids = ['cpp', 'ds', 'algorithms', 'engineering', 'design', 'systems', 'backend', 'frontend', 'interview'];
const curriculum = { version: 2, stages: ids.map((id, i) => mkStage(id, [mkLesson(id + '1', 'p-' + id), mkLesson(id + '2', i === 1 ? 'p-cpp' : 'q-' + id), { ...mkLesson(id + '-opt', 'opt-' + id), optional: true }])) };
const plan = buildPlan({ id: 't', days: [] }, curriculum);
const finishAll = (st, d) => { st.days[d.day] = { read: { done: true }, items: { extra: true, close: true }, problems: Object.fromEntries(d.problems.map(([a, b]) => [`${a}:${b}`, { level: 'solo' }])), recall: { 0: { grade: 'yes' } }, u: 1 }; };

describe('stage-based rules', () => {
  it('derives the goal from unique core problems (optional lessons and repeats excluded)', () => {
    expect(planProblemKeys(plan).size).toBe(17); // 9 stages x 2, minus the repeated p-cpp
    expect(practiceGoal(plan)).toBe(17);
    expect(practiceGoal({ days: [] })).toBe(1);
  });
  it('weekly target: none in cpp, starts in ds, higher in algorithms and later', () => {
    expect(weeklyTarget('cpp')).toBe(0);
    expect(weeklyTarget('ds')).toBeGreaterThan(0);
    expect(weeklyTarget('algorithms')).toBeGreaterThan(weeklyTarget('ds'));
    expect(weeklyTarget('backend')).toBeGreaterThan(weeklyTarget('ds'));
  });
  it('mocks open from algorithms, STAR/CV from backend, nothing is locked', () => {
    expect(practiceGates(plan, 'cpp')).toMatchObject({ target: { open: false }, mocks: { open: false, from: 'Stage algorithms' }, behavioral: { open: false, from: 'Stage backend' } });
    expect(practiceGates(plan, 'ds')).toMatchObject({ target: { open: true }, mocks: { open: false } });
    expect(practiceGates(plan, 'algorithms').mocks.open).toBe(true);
    expect(practiceGates(plan, 'algorithms').behavioral.open).toBe(false);
    expect(practiceGates(plan, 'backend').behavioral.open).toBe(true);
    expect(practiceGates(plan, 'interview')).toMatchObject({ mocks: { open: true }, behavioral: { open: true } });
  });
  it('current stage follows the first unfinished session, last stage when all done', () => {
    const st = base();
    expect(currentStage(plan, st).id).toBe('cpp');
    for (const d of plan.days.filter(x => x.stageId === 'cpp')) finishAll(st, d);
    expect(currentStage(plan, st).id).toBe('ds');
    for (const d of plan.days) finishAll(st, d);
    expect(currentStage(plan, st).id).toBe('interview');
  });
});

describe('suggestNext', () => {
  it('suggests the first problem of the current lesson on a fresh state, with its lesson title and link', () => {
    const n = suggestNext(plan, base());
    expect(n).toMatchObject({ key: 'lc:p-cpp', lessonTitle: 'Lesson cpp1', url: 'https://leetcode.com/problems/p-cpp/', reached: true });
  });
  it('prefers the earliest unsolved problem from lessons already reached', () => {
    const st = base(), cpp = plan.days.filter(d => d.stageId === 'cpp');
    finishAll(st, cpp[0]); // cpp1 done; the user is now on cpp2
    st.days[cpp[0].day].problems['lc:p-cpp'] = { level: null, attempts: [{ id: 'x', at: D, result: 'solution', accepted: false }] }; // reached but unsolved
    const n = suggestNext(plan, st);
    expect(n.key).toBe('lc:p-cpp');
    expect(n.reached).toBe(true);
  });
  it('moves to the next lesson when every reached problem is solved', () => {
    const st = base(), d = plan.days;
    st.practice.log.a = makeEntry({ name: 'x', url: 'https://leetcode.com/problems/P-CPP/', result: 'solo' }, D); // solved outside the plan
    const n = suggestNext(plan, st);
    expect(n.key).toBe('lc:q-cpp');
    const first = d.find(x => x.stageId === 'cpp'); finishAll(st, first);
    expect(suggestNext(plan, st).key).toBe('lc:q-cpp');
  });
  it('flags a later-lesson suggestion when the reached ones are solved', () => {
    const st = base(), cpp = plan.days.filter(d => d.stageId === 'cpp');
    st.practice.log.a = makeEntry({ name: 'x', url: 'https://leetcode.com/problems/p-cpp/', result: 'solo' }, D);
    st.practice.log.b = makeEntry({ name: 'y', url: 'https://leetcode.com/problems/q-cpp/', result: 'solo' }, D);
    const n = suggestNext(plan, st);
    expect(n).toMatchObject({ key: 'lc:p-ds', reached: false });
    expect(cpp.length).toBe(2);
  });
  it('returns null when everything is solved or no plan', () => {
    const st = base();
    for (const k of planProblemKeys(plan)) st.practice.log[k] = makeEntry({ name: k, url: `https://leetcode.com/problems/${k.slice(3)}/`, result: 'solo' }, D);
    expect(suggestNext(plan, st)).toBeNull();
    expect(suggestNext(null, st)).toBeNull();
  });
});

describe('in-session attempts and the log share one canonical total', () => {
  it('counts a problem once across plan attempt, review retry and a logged entry', () => {
    const st = base(), d = plan.days[0], p = { src: 'lc', id: 'p-cpp', name: 'P', key: 'lc:p-cpp' };
    st.days[d.day] = { items: {}, read: {}, problems: { [p.key]: { startedAt: 1 } }, recall: {}, u: 1 };
    finishProblem(st, d.day, p, 'solo', { accepted: true }, { now: 5, date: D, id: 'a1' });
    st.practice.log.l = makeEntry({ name: 'Two', url: 'https://leetcode.com/problems/P-CPP/', result: 'solo' }, '2026-11-10');
    const sum = problemSummary(st);
    expect(sum).toHaveLength(1);
    expect(sum[0]).toMatchObject({ solved: true, independent: true, mastered: true }); // 8 days apart
    expect(solvedTotal(st)).toBe(1);
  });
  it('queues a retry from an in-session attempt and dedupes it against the same logged problem', () => {
    const st = base(), d = plan.days[0], p = { src: 'lc', id: 'p-cpp', name: 'P', key: 'lc:p-cpp' };
    st.days[d.day] = { items: {}, read: {}, problems: { [p.key]: { startedAt: 1 } }, recall: {}, u: 1 };
    finishProblem(st, d.day, p, 'hint', { accepted: true }, { now: 5, date: D, id: 'a1' });
    let q = reviewQueue(st, '2026-11-03');
    expect(q.map(x => x.kind)).toEqual(['plan']);
    st.practice.log.l = makeEntry({ name: 'P', url: 'https://leetcode.com/problems/p-cpp/', result: 'hint' }, D);
    q = reviewQueue(st, '2026-11-03');
    expect(q).toHaveLength(1);
    expect(reviewQueue(st, D)).toEqual([]); // not due yet
  });
});

describe('counters', () => {
  const st = withLog(
    makeEntry({ name: 'A', result: 'solo' }, '2026-11-03'),
    makeEntry({ name: 'B', result: 'fail' }, '2026-11-04'),
    makeEntry({ name: 'C', result: 'hint' }, '2026-11-12'),
  );
  st.days = { 1: { problems: { 'lc:a': { level: 'solo', at: '2026-11-03' }, 'lc:b': { at: '2026-11-03' } } } };
  it('counts plan problems and solved log entries, not failures', () => {
    expect(solvedTotal(st)).toBe(3);
    expect(solvedBetween(st, '2026-11-02', '2026-11-08')).toBe(2);
    expect(solvedBetween(st, '2026-11-09', '2026-11-15')).toBe(1);
  });
  it('finds this week mock', () => {
    const s = base(); s.practice.mocks = { m1: { at: '2026-11-10', u: 1 } };
    expect(mockThisWeek(s, '2026-11-09', '2026-11-15')?.id).toBe('m1');
    expect(mockThisWeek(s, '2026-11-02', '2026-11-08')).toBeNull();
  });
  it('tracks behavioral progress', () => {
    const s = base(); s.practice.stories = { hard: { done: true } }; s.practice.prep = { cv: { done: '2026-11-02' } };
    expect(behavioralProgress(s)[0]).toBe(2);
  });
});

describe('parseProblem', () => {
  it('reads a LeetCode link', () => {
    expect(parseProblem('https://leetcode.com/problems/two-sum/description/')).toEqual({ name: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/description/' });
  });
  it('keeps a typed name', () => { expect(parseProblem(' Two Sum ')).toEqual({ name: 'Two Sum', url: '' }); });
  it('uses text next to a link as the name', () => { expect(parseProblem('Valid Anagram https://x.com/p').name).toBe('Valid Anagram'); });
});

describe('xp for practice', () => {
  it('rewards logged problems by how they went, and mocks/stories', () => {
    const st = withLog(makeEntry({ name: 'A', result: 'solo' }, D), makeEntry({ name: 'B', result: 'hint' }, D), makeEntry({ name: 'C', result: 'fail' }, D));
    st.practice.mocks = { m: { at: D, u: 1 } };
    st.practice.stories = { hard: { done: true } };
    const plan = { id: 't', days: [{ day: 1, week: 1, kind: 'study', read: [{}], problems: [['lc', 'a', 'A', '']], recall: ['q'] }] };
    const t = tally(plan, st);
    expect(t.xp).toBe(XP.solo + XP.hint + XP.logFail + XP.mock + XP.story);
    expect(t.counters.solved).toBe(2);
  });
});


describe('canonical evidence and mastery', () => {
  it('deletes a mistaken plan attempt without erasing other evidence', () => {
    const st = base({ days: { 1: { problems: { 'lc:x': { level: 'solo', attempts: [{ id: 'old', at: D, result: 'fail', accepted: false }, { id: 'mistake', at: D, result: 'solo', accepted: true }] } } } }, retry: { 'lc:x': { due: '2026-11-03', attempts: [] } } });
    deletePlanAttempt(st, 1, 'lc:x', 'mistake', 5);
    expect(solvedTotal(st)).toBe(0);
    expect(st.days[1].problems['lc:x'].attempts[1].deleted).toBe(true);
    expect(st.days[1].problems['lc:x'].level).toBeUndefined();
    expect(st.days[1].problems['lc:x'].result).toBe('fail');
    deletePlanAttempt(st, 1, 'lc:x', 'old', 6);
    expect(st.retry['lc:x'].cleared).toBe(true);
  });
  it('AI-assisted or unaccepted reviews restart retrieval and cannot prove mastery', () => {
    const e = makeEntry({ name: 'X', result: 'solo' }, D);
    const r = applyReview(e, 'solo', '2026-11-10', 5, { accepted: true, aiHelp: true });
    const clean = applyReview(e, 'solo', '2026-11-10', 5, { accepted: true });
    expect(r.card.interval).toBeLessThan(clean.card.interval); // AI help is a Hard answer
    expect(problemSummary(withLog(r))[0].mastered).toBe(false);
    expect(applyReview(e, 'solo', '2026-11-10', 6, { accepted: false }).due).toBe('2026-11-11'); // Again
  });
  it('deduplicates repeated assignments and an external log by platform identity', () => {
    const st = withLog(makeEntry({ name: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/description/', result: 'solo', accepted: true }, D));
    st.days = { 1: { problems: { 'lc:two-sum': { level: 'solo', at: D } } }, 2: { problems: { 'lc:two-sum': { level: 'hint', at: D } } } };
    expect(solvedTotal(st)).toBe(1);
    expect(problemSummary(st)[0].mastered).toBe(false);
  });
  it('requires accepted independent attempts separated by at least seven days', () => {
    const st = base({ days: { 1: { problems: { 'lc:x': { level: 'solo', attempts: [
      { at: D, result: 'solo', accepted: true },
      { at: '2026-11-09', result: 'solo', accepted: true, aiHelp: true },
      { at: '2026-11-10', result: 'solo', accepted: false },
      { at: '2026-11-11', result: 'solo', accepted: true, deleted: true },
    ] } } } } });
    expect(problemSummary(st)[0]).toMatchObject({ solved: true, independent: true, mastered: false });
    st.days[1].problems['lc:x'].attempts.push({ at: '2026-11-09', result: 'solo', accepted: true });
    expect(problemSummary(st)[0].mastered).toBe(true);
  });
  it('does not count seen solutions or rejected submissions as solved', () => {
    const st = withLog(makeEntry({ name: 'X', result: 'solution', accepted: true }, D), makeEntry({ name: 'Y', result: 'solo', accepted: false }, D));
    expect(solvedTotal(st)).toBe(0);
    expect(tally({ days: [] }, st).counters.solved).toBe(0);
  });
  it('same-day review clicks cannot advance the schedule or create mastery', () => {
    const e = makeEntry({ name: 'X', result: 'solo' }, D);
    expect(applyReview(e, 'solo', D)).toEqual(e);
    const r = applyReview(e, 'solo', '2026-11-03');
    expect(applyReview(r, 'solo', '2026-11-03')).toEqual(r);
  });
  it('recognizes both Codeforces URL forms and rejects unsafe submission links', () => {
    expect(canonicalProblem('https://codeforces.com/contest/123/problem/A')).toBe('cf:123A');
    expect(canonicalProblem('https://codeforces.com/problemset/problem/123/A')).toBe('cf:123A');
    expect(safeSubmission('javascript:alert(1)')).toBe('');
    expect(safeSubmission('https://leetcode.com.evil.test/submissions/1')).toBe('');
  });
});
