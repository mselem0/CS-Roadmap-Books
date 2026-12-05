import { describe, it, expect } from 'vitest';
import { blank } from '../sync/store.js';
import { mergeBackup, summarizeMerge, summaryText } from './backup.js';

const mk = (over = {}) => { const s = blank(); s.settings.start = '2026-12-01'; return Object.assign(s, over); };
const day = (extra = {}) => ({ items: {}, read: {}, problems: {}, recall: {}, u: 10, ...extra });

describe('mergeBackup', () => {
  it('adds days, problems and stories from the other device and reports them', () => {
    const cur = mk({ days: { 1: day({ problems: { 'lc:a': { level: 'solo', u: 10 } } }) } });
    const file = mk({
      days: { 1: day({ u: 20, problems: { 'lc:a': { level: 'solo', u: 10 }, 'lc:b': { level: 'hint', u: 20 } } }), 2: day({ u: 5, read: { done: true } }) },
      activity: { '2026-12-02': 40 },
    });
    file.practice.stories = { s1: { title: 'Led a migration', u: 30 } };
    const { merged, summary } = mergeBackup(cur, file);
    expect(merged.days[2].read.done).toBe(true);
    expect(merged.days[1].problems['lc:b'].level).toBe('hint');
    expect(merged.practice.stories.s1.title).toBe('Led a migration');
    expect(summary).toMatchObject({ days: 2, problems: 1, stories: 1, minutes: 40 });
    expect(summaryText(summary)).toBe('2 يوم · 1 مسألة · 1 قصة · 40 دقيقة إضافية');
  });
  it('keeps the newer entry per key and never touches this device settings or timer', () => {
    const cur = mk({ days: { 1: day({ u: 50, minutes: 90 }) }, timer: { stopped: true, u: 9 } });
    cur.settings.theme = 'dark'; cur.settings.u = 5;
    const file = mk({ days: { 1: day({ u: 40, minutes: 10 }) }, timer: { day: 3, running: true, u: 99 } });
    file.settings.theme = 'light'; file.settings.u = 999;
    const { merged, summary } = mergeBackup(cur, file);
    expect(merged.days[1].minutes).toBe(90);
    expect(merged.settings.theme).toBe('dark');
    expect(merged.timer).toEqual({ stopped: true, u: 9 });
    expect(summary.total).toBe(0);
    expect(summaryText(summary)).toContain('مفيش جديد');
  });
  it('does not mutate the current state and rejects invalid files', () => {
    const cur = mk(); const before = JSON.stringify(cur);
    mergeBackup(cur, mk({ days: { 4: day() } }));
    expect(JSON.stringify(cur)).toBe(before);
    expect(() => mergeBackup(cur, { version: 9 })).toThrow('صيغة النسخة غير مدعومة');
    expect(() => mergeBackup(cur, mk(), 20_000_000)).toThrow('ملف كبير');
  });
  it('summarizeMerge counts retry and practice-log changes as problems', () => {
    const a = mk(), b = mk(); b.retry['lc:x'] = { level: 'solo', u: 3, attempts: [] }; b.practice.log['lc:y'] = { u: 4 };
    expect(summarizeMerge(a, b).problems).toBe(2);
  });
});
