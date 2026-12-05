import { describe, it, expect } from 'vitest';
import { heatmap, heatLevel, cellLabel, monthName } from './heatmap.js';
import { addDays } from './dates.js';

const NOW = '2026-12-05'; // Saturday
const st = (activity = {}, extra = {}) => ({ settings: { start: '2026-11-01', weekdays: [0, 1, 2, 3, 4] }, activity, days: {}, ...extra });

describe('heatmap', () => {
  it('is a 53 x 7 grid ending in the week of today, Sunday first', () => {
    const h = heatmap(st(), NOW);
    expect(h.weeks).toHaveLength(53);
    expect(h.weeks.every(c => c.length === 7)).toBe(true);
    const last = h.weeks.at(-1);
    expect(last[0].date).toBe('2026-11-29'); // Sunday of the current week
    expect(last[6].date).toBe(NOW);
    expect(last[6].today).toBe(true);
    expect(h.weeks[0][0].date).toBe(addDays('2026-11-29', -7 * 52));
  });
  it('supports a compact 12 week range and marks future cells', () => {
    const h = heatmap(st(), '2026-12-02', 12); // Wednesday
    expect(h.weeks).toHaveLength(12);
    expect(h.weeks.at(-1).filter(c => c.future)).toHaveLength(3); // Thu Fri Sat
  });
  it('levels by minutes, with rest days flagged and totals summed', () => {
    const h = heatmap(st({ '2026-12-01': 20, '2026-12-02': 75, '2026-12-04': 200 }), NOW);
    const by = Object.fromEntries(h.weeks.flat().map(c => [c.date, c]));
    expect(by['2026-12-01'].level).toBe(1);
    expect(by['2026-12-02'].level).toBe(3);
    expect(by['2026-12-04'].level).toBe(4);
    expect(by['2026-12-04'].rest).toBe(true); // Friday
    expect(by['2026-12-03'].level).toBe(0);
    expect(h.activeDays).toBe(3);
    expect(h.totalMinutes).toBe(295);
  });
  it('counts a day with zero logged minutes or a finished stamp as active (level 1)', () => {
    const h = heatmap(st({ '2026-12-01': 0 }, { days: { 2: { doneAt: '2026-12-02' } } }), NOW);
    const by = Object.fromEntries(h.weeks.flat().map(c => [c.date, c]));
    expect(by['2026-12-01'].level).toBe(1);
    expect(by['2026-12-02'].active).toBe(true);
  });
  it('marks a date a ❄️ save covered', () => {
    const act = Object.fromEntries(['01', '02', '03', '04', '05', '06', '07', '08'].map(d => [`2026-11-${d}`, 30]));
    delete act['2026-11-08']; // week 1 (Nov 1-7) fully active -> save; Sun Nov 8 missed -> frozen
    const h = heatmap(st({ ...act, '2026-11-09': 30 }, { settings: { start: '2026-11-01', weekdays: [0, 1, 2, 3, 4, 5, 6] } }), '2026-11-09');
    expect(h.weeks.flat().find(c => c.date === '2026-11-08').frozen).toBe(true);
  });
  it('always labels the current month in Arabic, without crowding', () => {
    const h = heatmap(st(), NOW);
    expect(h.current.name).toBe('ديسمبر');
    const cur = h.months.at(-1);
    expect(cur.name).toBe('ديسمبر');
    for (let i = 1; i < h.months.length; i++) expect(h.months[i].col - h.months[i - 1].col).toBeGreaterThanOrEqual(3);
    expect(h.months.length).toBeGreaterThan(8);
  });
  it('labels cells in Arabic with Latin digits', () => {
    expect(cellLabel({ date: '2026-12-02', minutes: 75, active: true })).toBe('2 ديسمبر: 75 دقيقة مذاكرة');
    expect(cellLabel({ date: '2026-12-04', minutes: 0, active: false, rest: true })).toBe('4 ديسمبر: يوم راحة');
    expect(monthName('2026-01-09')).toBe('يناير');
    expect(heatLevel(0, false)).toBe(0);
  });
});
