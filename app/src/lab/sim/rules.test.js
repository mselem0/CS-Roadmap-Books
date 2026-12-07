import { describe, it, expect } from 'vitest';
import { checkDesign } from './rules.js';
import { createSim } from './model.js';

const N = (id, type, params = {}) => ({ id, type, label: id, x: 0, y: 0, params });
const kinds = (g, ...a) => checkDesign(g, ...a).map(x => `${x.kind}:${x.nodeId}`);

describe('checkDesign', () => {
  it('flags several apps without an LB', () => {
    const g = { nodes: [N('c', 'client'), N('a', 'app'), N('b', 'app')], edges: [] };
    expect(checkDesign(g).some(x => x.kind === 'missing' && x.nodeId === null && /LB/.test(x.ar))).toBe(true);
    expect(checkDesign({ ...g, nodes: [...g.nodes, N('lb', 'lb')] }).some(x => /LB/.test(x.ar))).toBe(false);
  });
  it('flags a single db as SPOF until a replica exists', () => {
    const g = { nodes: [N('db', 'db')], edges: [] };
    expect(kinds(g)).toContain('spof:db');
    expect(kinds({ nodes: [N('db', 'db'), N('r', 'db', { role: 'replica' })], edges: [] })).not.toContain('spof:db');
  });
  it('flags missing cache for read-heavy clients', () => {
    const g = { nodes: [N('c', 'client', { readRatio: 0.9 })], edges: [] };
    expect(kinds(g)).toContain('missing:c');
    expect(kinds({ nodes: [...g.nodes, N('k', 'cache')], edges: [] })).not.toContain('missing:c');
    expect(kinds({ nodes: [N('c', 'client', { readRatio: 0.5 })], edges: [] })).not.toContain('missing:c');
  });
  it('flags a sync write path without a queue under a surge only', () => {
    const g = { nodes: [N('c', 'client', { readRatio: 0.5 }), N('a', 'app'), N('db', 'db')], edges: [{ from: 'c', to: 'a' }, { from: 'a', to: 'db' }] };
    expect(kinds(g)).not.toContain('consistency:c');
    expect(kinds(g, null, { surge: true })).toContain('consistency:c');
    const q = { nodes: [...g.nodes, N('q', 'queue')], edges: [{ from: 'c', to: 'a' }, { from: 'a', to: 'q' }, { from: 'q', to: 'db' }] };
    expect(kinds(q, null, { surge: true })).not.toContain('consistency:c');
  });
  it('flags nodes above 85% utilization from sim metrics', () => {
    const g = { nodes: [N('c', 'client', { qps: 900 }), N('a', 'app', { capacityRps: 1000 })], edges: [{ from: 'c', to: 'a' }] };
    const sim = createSim(g, { seed: 1 }); for (let i = 0; i < 100; i++) sim.step(100);
    expect(kinds(g, sim)).toContain('bottleneck:a');
  });
  it('flags a high-qps client without a rate limiter', () => {
    const g = { nodes: [N('c', 'client', { qps: 5000 })], edges: [] };
    expect(kinds(g)).toContain('missing:c');
    expect(kinds({ nodes: [...g.nodes, N('rl', 'ratelimiter')], edges: [] })).not.toContain('missing:c');
  });
});
