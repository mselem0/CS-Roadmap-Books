import { describe, it, expect } from 'vitest';
import { mergeIssues, toHighlights, atQps, runAtQps, pickChaos } from './review.js';

const N = (id, type, params = {}) => ({ id, type, label: id, x: 0, y: 0, params });
const G = { nodes: [N('c', 'client', { qps: 100 }), N('a', 'app'), N('db', 'db')], edges: [{ from: 'c', to: 'a' }, { from: 'a', to: 'db' }] };

describe('design review helpers', () => {
  it('dedupes by nodeId+kind, local first, and sanitises AI input', () => {
    const out = mergeIssues(G, [{ nodeId: 'db', kind: 'spof', ar: 'محلي' }], [{ nodeId: 'db', kind: 'spof', ar: 'AI' }, { nodeId: 'ghost', kind: 'weird', ar: 'x' }, { nodeId: 'a', kind: 'bottleneck', ar: 'y' }, { nodeId: 'a', kind: 'bottleneck', ar: 'again' }, { ar: '' }]);
    expect(out.map(i => `${i.nodeId}:${i.kind}:${i.from}`)).toEqual(['db:spof:local', 'null:missing:ai', 'a:bottleneck:ai']);
    expect(mergeIssues(G, [], null)).toEqual([]);
  });
  it('one highlight per node', () => {
    expect(toHighlights([{ nodeId: 'db', kind: 'spof', ar: 'a' }, { nodeId: 'db', kind: 'missing', ar: 'b' }, { nodeId: null, kind: 'missing', ar: 'c' }])).toHaveLength(1);
  });
  it('rescales client qps without mutating', () => {
    expect(atQps(G, 10000).nodes[0].params.qps).toBe(10000);
    expect(G.nodes[0].params.qps).toBe(100);
  });
  it('a higher target hurts: more errors at 50k than at 100 rps', () => {
    expect(runAtQps(G, 50000).metrics.errorRate).toBeGreaterThan(runAtQps(G, 100).metrics.errorRate);
    expect(runAtQps(G, 50000).metrics.bottleneck).toBeTruthy();
  });
  it('picks each chaos kind and only real node ids', () => {
    const kinds = new Set([0.05, 0.4, 0.8].map(r => Object.keys(pickChaos(G, r).chaos)[0]));
    expect(kinds).toEqual(new Set(['kill', 'surge', 'spike']));
    expect(G.nodes.some(n => n.id === pickChaos(G, 0.05).chaos.kill[0])).toBe(true);
    expect(Object.keys(pickChaos({ nodes: [N('c', 'client')], edges: [] }, 0.9).chaos)).toEqual(['surge']);
  });
});
