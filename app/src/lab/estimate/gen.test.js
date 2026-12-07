import { describe, it, expect } from 'vitest';
import { generate, grade, parseNumber, KINDS } from './gen.js';

describe('estimate generator', () => {
  it('is deterministic and covers every kind', () => {
    expect(generate(5, 'qps')).toEqual(generate(5, 'qps'));
    for (const k of KINDS) {
      const g = generate(11, k);
      expect(g.kind).toBe(k); expect(g.answer).toBeGreaterThan(0); expect(g.unit).toBeTruthy();
      expect(g.prompt).toMatch(/[؀-ۿ]/); expect(g.steps.length).toBeGreaterThanOrEqual(2); expect(Object.keys(g.givens).length).toBeGreaterThan(0);
    }
    expect(KINDS).toContain(generate(3).kind);
  });
  it('qps answer matches the givens', () => {
    const g = generate(2, 'qps');
    expect(g.answer).toBeCloseTo(g.givens.dau * g.givens.perUser / 86400, 6);
  });
  it('parses numbers with suffixes', () => {
    expect(parseNumber('1.2M')).toBe(1.2e6); expect(parseNumber('3e6')).toBe(3e6); expect(parseNumber('500k')).toBe(5e5);
    expect(parseNumber('2TB')).toBe(2e12); expect(parseNumber('1,000')).toBe(1000); expect(parseNumber('3 GB')).toBe(3e9);
    expect(parseNumber('abc')).toBeNaN(); expect(parseNumber('')).toBeNaN();
  });
  it('grades by factor', () => {
    expect(grade(1000, 1900)).toBe('exact'); expect(grade(1000, 600)).toBe('exact');
    expect(grade(1000, '5k')).toBe('close'); expect(grade(1000, 150)).toBe('close');
    expect(grade(1000, 1e5)).toBe('off'); expect(grade(1000, 'x')).toBe('off'); expect(grade(1000, 0)).toBe('off');
  });
});
