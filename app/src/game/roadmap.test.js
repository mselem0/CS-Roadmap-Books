import { describe, it, expect } from 'vitest';
import { roadmap, timeline, laforeChapter, weekStart } from './roadmap.js';

const st = (extra = {}) => ({ version: 6, settings: { start: '2026-11-15' }, days: {}, activity: {}, retry: {}, ...extra });
const study = (day, from, week = 1, book = 'lafore') => ({ day, week, kind: 'study', title: 'T' + day, read: [{ book, from, to: from + 5 }], problems: [['lc', 'a' + day, 'A' + day, '']], recall: ['q'] });
const plan = { id: 'v', days: [study(1, 56), study(2, 70), study(3, 110), { day: 4, week: 1, kind: 'review', title: 'R', redo: [['lc', 'a1', 'A1', '']], recall: ['q'], video: 'v' }, { day: 5, week: 2, kind: 'practice', title: 'P', problems: [['lc', 'z', 'Z', '']], recall: ['q'] }, study(6, 5, 2, 'modern'), { day: 7, week: 2, kind: 'project', title: 'Proj', recall: ['q'] }] };
const phases = { phases: [{ n: 1, title: 'C++', weeks: 1, volume: 'v' }, { n: 2, title: 'DS', weeks: 2, outline: [{ id: 'a', title: 'A', estDays: 5 }, { id: 'b', title: 'B', estDays: 7 }] }] };
const full = (n, doneAt, at = doneAt) => ({ read: { done: true }, problems: { ['lc:a' + n]: { level: 'solo', minutes: 10, at } }, recall: { 0: { grade: 'yes' } }, doneAt, minutes: 30 });
const NOW = '2026-11-20';

describe('laforeChapter / weekStart', () => {
  it('maps pages to chapters', () => { expect(laforeChapter(55)).toBe(2); expect(laforeChapter(100)).toBe(2); expect(laforeChapter(101)).toBe(3); expect(laforeChapter(760)).toBe(15); });
  it('weeks start Saturday', () => { expect(weekStart('2026-11-28')).toBe('2026-11-28'); expect(weekStart('2026-12-04')).toBe('2026-11-28'); });
});

describe('roadmap', () => {
  it('empty state: nothing done, first unit active, totals include later phases', () => {
    const r = roadmap(plan, phases, st(), NOW);
    expect(r.percent).toBe(0); expect(r.doneDays).toBe(0);
    expect(r.totalDays).toBe(7 + 12); expect(r.dayNo).toBe(1);
    expect(r.phases[0].status).toBe('active'); expect(r.phases[0].children[0].status).toBe('active');
    expect(r.currentPhase).toBe(1);
  });
  it('groups days into units by chapter, review week, practice, project, modern', () => {
    const u = roadmap(plan, phases, st(), NOW).phases[0].children;
    expect(u.map(x => x.title)).toEqual(['Lafore ف2', 'Lafore ف3', 'مراجعة الأسبوع 1', 'يوم مسائل', 'Modern C++', 'المشروع']);
    expect(u[0].children.map(d => d.day)).toEqual([1, 2]);
  });
  it('partial progress gives status, percent, minutes, problems', () => {
    const r = roadmap(plan, phases, st({ days: { 1: full(1, '2026-11-16'), 2: { problems: { 'lc:a2': { level: 'hint', at: '2026-11-17' } }, minutes: 5 } } }), NOW);
    const ph = r.phases[0], ch2 = ph.children[0];
    expect(ch2.children[0].status).toBe('done'); expect(ch2.children[1].status).toBe('active');
    expect(ch2.status).toBe('active'); expect(ch2.doneDays).toBe(1);
    expect(ch2.percent).toBeGreaterThan(50); expect(ch2.percent).toBeLessThan(100);
    expect(ch2.minutes).toBe(35); expect(ch2.problems).toEqual({ solo: 1, hint: 1, solution: 0, total: 2 });
    expect(r.doneDays).toBe(1); expect(r.dayNo).toBe(2); expect(r.percent).toBeGreaterThan(0); expect(r.percent).toBeLessThan(10);
  });
  it('completed unit carries done date; later phases stay todo with note', () => {
    const r = roadmap(plan, phases, st({ days: { 1: full(1, '2026-11-16'), 2: full(2, '2026-11-17') } }), NOW);
    const ch2 = r.phases[0].children[0];
    expect(ch2.status).toBe('done'); expect(ch2.percent).toBe(100); expect(ch2.doneAt).toBe('2026-11-17');
    const p2 = r.phases[1];
    expect(p2.status).toBe('todo'); expect(p2.estDays).toBe(12); expect(p2.children).toHaveLength(2); expect(p2.children[0].note).toMatch(/هيتفصّل/);
  });
});

describe('timeline', () => {
  const state = st({
    days: { 1: { ...full(1, '2026-11-16'), quiz: { score: 4, total: 5, at: '2026-11-16' }, notesWords: 120 }, 2: full(2, '2026-11-17', '2026-11-16') },
    activity: { '2026-11-16': 90, '2026-11-17': 40, '2026-11-24': 20 },
    retry: { 'lc:a1': { name: 'A1', attempts: [{ level: 'solo', at: '2026-11-24' }] } },
  });
  it('empty', () => { const t = timeline(plan, st()); expect(t.dates).toEqual([]); expect(t.weeks).toEqual([]); });
  it('groups by date newest first with problems, quizzes, notes', () => {
    const t = timeline(plan, state);
    expect(t.dates.map(d => d.date)).toEqual(['2026-11-24', '2026-11-17', '2026-11-16']);
    const d16 = t.dates[2];
    expect(d16.days.map(x => x.day)).toEqual([1]); expect(d16.minutes).toBe(90);
    expect(d16.problems.solo).toBe(2); expect(d16.quizzes[0].score).toBe(4); expect(d16.notes[0].words).toBe(120);
    expect(t.dates[0].problems.solo).toBe(1); expect(t.dates[0].problems.items[0].retry).toBe(true);
  });
  it('week and month totals', () => {
    const t = timeline(plan, state);
    expect(t.weeks.map(w => w.key)).toEqual(['2026-11-21', '2026-11-14']);
    expect(t.weeks[1].minutes).toBe(130); expect(t.weeks[1].daysDone).toBe(2);
    expect(t.months).toHaveLength(1); expect(t.months[0].minutes).toBe(150); expect(t.months[0].problems.total).toBe(3);
  });
});
