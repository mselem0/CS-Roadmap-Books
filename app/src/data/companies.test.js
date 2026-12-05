import { describe, it, expect } from 'vitest';
import { COMPANIES, companyById, allValues } from './companies.js';

describe('companies', () => {
  it('covers the six target companies', () => {
    expect(COMPANIES.map(c => c.id)).toEqual(['amazon', 'google', 'meta', 'apple', 'netflix', 'microsoft']);
    for (const c of COMPANIES) expect(c).toMatchObject({ verifiedOn: '2026-12' });
  });
  it('Amazon has the 16 Leadership Principles in official order', () => {
    const a = companyById('amazon');
    expect(a.values).toHaveLength(16);
    expect(a.values[0].en).toBe('Customer Obsession');
    expect(a.values[12].en).toBe('Have Backbone; Disagree and Commit');
    expect(a.values[15].en).toBe('Success and Scale Bring Broad Responsibility');
  });
  it('value ids are unique per company and each value has content', () => {
    for (const c of COMPANIES) {
      expect(new Set(c.values.map(x => x.id)).size).toBe(c.values.length);
      for (const x of c.values) {
        expect(x.sampleQs.length).toBeGreaterThanOrEqual(2);
        expect(x.ar && x.what && x.signals.length && x.redFlags.length).toBeTruthy();
      }
      expect(c.loop.length).toBeGreaterThan(0);
      expect(c.tips.length).toBeGreaterThan(0);
    }
  });
  it('all source URLs are https, and non-Amazon/Netflix loops are flagged approximate', () => {
    for (const c of COMPANIES) {
      expect(c.sources.length).toBeGreaterThan(0);
      for (const s of c.sources) expect(s.url.startsWith('https://')).toBe(true);
      expect(c.note).toMatch(/approximate/i);
    }
  });
  it('allValues tags companyId', () => {
    const all = allValues();
    expect(all.length).toBe(COMPANIES.reduce((n, c) => n + c.values.length, 0));
    expect(all.every(x => x.companyId)).toBe(true);
    expect(companyById('nope')).toBeNull();
  });
  it('Amazon tips mention the bar raiser', () => {
    expect(companyById('amazon').tips.join(' ')).toMatch(/Bar Raiser/);
  });
});
