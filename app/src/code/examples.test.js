import { describe, it, expect } from 'vitest';
import { EXAMPLES, TEMPLATES, parseArgs, parseExpected, shiftError, shiftSteps, firstBreakStep, normLang } from './examples.js';

describe('code studio helpers', () => {
  it('ships six examples in both languages', () => {
    expect(EXAMPLES.length).toBe(6);
    for (const e of EXAMPLES) { expect(e.cpp).toContain('main'); expect(e.python.length).toBeGreaterThan(20); }
    expect(TEMPLATES.cpp).toContain('main');
  });
  it('parses args and expected as JSON', () => {
    expect(parseArgs('[2,7],9')).toEqual({ ok: true, args: [[2, 7], 9] });
    expect(parseArgs('').args).toEqual([]);
    expect(parseArgs('[1,').ok).toBe(false);
    expect(parseExpected('[0,1]')).toEqual({ ok: true, value: [0, 1] });
    expect(parseExpected('nope').ok).toBe(false);
  });
  it('shifts lines by the prelude size', () => {
    expect(shiftError({ line: 7, kind: 'runtime' }, 3).line).toBe(4);
    expect(shiftError({ line: 2 }, 3).line).toBeNull();
    const s = shiftSteps([{ line: 2, stack: [] }, { line: 5, stack: [{ line: 5 }] }], 3);
    expect(s).toHaveLength(1); expect(s[0].line).toBe(2); expect(s[0].stack[0].line).toBe(2);
  });
  it('finds the first breakpoint step', () => {
    const steps = [{ line: 1 }, { line: 2 }, { line: 3 }, { line: 2 }];
    expect(firstBreakStep(steps, [2])).toBe(1);
    expect(firstBreakStep(steps, [2], 2)).toBe(3);
    expect(firstBreakStep(steps, [9])).toBe(-1);
    expect(normLang('c++')).toBe('cpp'); expect(normLang('py')).toBe('python'); expect(normLang('js')).toBeNull();
  });
});
