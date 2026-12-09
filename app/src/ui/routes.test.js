import { describe, it, expect } from 'vitest';
import { parseHash, formatHash, normalizeUiPatch, planDepth, interviewDepth, labDepth, codeDepth, TABS } from './routes.js';

describe('routes', () => {
  it('has the four tabs in order', () => expect(TABS.map(t => t.id)).toEqual(['today', 'plan', 'practice', 'notes']));
  it('migrates old screen ids', () => {
    expect(normalizeUiPatch({ screen: 'journey' }).screen).toBe('today');
    expect(normalizeUiPatch({ screen: 'settings' }).screen).toBe('today');
    expect(normalizeUiPatch({ screen: 'me' })).toEqual({ screen: 'today', account: true, noteDay: null });
    expect(normalizeUiPatch({ screen: 'plan', stage: 'x' })).toEqual({ screen: 'plan', stage: 'x', planDay: null, noteDay: null });
    expect(normalizeUiPatch({ screen: 'plan', stage: 'x', planDay: 'y', noteDay: null })).toEqual({ screen: 'plan', stage: 'x', planDay: 'y', noteDay: null });
    expect(normalizeUiPatch({ panel: 'chat' })).toEqual({ panel: 'chat' });
  });
  it('parses hashes', () => {
    expect(parseHash('#/today')).toEqual({ screen: 'today', account: false });
    expect(parseHash('#/plan/ds')).toEqual({ screen: 'plan', stage: 'ds', planDay: null, account: false });
    expect(parseHash('#/plan/ds/ds-3')).toEqual({ screen: 'plan', stage: 'ds', planDay: 'ds-3', account: false });
    expect(parseHash('#/plan')).toEqual({ screen: 'plan', stage: null, planDay: null, account: false });
    expect(parseHash('#/study/12')).toEqual({ screen: 'study', viewDay: 12, account: false });
    expect(parseHash('#/notes')).toEqual({ screen: 'notes', noteDay: null, account: false });
    expect(parseHash('#/notes/12')).toEqual({ screen: 'notes', noteDay: 12, account: false });
    expect(parseHash('#/practice')).toEqual({ screen: 'practice', interview: false, company: null, lab: false, labCase: null, code: false, codeSlug: null, account: false });
    expect(parseHash('#/practice/interview')).toEqual({ screen: 'practice', interview: true, company: null, lab: false, labCase: null, code: false, codeSlug: null, account: false });
    expect(parseHash('#/practice/interview/amazon')).toEqual({ screen: 'practice', interview: true, company: 'amazon', lab: false, labCase: null, code: false, codeSlug: null, account: false });
    expect(formatHash({ screen: 'practice', interview: true, company: 'google' })).toBe('#/practice/interview/google');
    expect(formatHash({ screen: 'practice', interview: true })).toBe('#/practice/interview');
    expect(interviewDepth({ interview: true, company: 'meta' })).toBe(2);
    expect(parseHash('#/account')).toEqual({ account: true });
    expect(parseHash('')).toBeNull();
    expect(parseHash('#/nope')).toBeNull();
  });
  it('routes Code Studio and problem mode', () => {
    expect(parseHash('#/practice/code')).toEqual({ screen: 'practice', interview: false, company: null, lab: false, labCase: null, code: true, codeSlug: null, account: false });
    expect(parseHash('#/practice/code/two-sum')).toMatchObject({ code: true, codeSlug: 'two-sum' });
    expect(formatHash({ screen: 'practice', code: true })).toBe('#/practice/code');
    expect(formatHash({ screen: 'practice', code: true, codeSlug: 'two-sum' })).toBe('#/practice/code/two-sum');
    expect(formatHash({ screen: 'practice', code: false })).toBe('#/practice');
    expect(codeDepth({})).toBe(0); expect(codeDepth({ code: true })).toBe(1); expect(codeDepth({ code: true, codeSlug: 'x' })).toBe(2);
    expect(normalizeUiPatch({ screen: 'practice', interview: false, company: null })).toMatchObject({ code: false, codeSlug: null });
  });
  it('routes the system design lab and its ladder cases', () => {
    expect(parseHash('#/practice/lab')).toEqual({ screen: 'practice', interview: false, company: null, lab: true, labCase: null, code: false, codeSlug: null, account: false });
    expect(parseHash('#/practice/lab/ladder/chat')).toMatchObject({ lab: true, labCase: 'chat' });
    expect(parseHash('#/practice/lab/nope')).toMatchObject({ lab: true, labCase: null });
    expect(formatHash({ screen: 'practice', lab: true })).toBe('#/practice/lab');
    expect(formatHash({ screen: 'practice', lab: true, labCase: 'url-shortener' })).toBe('#/practice/lab/ladder/url-shortener');
    expect(formatHash({ screen: 'practice', lab: false })).toBe('#/practice');
    expect(labDepth({})).toBe(0); expect(labDepth({ lab: true })).toBe(1); expect(labDepth({ lab: true, labCase: 'x' })).toBe(2);
    expect(normalizeUiPatch({ screen: 'practice', interview: false, company: null })).toMatchObject({ lab: false, labCase: null });
  });
  it('computes plan push depth', () => {
    expect(planDepth({})).toBe(0);
    expect(planDepth({ stage: 'a' })).toBe(1);
    expect(planDepth({ stage: 'a', planDay: 'b' })).toBe(2);
  });
  it('round-trips ui state', () => {
    for (const ui of [{ screen: 'today' }, { screen: 'plan', stage: 'alg' }, { screen: 'plan', stage: 'alg', planDay: 'alg-2' }, { screen: 'practice' }, { screen: 'notes' }, { screen: 'notes', noteDay: 9 }, { screen: 'study', viewDay: 7 }]) {
      const back = parseHash(formatHash(ui));
      expect(back).toMatchObject(ui);
    }
    expect(formatHash({ screen: 'plan', account: true })).toBe('#/account');
    expect(formatHash({ screen: 'weird' })).toBe('#/today');
  });
});
