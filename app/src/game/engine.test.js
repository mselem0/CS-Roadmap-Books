import { describe, it, expect } from 'vitest';
import { computeGame, levelFromXp, xpForLevel, streakInfo, streakFor, tally, XP } from './engine.js';
import { addDays } from './dates.js';

// A tiny plan: week 1 = study days 1-5, review 6, rest 7; week 2 = day 8.
const plan = { id: 't', days: [
  ...[1, 2, 3, 4, 5].map(n => ({ day: n, week: 1, kind: 'study', read: [{}], problems: [['lc', 'p' + n, 'P' + n, '']], recall: ['q'] })),
  { day: 6, week: 1, kind: 'review', redo: [['lc', 'p1', 'P1']], recall: ['q'], video: 'v' },
  { day: 8, week: 2, kind: 'study', read: [{}], problems: [['lc', 'reverse-linked-list', 'R', '']], recall: ['q'] },
] };
const START = '2026-11-02';
const doneStudy = level => ({ read: { done: true }, problems: { [`lc:x`]: {} }, recall: { 0: { grade: 'yes' } } });
function fullDay(d, level = 'solo') {
  const s = { read: { done: true }, problems: {}, recall: {}, items: {} };
  for (const [src, id] of d.problems || d.redo || []) s.problems[`${src}:${id}`] = { level };
  (d.recall || []).forEach((_, i) => { s.recall[i] = { grade: 'yes' }; });
  if (d.video) s.items.video = '2026-11-07';
  return s;
}
const base = (extra = {}) => ({ version: 6, settings: { start: START }, days: {}, retry: {}, activity: {}, ...extra });

describe('levels', () => {
  it('starts at level 1 and grows quadratically', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(xpForLevel(2)).toBe(100);
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(30000).level).toBeGreaterThanOrEqual(24);
  });
});

describe('xp tally', () => {
  it('scores a complete study day', () => {
    const st = base({ days: { 1: fullDay(plan.days[0]) } });
    expect(tally(plan, st).xp).toBe(XP.read + XP.solo + XP.recall + XP.day);
  });
  it('weights problem levels', () => {
    const st = base({ days: { 1: { problems: { 'lc:p1': { level: 'hint' } } }, 2: { problems: { 'lc:p2': { level: 'solution' } } } } });
    expect(tally(plan, st).xp).toBe(XP.hint + XP.solution);
  });
  it('counts notes, quiz and solo retries', () => {
    const st = base({ days: { 1: { notesWords: 200, quiz: { score: 4, total: 5 } } }, retry: { 'lc:p1': { attempts: [{ level: 'solo' }, { level: 'hint' }] } } });
    expect(tally(plan, st).xp).toBe(XP.notes + 4 * XP.quizPerPoint + XP.retrySolo);
  });
  it('ignores unfinished problems', () => {
    expect(tally(plan, base({ days: { 1: { problems: { 'lc:p1': { startedAt: 1 } } } } })).xp).toBe(0);
  });
});

describe('streak and saves', () => {
  const activeDays = (...idx) => Object.fromEntries(idx.map(i => [addDays(START, i), 30]));
  it('counts consecutive active days and treats rest days as neutral', () => {
    // days 1..6 active, day 7 rest (no activity), day 8 active
    const s = streakInfo(plan, base({ activity: activeDays(0, 1, 2, 3, 4, 5, 7) }), addDays(START, 7));
    expect(s.current).toBe(7);
  });
  it('earns a save for a full week and spends it on a missed day', () => {
    // week 1 full -> +1 save; day 8 (index 7) missed; index 8 active
    const s = streakInfo(plan, base({ activity: activeDays(0, 1, 2, 3, 4, 5, 8) }), addDays(START, 8));
    expect(s.used).toEqual([addDays(START, 7)]);
    expect(s.current).toBe(7);
    expect(s.freezes).toBe(0);
  });
  it('breaks without a save', () => {
    const s = streakInfo(plan, base({ activity: activeDays(0, 2) }), addDays(START, 2));
    expect(s.current).toBe(1);
    expect(s.longest).toBe(1);
  });
  it('does not break on today before you study', () => {
    const s = streakInfo(plan, base({ activity: activeDays(0, 1) }), addDays(START, 2));
    expect(s.current).toBe(2);
  });
  it('caps saves at 2', () => {
    const long = { id: 'l', days: Array.from({ length: 27 }, (_, i) => i + 1).filter(n => n % 7).map(n => ({ day: n, week: Math.ceil(n / 7), kind: 'study' })) };
    const act = Object.fromEntries(Array.from({ length: 28 }, (_, i) => [addDays(START, i), 10]));
    expect(streakInfo(long, base({ activity: act }), addDays(START, 27)).freezes).toBe(2);
  });
});

describe('one streak source', () => {
  it('streakFor (plan-less) matches streakInfo on a v2-style plan', () => {
    const v2 = { ...plan, version: 2 };
    const st = base({ settings: { start: '2026-11-02', weekdays: [0, 1, 2, 3, 4] }, activity: Object.fromEntries([0, 1, 2, 3, 6, 7, 8].map(i => [addDays(START, i), 20])) });
    expect(streakFor(st, addDays(START, 8))).toEqual(streakInfo(v2, st, addDays(START, 8)));
  });
  it('doneAt counts as activity and no start means no streak', () => {
    expect(streakFor(base({ days: { 1: { doneAt: START } } }), START).current).toBe(1);
    expect(streakFor(base({ settings: {} }), START).current).toBe(0);
  });
});

describe('badges and rewards', () => {
  it('awards first-step and linked-list badges', () => {
    const st = base({ days: { 1: fullDay(plan.days[0]), 8: { problems: { 'lc:reverse-linked-list': { level: 'solo' } } } } });
    const g = computeGame(plan, st, START);
    const earned = g.badges.filter(b => b.earned).map(b => b.id);
    expect(earned).toContain('first-step');
    expect(earned).toContain('linked-list');
    expect(earned).not.toContain('phase-cpp');
  });
  it('evaluates user rewards', () => {
    const st = base({ days: { 1: { problems: { 'lc:p1': { level: 'solo' } } } }, rewards: { a: { title: 'قهوة', rule: { type: 'solved', value: 1 } }, b: { title: 'كيبورد', rule: { type: 'phase' } } } });
    const g = computeGame(plan, st, START);
    expect(g.rewards.find(r => r.id === 'a').earned).toBe(true);
    expect(g.rewards.find(r => r.id === 'b').earned).toBe(false);
  });
  it('awards the phase bonus when every day is done', () => {
    const days = Object.fromEntries(plan.days.map(d => [d.day, fullDay(d)]));
    const g = computeGame(plan, base({ days }), START);
    expect(g.phaseDone).toBe(true);
    expect(g.badges.find(b => b.id === 'phase-cpp').earned).toBe(true);
  });
});
