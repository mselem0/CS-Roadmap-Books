import { describe, it, expect } from 'vitest';
import { upgrade, blank, merge, clearDayProgress, clearProgress, restoreProgress } from './store.js';

describe('progress corrections', () => {
  it('keeps a cleared day cleared when an older device syncs', () => {
    const old = blank();
    old.days[1] = { read: { done: true }, doneAt: '2026-11-30', minutes: 20, u: 10 };
    old.days[2] = { read: { done: true }, u: 11 };
    old.retry.a = { due: '2026-11-30', attempts: [], u: 10 };
    old.days[1].problems = { a: { level: 'solo' } };
    const corrected = structuredClone(old);
    clearDayProgress(corrected, 1, 20);
    for (const result of [merge(old, corrected), merge(corrected, old)]) {
      expect(result.days[1].read.done).toBeFalsy();
      expect(result.days[1].doneAt).toBeUndefined();
      expect(result.days[1].minutes).toBe(20);
      expect(result.days[2].read.done).toBe(true);
      expect(result.retry.a.cleared).toBe(true);
    }
  });
  it('reset survives stale sync both ways and preserves settings, notes annotations and rewards', () => {
    const old = blank();
    old.settings.start = '2026-11-01';
    old.days[1] = { read: { done: true }, u: 999 };
    old.activity['2026-11-30'] = 90;
    old.practice.log.a = { result: 'solo', u: 999 };
    old.annotations.a = { text: 'keep', u: 1 };
    old.rewards.a = { title: 'keep', u: 1 };
    const corrected = structuredClone(old);
    clearProgress(corrected, 1000);
    corrected.days[2] = { read: { done: true }, u: 1001 };
    for (const result of [merge(old, corrected), merge(corrected, old)]) {
      expect(result.days[1]).toBeUndefined();
      expect(result.days[2].read.done).toBe(true);
      expect(result.activity).toEqual({});
      expect(result.practice.log).toEqual({});
      expect(result.settings.start).toBe('2026-11-01');
      expect(result.annotations.a.text).toBe('keep');
      expect(result.rewards.a.title).toBe('keep');
      expect(result.timer.stopped).toBe(true);
    }
    expect(merge(corrected, corrected).days[2].read.done).toBe(true);
  });
});

describe('theme migration', () => {
  it('maps old themes to light/dark once the reset marker is set', () => {
    for (const [from, to] of [['night', 'dark'], ['ink', 'dark'], ['dark', 'dark'], ['paper', 'light'], ['sepia', 'light'], ['light', 'light'], ['system', 'system'], [undefined, 'system']]) {
      expect(upgrade({ settings: { theme: from, themeReset: 1 } }).settings.theme).toBe(to);
    }
  });
  it('forces light once for existing saved themes, then lets a dark choice stick', () => {
    const first = upgrade({ settings: { theme: 'night' } });
    expect(first.settings.theme).toBe('light');
    expect(first.settings.themeReset).toBe(1);
    first.settings.theme = 'dark'; // chosen later in settings
    expect(upgrade(first).settings.theme).toBe('dark');
    expect(upgrade({}).settings.theme).toBe('system'); // new default follows the OS
  });
  it('keeps an explicit muted choice and defaults new state to muted', () => {
    expect(upgrade({ settings: { muted: false } }).settings.muted).toBe(false);
    expect(upgrade({}).settings.muted).toBe(true);
  });
});


describe('curriculum and backup migration', () => {
  it('restores as a new generation and preserves current ink and settings', () => {
    const st = blank(), backup = blank();
    st.progressReset = 50; st.annotations.a = { text: 'new ink', u: 9 }; st.settings.theme = 'dark';
    backup.days[2000] = { read: { done: true }, minutes: 10, u: 1 };
    backup.assessments.cpp = { checks: { 0: true }, evidence: 'repo/test', u: 2 };
    restoreProgress(st, backup, 60);
    expect(st.progressReset).toBe(60);
    expect(st.days[2000].read.done).toBe(true);
    expect(st.assessments.cpp.evidence).toBe('repo/test');
    expect(st.annotations.a.text).toBe('new ink');
    expect(st.settings.theme).toBe('dark');
    expect(st.timer.stopped).toBe(true);
    expect(merge(backup, st).progressReset).toBe(60);
  });
  it('stale progress cannot return after reset but independent annotation edits survive', () => {
    const old = blank(), reset = blank();
    old.days[1] = { read: { done: true }, u: 100 }; old.annotations.a = { text: 'ink', u: 100 };
    clearProgress(reset, 50);
    expect(merge(reset, old).days).toEqual({});
    expect(merge(reset, old).annotations.a.text).toBe('ink');
  });
});

describe('lab designs sync', () => {
  const D = (u, extra = {}) => ({ id: 'a', name: 'x', graph: { nodes: [], edges: [] }, u, ...extra });
  it('is in blank and upgrade, merges by u and keeps tombstones', () => {
    expect(blank().lab).toEqual({ designs: {} });
    expect(upgrade({}).lab).toEqual({ designs: {} });
    const a = { ...blank(), lab: { designs: { a: D(1), b: D(5) } } }, b = { ...blank(), lab: { designs: { a: D(2, { deleted: true }), c: D(3) } } };
    for (const m of [merge(a, b), merge(b, a)]) {
      expect(m.lab.designs.a.deleted).toBe(true); expect(Object.keys(m.lab.designs).sort()).toEqual(['a', 'b', 'c']);
    }
  });
});
