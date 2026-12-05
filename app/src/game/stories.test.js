import { describe, it, expect } from 'vitest';
import { saveStory, deleteStory, mergeStoryBank, storyChecks, coverage, readiness, migrateLegacyStories, storyList } from './stories.js';
import { logMock, updateMock, mockEntries, behavioralProgress, storyDone, practiceGates } from './practice.js';
import { upgrade, merge, blank } from '../sync/store.js';
import { buildPlan } from '../data/plan.js';

const GOOD = {
  title: 'Cache stampede',
  s: 'Our checkout service had an ambiguous latency problem across teams and nobody owned the root cause.',
  t: 'I was asked to find the cause and stabilise it before the sale, and I proposed a clear scope.',
  a: 'I traced requests, I designed a request-coalescing layer, I convinced the platform team to review the trade-off, and I rolled it out behind a flag. My changes covered the whole cache path. I wrote the runbook, I mentored two teammates on the tooling, and I set up dashboards so I could watch p99 latency during the rollout and report it daily to every stakeholder involved.',
  r: 'p99 latency dropped 42% and the error rate fell from 3% to 0.2%, and the sale ran without incident for 3 days in a row.',
};
// Pad to a 90-180 s story (about 150 wpm).
const LONG = { ...GOOD, a: GOOD.a + ' ' + 'I kept the rollout small and I measured each step carefully so I could stop if needed. '.repeat(8) };

describe('storyChecks', () => {
  it('flags an empty story', () => {
    const c = storyChecks({});
    expect(c.missing).toEqual(['s', 't', 'a', 'r']);
    expect(c.score).toBe(0);
    expect(c.hasMetric).toBe(false);
  });
  it('counts I vs we, metrics, words and time', () => {
    const c = storyChecks({ s: 'We had a problem with our service here today.', t: 'I owned the fix for it all.', a: 'I changed my approach and we reviewed.', r: 'Latency dropped 40%.' });
    expect(c.iWeRatio).toMatchObject({ i: 3, we: 3 });
    expect(c.hasMetric).toBe(true);
    expect(c.words).toBeGreaterThan(20);
    expect(c.speakSec).toBe(Math.round(c.words / 150 * 60));
    expect(c.missing).toEqual([]);
  });
  it('rewards a complete quantified I-focused story and gives Arabic tips otherwise', () => {
    const good = storyChecks(LONG);
    expect(good.speakSec).toBeGreaterThanOrEqual(90);
    expect(good.speakSec).toBeLessThanOrEqual(180);
    expect(good.score).toBeGreaterThanOrEqual(70);
    expect(good.l4Signals.length).toBeGreaterThanOrEqual(2);
    const weak = storyChecks({ s: 'We did a thing together as a team in the past.', t: '', a: '', r: '' });
    expect(weak.score).toBeLessThan(good.score);
    expect(weak.tips.length).toBeGreaterThan(2);
    expect(weak.tips.some(t => /ناقص/.test(t))).toBe(true);
  });
});

describe('coverage', () => {
  const stateWith = tags => {
    const st = blank();
    tags.forEach((t, i) => saveStory(st, { ...GOOD, title: 'S' + i, tags: t }, 1000 + i));
    return st;
  };
  it('lists stories per value and the gaps', () => {
    const st = stateWith([['amazon:ownership', 'amazon:dive-deep'], ['amazon:ownership']]);
    const cov = coverage(st.practice.storyBank, 'amazon');
    expect(cov.rows).toHaveLength(16);
    expect(cov.rows.find(r => r.value.id === 'ownership').stories).toHaveLength(2);
    expect(cov.gaps).toHaveLength(14);
    expect(cov.gaps).not.toContain('dive-deep');
    expect(cov.overused).toEqual([]);
  });
  it('flags a story used for more than 4 values', () => {
    const st = stateWith([['amazon:ownership', 'amazon:dive-deep', 'amazon:frugality', 'amazon:think-big', 'amazon:earn-trust']]);
    const id = Object.keys(st.practice.storyBank)[0];
    expect(coverage(st.practice.storyBank, 'amazon').overused).toEqual([id]);
  });
  it('ignores tombstones and unknown companies', () => {
    const st = stateWith([['amazon:ownership']]);
    deleteStory(st, Object.keys(st.practice.storyBank)[0], 2000);
    expect(coverage(st.practice.storyBank, 'amazon').rows[1].stories).toEqual([]);
    expect(coverage({}, 'nope')).toEqual({ rows: [], gaps: [], overused: [] });
  });
});

describe('migration', () => {
  it('turns old story text into legacy-<id> bank stories, idempotently and without touching the old field', () => {
    const x = { ...blank(), practice: { log: {}, mocks: {}, prep: {}, stories: { hard: { done: true, text: 'I rebuilt the importer.' }, mistake: { done: false, text: '' } } } };
    const a = upgrade(structuredClone(x)), b = upgrade(structuredClone(a)), c = upgrade(structuredClone(x));
    expect(Object.keys(a.practice.storyBank)).toEqual(['legacy-hard']);
    expect(a.practice.storyBank['legacy-hard']).toMatchObject({ title: 'مشروع أو تحدّي صعب', s: 'I rebuilt the importer.', migratedFrom: 'hard', u: 0 });
    expect(a.practice.stories.hard).toEqual({ done: true, text: 'I rebuilt the importer.' });
    expect(b.practice).toEqual(a.practice);
    expect(c.practice).toEqual(a.practice);
  });
  it('does not resurrect a deleted or edited migrated story', () => {
    const st = upgrade({ ...blank(), practice: { stories: { hard: { text: 'old text here' } } } });
    deleteStory(st, 'legacy-hard', 50);
    migrateLegacyStories(st.practice);
    expect(st.practice.storyBank['legacy-hard'].deleted).toBe(true);
    expect(storyList(st)).toEqual([]);
  });
  it('legacy done flag still counts in behavioral progress', () => {
    const st = upgrade({ ...blank(), practice: { stories: { hard: { done: true, text: 'short' } } } });
    expect(storyDone(st, 'hard')).toBe(true);
    expect(behavioralProgress(st)[0]).toBe(1);
  });
});

describe('merge', () => {
  it('merges the bank by u and keeps tombstones', () => {
    const a = blank(), b = structuredClone(a);
    saveStory(a, { id: 'x', ...GOOD, tags: [] }, 100);
    b.practice.storyBank = structuredClone(a.practice.storyBank);
    saveStory(a, { id: 'y', ...GOOD }, 110);
    deleteStory(b, 'x', 200);
    for (const m of [merge(a, b), merge(b, a)]) {
      expect(m.practice.storyBank.x.deleted).toBe(true);
      expect(m.practice.storyBank.y.title).toBe('Cache stampede');
    }
    const edited = structuredClone(a); saveStory(edited, { id: 'y', title: 'New' }, 500);
    expect(merge(a, edited).practice.storyBank.y.title).toBe('New');
    expect(mergeStoryBank({ q: { u: 1, id: 'q' } }, { q: { u: 2, id: 'q', deleted: true } }).q.deleted).toBe(true);
  });
  it('bank counts toward behavioral progress at score >= 70', () => {
    const st = blank();
    saveStory(st, { ...LONG, tags: [] }, 10);
    expect(behavioralProgress(st)[0]).toBe(1);
    saveStory(st, { title: 'weak', s: 'we did it', t: '', a: '', r: '' }, 11);
    expect(behavioralProgress(st)[0]).toBe(1);
  });
  it('an existing good story opens the behavioral gate early', () => {
    const plan = buildPlan({ id: 't', days: [] });
    const first = plan.curriculum.stages[0].id;
    const st = blank();
    expect(practiceGates(plan, first, st).behavioral.open).toBe(false);
    saveStory(st, LONG, 10);
    expect(practiceGates(plan, first, st).behavioral.open).toBe(true);
  });
});

describe('mocks v2', () => {
  it('old entries read as coding; logMock and updateMock are merge-safe', () => {
    const st = blank();
    st.practice.mocks.old = { at: '2026-11-01', where: 'pramp', u: 5 };
    const id = logMock(st, { at: '2026-11-10', type: 'design', company: 'google', score: 9, feedback: { clarity: 3 } }, 100);
    expect(st.practice.mocks[id]).toMatchObject({ type: 'design', company: 'google', score: 4, feedback: { clarity: 3 }, u: 100 });
    expect(mockEntries(st).find(m => m.id === 'old').type).toBe('coding');
    expect(updateMock(st, id, { score: 2, storyId: 's1' }, 50)).toBe(true);
    expect(st.practice.mocks[id]).toMatchObject({ score: 2, storyId: 's1', type: 'design', u: 101 });
    expect(updateMock(st, 'missing', {})).toBe(false);
    const other = structuredClone(st); updateMock(other, id, { score: 3 }, 300);
    expect(merge(st, other).practice.mocks[id].score).toBe(3);
    expect(merge(other, st).practice.mocks[id].score).toBe(3);
  });
});

describe('readiness', () => {
  const plan = buildPlan({ id: 't', days: [] });
  const withStories = n => {
    const st = blank();
    const ids = ['customer-obsession', 'ownership', 'invent-and-simplify', 'are-right-a-lot', 'learn-and-be-curious', 'hire-and-develop', 'highest-standards', 'think-big'];
    ids.slice(0, n).forEach((v, i) => saveStory(st, { ...LONG, title: 'S' + i, tags: [`amazon:${v}`] }, 100 + i));
    return st;
  };
  it('is 0 for an empty state and rises with story coverage', () => {
    expect(readiness(blank(), plan, 'amazon').score).toBe(0);
    let last = -1;
    for (const n of [0, 1, 3, 5, 8]) {
      const r = readiness(withStories(n), plan, 'amazon');
      expect(r.score).toBeGreaterThanOrEqual(last);
      last = r.score;
    }
    expect(readiness(withStories(8), plan, 'amazon').score).toBeGreaterThan(readiness(withStories(1), plan, 'amazon').score);
  });
  it('second story per Amazon principle adds more', () => {
    const st = withStories(8), once = readiness(st, plan, 'amazon').parts.behavioral;
    saveStory(st, { ...LONG, title: 'dup', tags: ['amazon:ownership'] }, 900);
    expect(readiness(st, plan, 'amazon').parts.behavioral).toBeGreaterThan(once);
  });
  it('counts design mocks scoring >= 3 and mocks per type', () => {
    const st = blank();
    logMock(st, { type: 'design', score: 2, company: 'amazon' }, 1);
    expect(readiness(st, plan, 'amazon').parts.design).toBe(0);
    logMock(st, { type: 'design', score: 3 }, 2);
    logMock(st, { type: 'behavioral', score: 3, company: 'meta' }, 3);
    const r = readiness(st, plan, 'amazon');
    expect(r.parts.design).toBeGreaterThan(0);
    expect(r.parts.mocks).toBeGreaterThan(0);
    expect(readiness(st, plan, 'meta').parts.mocks).toBeGreaterThan(0);
  });
});
