import { describe, it, expect } from 'vitest';
import { makeEntry, applyReview, reviewQueue, parseProblem, weekOf, weekRange, phaseStartWeek, weeklyTarget, solvedBetween, solvedTotal, practiceGates, mockThisWeek, behavioralProgress } from './practice.js';
import { tally, XP } from './engine.js';

const D = '2026-11-02';
const base = (extra = {}) => ({ version: 6, settings: { start: D }, days: {}, retry: {}, activity: {}, practice: { log: {}, mocks: {}, stories: {}, prep: {} }, ...extra });
const withLog = (...es) => base({ practice: { log: Object.fromEntries(es.map((e, i) => ['e' + i, e])), mocks: {}, stories: {}, prep: {} } });

describe('makeEntry', () => {
  it('solved alone is not queued for review', () => {
    const e = makeEntry({ name: 'Two Sum', result: 'solo' }, D);
    expect(e.due).toBeUndefined();
  });
  it('help or failure is due in 3 days, then 7', () => {
    for (const result of ['hint', 'fail']) {
      const e = makeEntry({ name: 'X', result }, D);
      expect(e.due).toBe('2026-11-05');
      expect(e.rest).toEqual([7]);
    }
  });
  it('keeps minutes only for timed solves', () => {
    expect(makeEntry({ name: 'a', timed: true, minutes: 24.4 }, D).minutes).toBe(24);
    expect(makeEntry({ name: 'a', timed: false, minutes: 24 }, D).minutes).toBeNull();
  });
});

describe('applyReview', () => {
  it('walks 3 -> 7 -> cleared when solved alone each time', () => {
    let e = makeEntry({ name: 'X', result: 'fail' }, D);
    e = applyReview(e, 'solo', '2026-11-05');
    expect(e.due).toBe('2026-11-12');
    expect(e.cleared).toBeUndefined();
    e = applyReview(e, 'solo', '2026-11-12');
    expect(e.cleared).toBe('2026-11-12');
    expect(e.due).toBeUndefined();
    expect(e.attempts).toHaveLength(2);
  });
  it('restarts the cycle when help is needed again', () => {
    let e = makeEntry({ name: 'X', result: 'hint' }, D);
    e = applyReview(e, 'solo', '2026-11-05');
    e = applyReview(e, 'fail', '2026-11-12');
    expect(e.due).toBe('2026-11-15');
    expect(e.rest).toEqual([7]);
  });
  it('does not mutate the original', () => {
    const e = makeEntry({ name: 'X', result: 'hint' }, D);
    applyReview(e, 'solo', '2026-11-05');
    expect(e.attempts).toEqual([]);
    expect(e.rest).toEqual([7]);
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
    expect(q.map(x => x.name)).toEqual(['X', 'A']);
    expect(q.map(x => x.kind)).toEqual(['plan', 'log']);
    expect(reviewQueue(st, '2026-11-13').map(x => x.name)).toEqual(['X', 'A', 'C']);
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
  it('derives phase 3 start from the phases data', () => {
    expect(phaseStartWeek({ phases: [{ weeks: 7 }, { weeks: 10 }, { weeks: 12 }] }, 3)).toBe(18);
    expect(phaseStartWeek(null)).toBe(18);
  });
  it('has a weekly target only from phase 3 onward', () => {
    expect(weeklyTarget(10, 18, 30)).toBe(0);
    expect(weeklyTarget(18, 18, 30)).toBe(12);
    expect(weeklyTarget(30, 18, 30)).toBe(15);
  });
  it('opens mocks at week 14 and behavioral prep at week 18', () => {
    expect(practiceGates(13)).toEqual({ mocks: false, behavioral: false });
    expect(practiceGates(14)).toEqual({ mocks: true, behavioral: false });
    expect(practiceGates(18)).toEqual({ mocks: true, behavioral: true });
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
