import { describe, it, expect } from 'vitest';
import { upgrade } from './store.js';

describe('theme migration', () => {
  it('maps old themes to light/dark once the reset marker is set', () => {
    for (const [from, to] of [['night', 'dark'], ['ink', 'dark'], ['dark', 'dark'], ['paper', 'light'], ['sepia', 'light'], [undefined, 'light']]) {
      expect(upgrade({ settings: { theme: from, themeReset: 1 } }).settings.theme).toBe(to);
    }
  });
  it('forces light once for existing saved themes, then lets a dark choice stick', () => {
    const first = upgrade({ settings: { theme: 'night' } });
    expect(first.settings.theme).toBe('light');
    expect(first.settings.themeReset).toBe(1);
    first.settings.theme = 'dark'; // chosen later in settings
    expect(upgrade(first).settings.theme).toBe('dark');
    expect(upgrade({}).settings.theme).toBe('light');
  });
  it('keeps an explicit muted choice and defaults new state to muted', () => {
    expect(upgrade({ settings: { muted: false } }).settings.muted).toBe(false);
    expect(upgrade({}).settings.muted).toBe(true);
  });
});
