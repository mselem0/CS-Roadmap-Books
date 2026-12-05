import { describe, it, expect } from 'vitest';
import { HINT_LEVELS, hintContext, hintRequestText, nextHintLevel } from './hint.js';

describe('hint ladder helpers', () => {
  it('unlocks one level at a time and ends after 5', () => {
    expect(nextHintLevel(0)).toBe(1);
    expect(nextHintLevel(3)).toBe(4);
    expect(nextHintLevel(5)).toBeNull();
    expect(HINT_LEVELS.map(l => l.name)).toEqual(['اتجاه', 'الفكرة', 'خطوات', 'مراجعة كودك', 'الحل']);
  });
  it('only sends code at level 4 and confirmSolution at level 5', () => {
    const p = { src: 'cf', id: '4A', name: 'Watermelon' };
    expect(hintContext({}, { problem: p, level: 2, code: 'x' }).code).toBeUndefined();
    expect(hintContext({}, { problem: p, level: 4, code: 'int x;' }).code).toBe('int x;');
    expect(hintContext({}, { problem: p, level: 5 }).confirmSolution).toBe(false);
    expect(hintContext({}, { problem: p, level: 5, confirm: true })).toMatchObject({ confirmSolution: true, level: 5, hintLevel: 5 });
  });
  it('builds request text', () => {
    expect(hintRequestText(1, 'W')).toContain('اتجاه');
  });
});
