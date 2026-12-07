import { describe, it, expect } from 'vitest';
import { applyPatch, autoLayout, graphSummary, MAX_NODES } from './diagram.js';

const G = { nodes: [{ id: 'lb', type: 'lb', label: 'LB', x: 5, y: 6 }, { id: 'app', type: 'app', label: 'App', x: 7, y: 8 }], edges: [{ from: 'lb', to: 'app' }] };

describe('applyPatch', () => {
  it('is immutable and positions new nodes', () => {
    const snap = JSON.stringify(G);
    const out = applyPatch(G, { add: [{ id: 'Redis!', type: 'cache', label: 'Redis' }], connect: [['app', 'Redis!']], remove: [], note: 'x' });
    expect(JSON.stringify(G)).toBe(snap);
    const c = out.nodes.find(n => n.id === 'redis');
    expect(c).toMatchObject({ type: 'cache', label: 'Redis' });
    expect(typeof c.x).toBe('number'); expect(typeof c.y).toBe('number');
    expect(out.nodes.find(n => n.id === 'lb')).toMatchObject({ x: 5, y: 6 });
    expect(out.edges).toContainEqual({ from: 'app', to: 'redis' });
  });
  it('drops unknown types, dangling edges, bad removes; dedupes ids', () => {
    const out = applyPatch(G, { add: [{ id: 'x', type: 'blockchain', label: 'X' }, { id: 'app', type: 'app', label: 'A2' }, { id: 'd', type: 'db', label: 'D', params: { role: 'zzz' } }], connect: [['app', 'x'], ['app', 'ghost'], ['app', 'd'], ['app', 'd']], remove: ['nope'] });
    expect(out.nodes.map(n => n.id)).toEqual(['lb', 'app', 'app-2', 'd']);
    expect(out.nodes[3].params.role).toBe('primary');
    expect(out.edges).toEqual([{ from: 'lb', to: 'app' }, { from: 'app', to: 'd' }]);
  });
  it('removing a node drops its edges', () => {
    const out = applyPatch(G, { remove: ['app'] });
    expect(out.nodes.map(n => n.id)).toEqual(['lb']);
    expect(out.edges).toEqual([]);
  });
  it('caps at 25 nodes and limits ids to 24 chars', () => {
    const add = Array.from({ length: 40 }, (_, i) => ({ id: 'a'.repeat(40) + i, type: 'worker', label: 'W' }));
    const out = applyPatch(G, { add });
    expect(out.nodes.length).toBe(MAX_NODES);
    expect(out.nodes.every(n => n.id.length <= 24)).toBe(true);
    expect(new Set(out.nodes.map(n => n.id)).size).toBe(MAX_NODES);
  });
  it('tolerates garbage', () => {
    expect(applyPatch(null, null)).toEqual({ nodes: [], edges: [] });
  });
});

describe('autoLayout', () => {
  it('orders columns by type and spreads vertically', () => {
    const out = autoLayout({ nodes: [{ id: 'd', type: 'db' }, { id: 'a1', type: 'app' }, { id: 'a2', type: 'app' }, { id: 'c', type: 'client' }], edges: [] });
    const by = Object.fromEntries(out.nodes.map(n => [n.id, n]));
    expect(by.c.x).toBeLessThan(by.a1.x);
    expect(by.a1.x).toBeLessThan(by.d.x);
    expect(by.a1.x).toBe(by.a2.x);
    expect(by.a1.y).not.toBe(by.a2.y);
  });
});

describe('graphSummary', () => {
  it('describes components and flows', () => {
    expect(graphSummary(G)).toBe('Components: LB (lb), App (app). Flows: LB -> App.');
    expect(graphSummary({ nodes: [], edges: [] })).toBe('Empty diagram.');
  });
});
