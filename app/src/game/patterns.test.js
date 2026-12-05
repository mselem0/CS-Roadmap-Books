import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildPlan } from '../data/plan.js';
import { PATTERN_LIST, patternOf, planProblems, patternFromLabel, CLASSIFIED_IDS } from './patterns.js';
import { logMistake, removeMistake, mistakeEntries, CAUSES } from './mistakes.js';
import { patternStats, weakestPatterns } from './patternStats.js';
import { weeklyMix, weeklySummary, patternDrill, isoWeek, weekStartOf } from './weekly.js';
import { steps } from './plan.js';
import { upgrade, merge, blank } from '../sync/store.js';

const raw = readFileSync(new URL('../../../study-days-data.js', import.meta.url), 'utf8');
const plan = buildPlan(JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)));
const problems = planProblems(plan);
const attempt = (key, result, at = '2026-12-01', extra = {}) => ({ id: key + at + result, at, result, accepted: result === 'solo' || result === 'hint', aiHelp: false, ...extra });
const withAttempts = (st, entries) => { entries.forEach(([key, ...a], i) => { st.days[900 + i] = { problems: { [key]: { level: 'solo', attempts: [attempt(key, ...a)] } }, u: 1 }; }); return st; };
const doneDay = (d, at = '2026-12-01') => {
  const ds = { items: {}, read: { done: true }, problems: {}, recall: {}, u: 1, doneAt: at };
  for (const s of steps(d)) for (const k of s.keys) { if (k.startsWith('p:')) ds.problems[k.slice(2)] = { level: 'solo' }; else if (k.startsWith('q:')) ds.recall[k.slice(2)] = { grade: 'yes' }; else if (k.startsWith('i:')) ds.items[k.slice(2)] = 'x'; }
  return ds;
};
const fresh = () => ({ ...blank(), settings: { start: '2026-11-01', weekdays: [0, 1, 2, 3, 4, 5, 6] } });

describe('patterns', () => {
  it('has ~20+ patterns with Arabic names and valid ids', () => {
    expect(PATTERN_LIST.length).toBeGreaterThanOrEqual(22);
    for (const p of PATTERN_LIST) expect(p.ar).toMatch(/\S/);
    expect(new Set(PATTERN_LIST.map(p => p.id)).size).toBe(PATTERN_LIST.length);
  });
  it('classifies at least 90% of plan problems with a non-generic pattern', () => {
    const other = problems.filter(p => p.pattern === 'other');
    expect(problems.length).toBeGreaterThan(400);
    expect(1 - other.length / problems.length).toBeGreaterThanOrEqual(0.9);
    for (const p of problems) expect(CLASSIFIED_IDS.concat('other')).toContain(p.pattern);
  });
  it('maps well-known problems, accepts tuples, objects and keys, and falls back on lesson ids', () => {
    expect(patternOf(['lc', 'two-sum'])).toBe('arrays-hashing');
    expect(patternOf({ src: 'lc', id: 'daily-temperatures' })).toBe('monotonic-stack');
    expect(patternOf('lc:course-schedule')).toBe('graphs');
    expect(patternOf(['lc', 'brand-new-problem'], { id: 'alg.dp.coins' })).toBe('dp-1d');
    expect(patternOf(['cf', '4A'])).toBe('simulation');
    expect(patternOf(['lc', 'unknown-thing'], { id: 'fe.react' })).toBe('other');
    expect(patternFromLabel('Heap / Priority Queue')).toBe('heap');
  });
});

describe('mistake log', () => {
  it('logs and tombstones entries with stamps, and rejects unknown causes', () => {
    const st = {};
    expect(CAUSES.map(c => c.id)).toEqual(['edge-case', 'wrong-pattern', 'complexity', 'off-by-one', 'misread', 'implementation', 'other']);
    const e = logMistake(st, 'lc:Two-Sum', { cause: 'off-by-one', note: ' i+1 ' }, { now: 10, date: '2026-12-01', id: 'm1' });
    logMistake(st, 'lc:two-sum', { cause: 'nonsense' }, { now: 11, id: 'm2' });
    expect(e).toMatchObject({ cause: 'off-by-one', note: 'i+1', at: '2026-12-01', u: 10 });
    expect(mistakeEntries(st, 'lc:two-sum').map(m => m.cause)).toEqual(['off-by-one', 'other']);
    expect(removeMistake(st, 'lc:two-sum', 'm1', 20)).toBe(true);
    expect(mistakeEntries(st, 'lc:two-sum')).toHaveLength(1);
    expect(st.mistakes['lc:two-sum'].u).toBe(20);
    expect(removeMistake(st, 'lc:two-sum', 'nope')).toBe(false);
  });
  it('upgrades old state, merges entries across devices and keeps removals', () => {
    const old = upgrade({ version: 6, settings: {}, days: {}, retry: { 'lc:a': { due: '2026-11-08', rest: [21], level: 'solo', u: 4 } } });
    expect(old.mistakes).toEqual({});
    expect(old.retry['lc:a'].card).toMatchObject({ stability: 7, due: '2026-11-08' });
    expect(old.retry['lc:a'].u).toBe(4); // migration must not bump timestamps
    const a = fresh(), b = fresh();
    logMistake(a, 'lc:x', { cause: 'misread' }, { now: 1, id: 'p' }); logMistake(a, 'lc:x', { cause: 'complexity' }, { now: 2, id: 'q' });
    b.mistakes = structuredClone(a.mistakes);
    removeMistake(b, 'lc:x', 'p', 5); logMistake(a, 'lc:x', { cause: 'edge-case' }, { now: 6, id: 'r' });
    const m = merge(b, a);
    expect(mistakeEntries(m, 'lc:x').map(e => e.id).sort()).toEqual(['q', 'r']);
    expect(upgrade(structuredClone(m)).mistakes['lc:x'].entries).toHaveLength(3); // tombstone retained
  });
});

describe('patternStats', () => {
  const key = pattern => problems.find(p => p.pattern === pattern).key;
  it('counts attempts, solo solves, hint rate, mistakes and ranks weakness', () => {
    const st = withAttempts(fresh(), [[key('dp-1d'), 'solo'], [key('graphs'), 'hint'], [key('stack'), 'fail']]);
    st.days[950] = { problems: { [key('graphs')]: { attempts: [attempt(key('graphs'), 'hint', '2026-12-02')] } }, u: 1 };
    logMistake(st, key('graphs'), { cause: 'wrong-pattern' }, { now: 1 });
    const s = patternStats(st, plan);
    expect(s['dp-1d']).toMatchObject({ attempted: 1, solvedSolo: 1, mistakes: 0, weakness: expect.any(Number) });
    expect(s.graphs).toMatchObject({ attempted: 1, solvedSolo: 0, attempts: 2, hintRate: 1, mistakes: 1 });
    expect(s['dp-1d'].weakness).toBeLessThan(s.graphs.weakness);
    expect(s.tries).toMatchObject({ attempted: 0, weakness: 0 });
    expect(weakestPatterns(s, 2).map(x => x.id)).toEqual(['graphs', 'stack']);
    expect(s.stack.weakness).toBeGreaterThan(s['dp-1d'].weakness);
  });
});

describe('weekly review and drill', () => {
  const now = '2026-12-09';
  const reachedState = () => { const st = fresh(); st.settings.start = '2026-01-01'; st.days = {}; return st; };
  it('computes ISO weeks', () => {
    expect(isoWeek('2026-12-09')).toBe('2026-W50');
    expect(isoWeek('2026-01-01')).toBe('2026-W01');
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
    expect(weekStartOf('2026-12-09')).toBe('2026-12-07');
  });
  it('mix: right size, no adjacent patterns, deterministic per week, only reached lessons', () => {
    const st = reachedState();
    // finish the first ~120 sessions so many lessons are reached
    for (const d of plan.days.slice(0, 120)) st.days[d.day] = doneDay(d);
    const a = weeklyMix(st, plan, now), b = weeklyMix(st, plan, '2026-12-11');
    expect(a).toHaveLength(6);
    expect(a.map(p => p.key)).toEqual(b.map(p => p.key)); // same ISO week
    for (let i = 1; i < a.length; i++) expect(a[i].pattern).not.toBe(a[i - 1].pattern);
    expect(new Set(a.map(p => p.key)).size).toBe(6);
    expect(weeklyMix(st, plan, '2026-12-16').map(p => p.key)).not.toEqual(a.map(p => p.key));
    expect(weeklyMix(st, plan, now, 3)).toHaveLength(3);
  });
  it('mix leans toward weak patterns', () => {
    const build = heapResult => {
      const st = reachedState();
      for (const d of plan.days.slice(0, 120)) {
        st.days[d.day] = doneDay(d);
        for (const [k, p] of Object.entries(st.days[d.day].problems)) p.attempts = [attempt(k, patternOf(k) === 'heap' ? heapResult : 'solo')];
      }
      return st;
    };
    const count = st => { let n = 0; for (let w = 0; w < 40; w++) if (weeklyMix(st, plan, addWeeks(now, w)).some(p => p.pattern === 'heap')) n++; return n; };
    expect(count(build('fail'))).toBeGreaterThan(count(build('solo')) + 5);
  });
  it('summary reports solved, minutes, streak, weak patterns and focus', () => {
    const st = withAttempts(fresh(), [[problems[0].key, 'solo', '2026-12-08'], [problems[1].key, 'fail', '2026-12-08']]);
    st.activity = { '2026-12-07': 40, '2026-12-08': 30, '2026-12-20': 99 };
    const s = weeklySummary(st, plan, '2026-12-07', '2026-12-08');
    expect(s).toMatchObject({ weekStart: '2026-12-07', weekEnd: '2026-12-13', solved: 1, minutes: 70 });
    expect(s.streak).toBeGreaterThanOrEqual(2);
    expect(s.weakPatterns.length).toBeGreaterThan(0);
    expect(s.focus[0]).toMatchObject({ pattern: s.weakPatterns[0], ar: expect.any(String) });
  });
  it('drill: seeded questions with 4 distinct options including the answer', () => {
    const st = reachedState();
    for (const d of plan.days.slice(0, 80)) st.days[d.day] = doneDay(d);
    const q = patternDrill(plan, st, 5, 7);
    expect(q).toHaveLength(5);
    for (const x of q) { expect(x.options).toHaveLength(4); expect(new Set(x.options).size).toBe(4); expect(x.options).toContain(x.answer); expect(x.answer).toBe(patternOf([x.problem.src, x.problem.id])); }
    expect(patternDrill(plan, st, 5, 7)).toEqual(q);
    expect(patternDrill(plan, st, 5, 8)).not.toEqual(q);
  });
});
function addWeeks(day, w) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7 * w); return d.toISOString().slice(0, 10); }
