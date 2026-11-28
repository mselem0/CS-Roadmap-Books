import { describe, it, expect } from 'vitest';
import { schedule, planSpan, plannedDate } from './plan.js';
import { addDays } from './dates.js';

const START = '2026-11-15', NOW = '2026-11-25';
const st = (extra = {}) => ({ version: 6, settings: { start: START, early: null }, days: {}, activity: {}, retry: {}, ...extra });
// Days 1-6, rest slot 7, days 8-10 (trailing rest slots up to 14); a day is done with solve + recall + video.
const plan2 = { id: 't', days: [1, 2, 3, 4, 5, 6, 8, 9, 10].map(n => ({ day: n, week: n < 7 ? 1 : 2, kind: 'review', redo: [['lc', 'p' + n, 'P', '']], recall: ['q'], video: 'v' })) };
const full = (n, doneAt) => ({ items: { video: true }, read: {}, problems: { ['lc:p' + n]: { level: 'solo' } }, recall: { 0: { grade: 'yes' } }, doneAt });

describe('schedule', () => {
  it('fresh start in the past: day 1 is today, plan shifted', () => {
    const s = schedule(plan2, st(), NOW);
    expect(s.current).toBe(1);
    expect(s.dates[1]).toBe(NOW);
    expect(s.gap).toBe(0);
    expect(s.originalFinish).toBe(plannedDate(START, 10));
    expect(s.finish).toBe(addDays(NOW, 9)); // 1..10 consecutive, rest slot 7 included
    expect(s.shifted).toBe(10);
  });
  it('fresh start in the future keeps the original dates', () => {
    const s = schedule(plan2, st({ settings: { start: '2026-12-01' } }), NOW);
    expect(s.dates[1]).toBe('2026-12-01');
    expect(s.dates[10]).toBe('2026-12-10');
    expect(s.shifted).toBe(0);
  });
  it('pause of 10 days then resume: gap detected, remaining days follow today', () => {
    const s = schedule(plan2, st({ activity: { '2026-11-15': 12 } }), NOW);
    expect(s.gap).toBe(10);
    expect(s.lastActive).toBe('2026-11-15');
    expect(s.dates[1]).toBe(NOW);
    expect(s.dates[6]).toBe(addDays(NOW, 5));
    expect(s.dates[7]).toBe(addDays(NOW, 6)); // rest slot
    expect(s.dates[8]).toBe(addDays(NOW, 7));
    expect(s.shifted).toBe(10);
  });
  it('completed days keep their date', () => {
    const s = schedule(plan2, st({ days: { 1: full(1, '2026-11-15'), 2: full(2, '2026-11-16') }, activity: { '2026-11-16': 60 } }), NOW);
    expect(s.dates[1]).toBe('2026-11-15');
    expect(s.dates[2]).toBe('2026-11-16');
    expect(s.current).toBe(3);
    expect(s.dates[3]).toBe(NOW);
    expect(s.gap).toBe(9);
  });
  it('day completed today pushes the current day to tomorrow', () => {
    const s = schedule(plan2, st({ days: { 1: full(1, NOW) }, activity: { [NOW]: 30 } }), NOW);
    expect(s.current).toBe(2);
    expect(s.dates[1]).toBe(NOW);
    expect(s.dates[2]).toBe(addDays(NOW, 1));
    expect(s.gap).toBe(0);
  });
  it('early start keeps the current day on today', () => {
    const s = schedule(plan2, st({ days: { 1: full(1, NOW) }, settings: { start: START, early: 2 } }), NOW);
    expect(s.dates[2]).toBe(NOW);
    expect(s.dates[3]).toBe(addDays(NOW, 1));
  });
  it('rest slots are preserved, including after a day finished today', () => {
    const days = Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [n, full(n, NOW)]));
    const s = schedule(plan2, st({ days }), NOW);
    expect(s.current).toBe(8);
    expect(s.dates[7]).toBe(addDays(NOW, 1)); // rest day
    expect(s.dates[8]).toBe(addDays(NOW, 2));
    expect(s.dates[10]).toBe(addDays(NOW, 4));
    expect(Object.keys(s.dates).length).toBe(planSpan(plan2));
  });
  it('finish date moves with the pause and never crashes when finished', () => {
    const days = Object.fromEntries(plan2.days.map(d => [d.day, full(d.day, '2026-11-20')]));
    const s = schedule(plan2, st({ days }), NOW);
    expect(s.current).toBeNull();
    expect(s.finish).toBe('2026-11-20');
    expect(s.dates[7]).toBe('2026-11-21');
  });
  it('tolerates a missing start', () => {
    const s = schedule(plan2, st({ settings: {} }), NOW);
    expect(s.dates[1]).toBe(NOW);
  });
});
