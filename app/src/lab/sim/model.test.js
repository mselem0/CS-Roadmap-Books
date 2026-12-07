import { describe, it, expect } from 'vitest';
import { simulate, createSim, NODE_TYPES } from './model.js';

const N = (id, type, params = {}) => ({ id, type, label: id, x: 0, y: 0, params });
const E = (from, to) => ({ from, to });
const base = (qps = 300, extra = {}) => ({
  nodes: [N('c', 'client', { qps, readRatio: 0.8 }), N('app', 'app', { capacityRps: 2000, ms: 10 }), N('db', 'db', { capacityRps: 1000, readMs: 5, writeMs: 15 }), ...(extra.nodes || [])],
  edges: [E('c', 'app'), E('app', 'db'), ...(extra.edges || [])],
});

describe('sim model', () => {
  it('exposes the node types', () => {
    expect(Object.keys(NODE_TYPES)).toEqual(['client', 'cdn', 'lb', 'app', 'cache', 'db', 'queue', 'worker', 'store', 'ratelimiter']);
    for (const t of Object.values(NODE_TYPES)) expect(t.ar && t.en && t.icon && t.params && t.cost >= 0).toBeTruthy();
  });
  it('is deterministic with a seed and differs across seeds', () => {
    const a = simulate(base(), { seconds: 10, seed: 7 }), b = simulate(base(), { seconds: 10, seed: 7 }), c = simulate(base(), { seconds: 10, seed: 8 });
    expect(a).toEqual(b); expect(a).not.toEqual(c);
  });
  it('utilization rises with qps', () => {
    const lo = simulate(base(100), { seconds: 15 }), hi = simulate(base(600), { seconds: 15 });
    expect(hi.nodes.db.util).toBeGreaterThan(lo.nodes.db.util * 3);
    expect(hi.p99).toBeGreaterThan(lo.p99);
  });
  it('a cache lowers db rps and p99', () => {
    const plain = simulate(base(800), { seconds: 20 });
    const cached = simulate({ nodes: [N('c', 'client', { qps: 800 }), N('app', 'app', { capacityRps: 2000, ms: 10 }), N('cache', 'cache', { hitRatio: 0.9 }), N('db', 'db')], edges: [E('c', 'app'), E('app', 'cache'), E('cache', 'db')] }, { seconds: 20 });
    expect(cached.nodes.db.rps).toBeLessThan(plain.nodes.db.rps * 0.6);
    expect(cached.p99).toBeLessThan(plain.p99);
  });
  it('killing the only db makes the error rate high', () => {
    const m = simulate(base(300), { seconds: 10, chaos: { kill: ['db'] } });
    expect(m.errorRate).toBeGreaterThan(0.9);
    expect(simulate(base(300), { seconds: 10 }).errorRate).toBeLessThan(0.05);
  });
  it('a replica halves the primary read load', () => {
    const one = simulate(base(800), { seconds: 20 });
    const two = simulate(base(800, { nodes: [N('r', 'db', { role: 'replica' })], edges: [E('db', 'r')] }), { seconds: 20 });
    expect(two.nodes.db.readRps / one.nodes.db.readRps).toBeGreaterThan(0.4);
    expect(two.nodes.db.readRps / one.nodes.db.readRps).toBeLessThan(0.6);
    expect(two.nodes.r.readRps).toBeGreaterThan(0);
  });
  it('an LB spreads load across apps', () => {
    const g = { nodes: [N('c', 'client', { qps: 900 }), N('lb', 'lb'), N('a1', 'app'), N('a2', 'app'), N('a3', 'app')], edges: [E('c', 'lb'), E('lb', 'a1'), E('lb', 'a2'), E('lb', 'a3')] };
    const m = simulate(g, { seconds: 15 });
    for (const id of ['a1', 'a2', 'a3']) expect(Math.abs(m.nodes[id].rps - 300)).toBeLessThan(40);
  });
  it('drops when overloaded, names the bottleneck and costs money', () => {
    const m = simulate(base(5000), { seconds: 10 });
    expect(m.errorRate).toBeGreaterThan(0.3); expect(m.bottleneck).toBe('app'); expect(m.cost).toBeGreaterThan(0);
  });
  it('a queue absorbs a write surge that would overload the db', () => {
    const sync = simulate({ nodes: [N('c', 'client', { qps: 1500, readRatio: 0 }), N('app', 'app', { capacityRps: 5000 }), N('db', 'db')], edges: [E('c', 'app'), E('app', 'db')] }, { seconds: 10 });
    const async = simulate({ nodes: [N('c', 'client', { qps: 1500, readRatio: 0 }), N('app', 'app', { capacityRps: 5000 }), N('q', 'queue'), N('w', 'worker', { capacityRps: 800 }), N('db', 'db')], edges: [E('c', 'app'), E('app', 'q'), E('q', 'w'), E('w', 'db')] }, { seconds: 10 });
    expect(async.errorRate).toBeLessThan(sync.errorRate);
  });
  it('sampleRequests is capped at 200 and well formed', () => {
    const sim = createSim(base(5000), { seed: 1 });
    for (let i = 0; i < 20; i++) sim.step(100);
    const s = sim.sampleRequests();
    expect(s.length).toBeGreaterThan(0); expect(s.length).toBeLessThanOrEqual(200);
    for (const r of s) { expect(r.edge).toMatch(/>/); expect(r.t).toBeGreaterThanOrEqual(0); expect(r.t).toBeLessThan(1); expect(typeof r.ok).toBe('boolean'); }
  });
  it('chaos: surge raises load, dbReadOnly fails writes, spike raises latency', () => {
    const b = simulate(base(300), { seconds: 10 });
    expect(simulate(base(300), { seconds: 10, chaos: { surge: 3 } }).nodes.db.rps).toBeGreaterThan(b.nodes.db.rps * 2);
    expect(simulate(base(300), { seconds: 10, chaos: { dbReadOnly: true } }).errorRate).toBeGreaterThan(0.1);
    expect(simulate(base(300), { seconds: 10, chaos: { spike: { id: 'db', ms: 200 } } }).p50).toBeGreaterThan(b.p50 + 50);
  });
});
