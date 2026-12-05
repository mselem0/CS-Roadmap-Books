import { describe, it, expect } from 'vitest';
import { initCard, review, retrievability, nextInterval, gradeFor, cardFromLegacy, attemptLevelFromHint, W, dueReviews, gradeRecall, cardFromRecall } from './fsrs.js';

const D = '2026-11-02';
describe('FSRS-5 core', () => {
  it('has the 19 default weights and 90% retrievability at interval == stability', () => {
    expect(W).toHaveLength(19);
    const c = { ...review(initCard(D), 3, D) };
    expect(nextInterval(c.stability)).toBe(Math.round(c.stability));
    expect(retrievability({ ...c, last: D }, '2026-11-05')).toBeCloseTo(0.9, 1);
  });
  it('first grades set stability w0..w3 and Easy > Good > Hard > Again', () => {
    const iv = g => review(initCard(D), g, D).stability;
    expect(iv(1)).toBeLessThan(iv(2)); expect(iv(2)).toBeLessThan(iv(3)); expect(iv(3)).toBeLessThan(iv(4));
  });
  it('Good grows the interval, Again shrinks it', () => {
    let c = review(initCard(D), 3, D), date = c.due;
    const first = c.interval;
    c = review(c, 3, date); expect(c.interval).toBeGreaterThan(first);
    const grown = c.interval; date = c.due;
    const lapsed = review(c, 1, date);
    expect(lapsed.interval).toBeLessThan(grown);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.stability).toBeLessThan(c.stability);
    expect(lapsed.difficulty).toBeGreaterThan(c.difficulty);
  });
  it('never mutates the input and clamps difficulty', () => {
    const c = review(initCard(D), 1, D), snap = structuredClone(c);
    review(c, 3, c.due);
    expect(c).toEqual(snap);
    let x = c; for (let i = 0; i < 40; i++) x = review(x, 1, x.due);
    expect(x.difficulty).toBeLessThanOrEqual(10);
  });
  it('maps attempts to grades and hint levels to attempt levels', () => {
    expect(gradeFor('solo', { accepted: true })).toBe(3);
    expect(gradeFor('solo', { accepted: true, minutes: 5 })).toBe(4);
    expect(gradeFor('solo', { accepted: true, aiHelp: true })).toBe(2);
    expect(gradeFor('hint', { accepted: true })).toBe(2);
    expect(gradeFor('solution', {})).toBe(1);
    expect(gradeFor('fail', {})).toBe(1);
    expect(gradeFor('solo', { accepted: false })).toBe(1);
    expect([0, undefined, 1, 4, 5].map(attemptLevelFromHint)).toEqual(['solo', 'solo', 'hint', 'hint', 'solution']);
  });
  it('migrates the old 1/7/21 ladder into stability = last interval', () => {
    expect(cardFromLegacy({ level: 'solo', due: '2026-11-10', rest: [7, 21] })).toMatchObject({ stability: 1, reps: 1, last: '2026-11-09' });
    expect(cardFromLegacy({ level: 'hint', due: '2026-11-10', rest: [21] })).toMatchObject({ stability: 7, reps: 2, last: '2026-11-03' });
    expect(cardFromLegacy({ level: 'fail', due: '2026-11-10', rest: [] }).lapses).toBe(1);
  });
});

describe('dueReviews', () => {
  const plan = { days: [{ day: 1, id: 'a', problems: [['lc', 'x', 'X']], recall: ['q0', 'q1'] }] };
  it('lists plan retries, log entries and recall, most forgotten first, one row per problem', () => {
    const st = {
      retry: { 'lc:x': { src: 'lc', id: 'x', name: 'X', level: 'fail', due: '2026-11-03', rest: [7, 21], attempts: [] }, 'lc:y': { src: 'lc', id: 'y', name: 'Y', level: 'solo', due: '2026-11-20', rest: [], attempts: [] }, 'lc:z': { src: 'lc', id: 'z', name: 'Z', cleared: '2026-11-01', attempts: [] } },
      practice: { log: { a: { name: 'X again', url: 'https://leetcode.com/problems/x/', result: 'fail', due: '2026-11-04', at: D } }, mocks: {}, stories: {}, prep: {} },
      days: { 1: { u: 1, doneAt: D, recall: { 0: { grade: 'no' }, 1: { grade: 'yes', card: review(initCard('2026-11-05'), 3, '2026-11-05') } } } },
    };
    const rows = dueReviews(st, plan, '2026-11-10');
    expect(rows.map(r => r.key)).toEqual(['recall:1:0', 'lc:x', 'recall:1:1']);
    expect(rows[0].retrievability).toBeLessThan(rows[1].retrievability);
    expect(rows.every(r => r.retrievability <= 1)).toBe(true);
    expect(dueReviews(st, plan, '2026-11-02')).toEqual([]);
    expect(dueReviews(st, plan, '2026-11-25').map(r => r.key)).toContain('lc:y');
  });
  it('gradeRecall schedules a card and toggling off clears it; legacy grades derive one', () => {
    const st = { days: { 1: { recall: { 0: { grade: 'yes' } }, u: 1, doneAt: D } } };
    expect(cardFromRecall(st.days[1].recall[0], st.days[1])).toMatchObject({ reps: 1, last: D });
    gradeRecall(st, 1, 0, 'partly', { date: '2026-11-09', now: 50 });
    expect(st.days[1].recall[0].card.reps).toBe(2);
    expect(st.days[1].u).toBe(50);
    gradeRecall(st, 1, 1, 'no', { date: '2026-11-09', now: 60 });
    expect(st.days[1].recall[1].card.interval).toBe(1);
    gradeRecall(st, 1, 1, null, { now: 70 });
    expect(st.days[1].recall[1].card).toBeUndefined();
  });
});
