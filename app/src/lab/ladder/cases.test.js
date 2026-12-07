import { describe, it, expect } from 'vitest';
import { CASES, caseById, fmtUsers, TEMPLATES, sanitizeGraph } from './cases.js';
import { simulate, NODE_TYPES } from '../sim/model.js';

describe('scale ladder cases', () => {
  it('has the six cases with 5-7 steps each', () => {
    expect(CASES.map(c => c.id)).toEqual(['url-shortener', 'news-feed', 'chat', 'rate-limiter', 'notifications', 'video']);
    for (const c of CASES) { expect(c.steps.length).toBeGreaterThanOrEqual(5); expect(c.steps.length).toBeLessThanOrEqual(7); expect(caseById(c.id)).toBe(c); }
  });
  for (const c of CASES) for (const [i, s] of c.steps.entries()) {
    it(`${c.id} step ${i + 1}: valid graph and a real bottleneck`, () => {
      const ids = new Set(s.graph.nodes.map(n => n.id));
      expect(ids.size).toBe(s.graph.nodes.length);
      for (const n of s.graph.nodes) { expect(NODE_TYPES[n.type]).toBeTruthy(); expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true); }
      for (const e of s.graph.edges) { expect(ids.has(e.from) && ids.has(e.to)).toBe(true); }
      expect(s.graph.nodes.some(n => n.type === 'client')).toBe(true);
      expect(s.predictOptions).toContain(s.answer); expect(s.predictOptions).toContain('none');
      for (const o of s.predictOptions) expect(o === 'none' || ids.has(o)).toBe(true);
      expect(s.problem && s.fix && s.tradeoff && /^sys\./.test(s.lesson) && s.users > 0 && s.qps > 0).toBeTruthy();
      const m = simulate(s.graph, { seconds: 20, chaos: s.chaos });
      if (s.chaos?.kill) { expect(s.chaos.kill).toContain(s.answer); expect(m.errorRate).toBeGreaterThan(0.05); }
      else { expect(m.bottleneck).toBe(s.answer); expect(m.nodes[s.answer].util).toBeGreaterThan(1); }
    });
  }
  it('formats user counts', () => { expect(fmtUsers(50000)).toBe('50K'); expect(fmtUsers(2500000)).toBe('2.5M'); expect(fmtUsers(900)).toBe('900'); });
  it('templates are valid, simulate, and sanitize round-trips', () => {
    for (const t of TEMPLATES) { expect(sanitizeGraph(t.graph)).toEqual(sanitizeGraph(JSON.parse(JSON.stringify(t.graph)))); expect(simulate(t.graph, { seconds: 5 }).p50).toBeGreaterThan(0); }
  });
  it('sanitizeGraph drops junk', () => {
    expect(sanitizeGraph(null)).toBeNull(); expect(sanitizeGraph({ nodes: [{ id: 'a', type: 'nope' }] })).toBeNull();
    const g = sanitizeGraph({ nodes: [{ id: 'a', type: 'client', params: { qps: 'x', evil: 1, readRatio: 0.5 } }, { id: 'a', type: 'app' }, { id: 'b', type: 'app', x: NaN }], edges: [{ from: 'a', to: 'b' }, { from: 'a', to: 'zz' }, { from: 'a', to: 'a' }, { from: 'a', to: 'b' }] });
    expect(g.nodes.map(x => x.id)).toEqual(['a', 'b']); expect(g.nodes[0].params).toEqual({ readRatio: 0.5 }); expect(g.nodes[1].x).toBe(0); expect(g.edges).toEqual([{ from: 'a', to: 'b' }]);
  });
});

import { describe as d2, it as i2, expect as e2 } from 'vitest';
d2('ladder copy', () => { i2('uses Latin digits only', () => { e2(JSON.stringify(CASES.map(c => [c.ar, c.blurb, c.steps.map(s => [s.problem, s.fix, s.tradeoff])]))).not.toMatch(/[٠-٩]/); }); });
