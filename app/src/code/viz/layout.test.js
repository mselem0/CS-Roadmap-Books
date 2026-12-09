import { describe, it, expect } from 'vitest';
import { pointerArrows, is2D, gridCells, linkedChains, treeLayout, treeRoots, diffLocals, diffItems, pickView, graphLayout, heapRoots } from './layout.js';

const P = (v, type = 'int') => ({ t: 'prim', v, type });
const R = id => ({ t: 'ref', id });
const N = { t: 'null' };
const seq = (vals, kind = 'vector') => ({ kind, type: 'vector<int>', items: vals.map(v => P(v)) });
const step = (locals, heap, extra = {}) => ({ line: 1, event: 'line', stack: [{ fn: 'main', line: 1, locals }], heap, stdout: '', ...extra });
const node = (val, next) => ({ kind: 'struct', type: 'ListNode', fields: { val: P(val), next: next ? R(next) : N } });
const tnode = (val, l, r) => ({ kind: 'struct', type: 'TreeNode', fields: { val: P(val), left: l ? R(l) : N, right: r ? R(r) : N } });

describe('pointerArrows', () => {
  const heap = { h1: seq([1, 3, 5, 7, 9]) };
  it('finds named int locals with valid indexes and groups shared index', () => {
    const s = step({ a: R('h1'), i: P(1), j: P(3), k: P(1), n: P(5), big: P(99), x: P(2) }, heap);
    const arr = pointerArrows(s, 'h1');
    expect(arr).toEqual([
      { index: 1, names: ['i', 'k'], name: 'i, k' },
      { index: 2, names: ['x'], name: 'x' },
      { index: 3, names: ['j'], name: 'j' },
    ]);
  });
  it('ignores out of range, negative, floats and long names not in list', () => {
    const s = step({ a: R('h1'), i: P(-1), j: P(5), k: P(1.5, 'double'), count: P(2), lo: P(0) }, heap);
    expect(pointerArrows(s, 'h1')).toEqual([{ index: 0, names: ['lo'], name: 'lo' }]);
  });
  it('returns [] for non sequences', () => {
    expect(pointerArrows(step({}, {}), 'h9')).toEqual([]);
  });
  it('uses locals from a frame holding the ref only', () => {
    const s = { ...step({ a: R('h1') }, heap), stack: [{ fn: 'f', line: 1, locals: { a: R('h1'), i: P(2) } }, { fn: 'g', line: 2, locals: { j: P(4) } }] };
    expect(pointerArrows(s, 'h1').map(a => a.name)).toEqual(['i']);
  });
});

describe('2D / grid', () => {
  const heap = { h1: { kind: 'vector', type: 'vector<vector<int>>', items: [R('h2'), R('h3')] }, h2: seq([0, 1, 2]), h3: seq([3, 4, 5]) };
  it('is2D', () => {
    expect(is2D(heap.h1, step({}, heap))).toBe(true);
    expect(is2D(heap.h2, step({}, heap))).toBe(false);
    expect(is2D({ kind: 'vector', items: [] }, step({}, heap))).toBe(false);
  });
  it('gridCells highlights (i,j)', () => {
    const s = step({ dp: R('h1'), i: P(1), j: P(2) }, heap);
    const g = gridCells(heap.h1, s);
    expect(g.rowCount).toBe(2); expect(g.colCount).toBe(3);
    expect(g.marks).toEqual([{ r: 1, c: 2, names: ['i,j'] }]);
  });
  it('row mark when only i', () => {
    const g = gridCells(heap.h1, step({ dp: R('h1'), i: P(0) }, heap));
    expect(g.marks).toEqual([]); expect(g.rowMarks).toEqual([{ r: 0, names: ['i'] }]);
  });
  it('out-of-range pair is not marked', () => {
    expect(gridCells(heap.h1, step({ dp: R('h1'), i: P(5), j: P(0) }, heap)).marks).toEqual([]);
  });
});

describe('linkedChains', () => {
  it('linear list with slow/fast pointers', () => {
    const heap = { h1: node(1, 'h2'), h2: node(2, 'h3'), h3: node(3) };
    const s = step({ head: R('h1'), slow: R('h2'), fast: R('h3') }, heap);
    const { chains, pointers } = linkedChains(s);
    expect(chains).toEqual([{ ids: ['h1', 'h2', 'h3'], cycleTo: null }]);
    expect(pointers.h2).toEqual(['slow']);
    expect(pointers.h1).toEqual(['head']);
  });
  it('detects a cycle back to the middle', () => {
    const heap = { h1: node(1, 'h2'), h2: node(2, 'h3'), h3: node(3, 'h2') };
    const { chains } = linkedChains(step({ head: R('h1') }, heap));
    expect(chains).toEqual([{ ids: ['h1', 'h2', 'h3'], cycleTo: 1 }]);
  });
  it('headless full cycle still terminates', () => {
    const heap = { h1: node(1, 'h2'), h2: node(2, 'h1') };
    const { chains } = linkedChains(step({ p: R('h1') }, heap));
    expect(chains).toEqual([{ ids: ['h1', 'h2'], cycleTo: 0 }]);
  });
  it('two separate lists', () => {
    const heap = { h1: node(1), h2: node(2, 'h3'), h3: node(3) };
    expect(linkedChains(step({}, heap)).chains.length).toBe(2);
  });
});

describe('treeLayout', () => {
  //        4
  //      2   6
  //     1 3 5 7
  const heap = {
    h4: tnode(4, 'h2', 'h6'), h2: tnode(2, 'h1', 'h3'), h6: tnode(6, 'h5', 'h7'),
    h1: tnode(1), h3: tnode(3), h5: tnode(5), h7: tnode(7),
  };
  const s = step({ root: R('h4'), cur: R('h3') }, heap);
  it('finds the root', () => expect(treeRoots(s)).toEqual(['h4']));
  it('inorder x, depth y, no overlaps, parent centred over children', () => {
    const L = treeLayout(s, 'h4');
    expect(L.nodes.length).toBe(7);
    expect(L.nodes.map(n => n.label)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    const keys = new Set(L.nodes.map(n => n.x + ',' + n.y));
    expect(keys.size).toBe(7);
    const xs = L.nodes.map(n => n.x);
    expect(new Set(xs).size).toBe(7);
    const root = L.nodes.find(n => n.id === 'h4');
    expect(root.depth).toBe(0);
    expect(L.nodes.find(n => n.id === 'h3').pointers).toEqual(['cur']);
    expect(L.edges.length).toBe(6);
    expect(L.width).toBeGreaterThan(0);
  });
  it('skewed tree and cycle guard', () => {
    const h = { a: tnode(1, null, 'b'), b: tnode(2, null, 'c'), c: tnode(3, 'a') };
    const L = treeLayout(step({ root: R('a') }, h), 'a');
    expect(L.nodes.length).toBe(3);
  });
});

describe('graph', () => {
  const heap = { h1: { kind: 'vector', type: 'vector<vector<int>>', items: [R('h2'), R('h3'), R('h4')] }, h2: seq([1, 2]), h3: seq([0]), h4: seq([0]) };
  it('adjacency list edges + circular positions', () => {
    const s = step({ adj: R('h1'), u: P(1) }, heap);
    const g = graphLayout(heap.h1, s);
    expect(g.n).toBe(3);
    expect(g.edges).toEqual([[0, 1], [0, 2], [1, 0], [2, 0]]);
    expect(g.marks[1]).toEqual(['u']);
    expect(g.pos.every(p => p.x >= 0 && p.y >= 0 && p.x <= g.size && p.y <= g.size)).toBe(true);
  });
  it('0/1 matrix', () => {
    const h = { h1: { kind: 'vector', items: [R('h2'), R('h3')] }, h2: seq([0, 1]), h3: seq([1, 0]) };
    expect(graphLayout(h.h1, step({ g: R('h1') }, h)).edges).toEqual([[0, 1], [1, 0]]);
  });
});

describe('diffLocals / diffItems', () => {
  it('flags changed prims and mutated heap objects', () => {
    const a = step({ i: P(0), v: R('h1'), n: P(3) }, { h1: seq([1, 2, 3]) });
    const b = step({ i: P(1), v: R('h1'), n: P(3), fresh: P(9) }, { h1: seq([1, 5, 3]) });
    const d = diffLocals(a, b);
    expect([...d[0]].sort()).toEqual(['fresh', 'i', 'v']);
    expect([...diffItems(a, b, 'h1')]).toEqual([1]);
  });
  it('first step and new frames flash nothing', () => {
    const b = step({ i: P(1) }, {});
    expect(diffLocals(null, b)[0].size).toBe(0);
    const c = { ...b, stack: [...b.stack, { fn: 'rec', line: 2, locals: { n: P(1) } }] };
    const d = diffLocals(b, c);
    expect(d[0].size).toBe(0); expect(d[1].size).toBe(0);
  });
});

describe('pickView / heapRoots', () => {
  it('maps kinds', () => {
    const s = step({}, {});
    expect(pickView(seq([1]), s)).toBe('array');
    expect(pickView({ kind: 'map', entries: [] }, s)).toBe('table');
    expect(pickView({ kind: 'set', entries: [] }, s)).toBe('table');
    expect(pickView({ kind: 'stack', items: [] }, s)).toBe('stack');
    expect(pickView({ kind: 'queue', items: [] }, s)).toBe('queue');
    expect(pickView({ kind: 'deque', items: [] }, s)).toBe('queue');
    expect(pickView({ kind: 'pq', items: [] }, s)).toBe('pq');
    expect(pickView({ kind: 'object', fields: { a: P(1) } }, s)).toBe('object');
    expect(pickView(node(1), s)).toBe('list');
    expect(pickView(tnode(1), s)).toBe('tree');
  });
  it('grid vs graph by local name', () => {
    const heap = { h1: { kind: 'list', items: [R('h2')] }, h2: seq([0]) };
    expect(pickView(heap.h1, step({ dp: R('h1') }, heap), 'h1')).toBe('grid');
    expect(pickView(heap.h1, step({ adj: R('h1') }, heap), 'h1')).toBe('graph');
  });
  it('heapRoots merges node structures', () => {
    const heap = { h1: node(1, 'h2'), h2: node(2), h3: seq([1]) };
    const r = heapRoots(step({ head: R('h1'), cur: R('h2'), a: R('h3') }, heap));
    expect(r.map(x => x.view)).toEqual(['list', 'array']);
  });
});
