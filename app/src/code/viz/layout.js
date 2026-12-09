// Pure layout / analysis helpers for the Code Studio visualizer (no DOM, no Preact). Input = trace Steps (see ../trace.js).
import { isRef, deref } from '../trace.js';

export const PTR_NAMES = new Set(['i', 'j', 'k', 'l', 'r', 'lo', 'hi', 'mid', 'left', 'right', 'low', 'high', 'slow', 'fast', 'start', 'end', 'p', 'q', 'idx', 'pos', 'cur', 'prev', 'next']);
export const GRAPH_NAMES = /^(adj|graph|g|adjlist|adj_list|adjacency|neighbors|neighbours)$/i;
const NON_INT = /^(float|double|bool|char|string)/;

export const isIntPrim = v => !!v && v.t === 'prim' && typeof v.v === 'number' && Number.isInteger(v.v) && !NON_INT.test(v.type || '');
const isPtrName = n => PTR_NAMES.has(n) || /^[a-z]$/i.test(n);

export const idOf = (step, obj) => (step && step.heap && Object.keys(step.heap).find(k => step.heap[k] === obj)) || null;
const seqItems = o => (o && Array.isArray(o.items) ? o.items : null);

/** Frames (outermost first) that hold a reference to heap object `id`. */
const framesWith = (step, id) => (step?.stack || []).filter(f => Object.values(f.locals || {}).some(v => isRef(v) && v.id === id));

/** name -> value for every local of the frames referencing `id` (inner frames override). */
export function localsFor(step, id) {
  const out = {};
  for (const f of framesWith(step, id)) Object.assign(out, f.locals);
  return out;
}

/** Names of locals (any frame) pointing at heap id, e.g. nodes -> ['head','cur']. */
export function namesPointingAt(step, id) {
  const names = [];
  for (const f of step?.stack || []) for (const [n, v] of Object.entries(f.locals || {})) if (isRef(v) && v.id === id && !names.includes(n)) names.push(n);
  return names;
}

/** Pointer arrows under an array: [{index, names, name}] sorted by index; several names on one index are grouped. */
export function pointerArrows(step, heapId) {
  const obj = deref(step, heapId), items = seqItems(obj);
  if (!items) return [];
  const byIdx = new Map();
  for (const [name, v] of Object.entries(localsFor(step, heapId))) {
    if (!isPtrName(name) || !isIntPrim(v) || v.v < 0 || v.v >= items.length) continue;
    if (!byIdx.has(v.v)) byIdx.set(v.v, []);
    byIdx.get(v.v).push(name);
  }
  return [...byIdx.entries()].sort((a, b) => a[0] - b[0]).map(([index, names]) => ({ index, names, name: names.join(', ') }));
}

/** True for a sequence whose items are all sequences (vector<vector<int>>, list of lists). */
export function is2D(obj, step) {
  const items = seqItems(obj);
  if (!items || !items.length) return false;
  return items.every(v => { const o = isRef(v) ? deref(step, v.id) : null; return !!seqItems(o); });
}

const GRID_PAIRS = [['i', 'j'], ['r', 'c'], ['row', 'col'], ['y', 'x'], ['i', 'k']];
const ROW_NAMES = ['i', 'r', 'row', 'y'];

/** Grid cells for a 2D heap object + highlighted cells from (i,j)-style local pairs. */
export function gridCells(obj, step) {
  const rows = (seqItems(obj) || []).map(v => seqItems(deref(step, v.id)) || []);
  const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const id = idOf(step, obj), L = id ? localsFor(step, id) : {};
  const ok = (n, max) => isIntPrim(L[n]) && L[n].v >= 0 && L[n].v < max;
  const marks = [], rowMarks = [];
  for (const [a, b] of GRID_PAIRS) {
    if (ok(a, rows.length) && ok(b, colCount)) {
      const r = L[a].v, c = L[b].v, ex = marks.find(m => m.r === r && m.c === c);
      if (ex) ex.names.push(a + ',' + b); else marks.push({ r, c, names: [a + ',' + b] });
    }
  }
  if (!marks.length) for (const n of ROW_NAMES) if (ok(n, rows.length)) rowMarks.push({ r: L[n].v, names: [n] });
  return { rows, rowCount: rows.length, colCount, marks, rowMarks };
}

/** Does this id look like a graph (2D list referenced by adj/graph/g)? */
export const isGraphName = (step, id) => namesPointingAt(step, id).some(n => GRAPH_NAMES.test(n));

/** Graph from adjacency list or 0/1 matrix, circular layout (unit circle scaled to size). */
export function graphLayout(obj, step, size = 220) {
  const { rows } = gridCells(obj, step);
  const n = Math.min(rows.length, 24);
  const val = v => (v && v.t === 'prim' ? v.v : null);
  const matrix = rows.length > 0 && rows.every(r => r.length === rows.length && r.every(v => val(v) === 0 || val(v) === 1));
  const edges = [];
  rows.slice(0, n).forEach((r, a) => r.forEach((v, c) => {
    const x = val(v);
    if (matrix ? x === 1 : Number.isInteger(x) && x >= 0 && x < n) edges.push([a, matrix ? c : x]);
  }));
  const cx = size / 2, rad = size / 2 - 22;
  const pos = Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1); return { x: cx + rad * Math.cos(a), y: cx + rad * Math.sin(a) }; });
  const id = idOf(step, obj), L = (id && localsFor(step, id)) || {};
  const top = (step.stack[step.stack.length - 1] || {}).locals || {};
  const marks = {};
  for (const [name, v] of Object.entries({ ...L, ...top })) if (['u', 'v', 'node', 'cur', 'curr', 'start', 's', 'src'].includes(name) && isIntPrim(v) && v.v >= 0 && v.v < n) (marks[v.v] ||= []).push(name);
  return { n, edges, pos, marks, size, matrix };
}

const valueLabel = v => (v && v.t === 'prim' ? String(v.v) : v && v.t === 'null' ? '∅' : '');
/** Display label of a node-like object: first primitive field that isn't a link. */
export function nodeLabel(obj) {
  const f = (obj && obj.fields) || {};
  for (const k of Object.keys(f)) if (!['next', 'prev', 'left', 'right'].includes(k) && f[k].t === 'prim') return valueLabel(f[k]);
  return '';
}

const hasField = (o, k) => !!o && !!o.fields && Object.prototype.hasOwnProperty.call(o.fields, k);
const isNode = (o, ...keys) => !!o && (o.kind === 'struct' || o.kind === 'object') && keys.some(k => hasField(o, k));
const link = (o, k) => (o.fields[k] && o.fields[k].t === 'ref' ? o.fields[k].id : null);

/** Linked lists: chains [{ids, cycleTo (index into ids or null)}] built from heads; plus which locals point at each node. */
export function linkedChains(step) {
  const heap = step?.heap || {};
  const ids = Object.keys(heap).filter(k => isNode(heap[k], 'next'));
  const pointed = new Set(ids.map(k => link(heap[k], 'next')).filter(Boolean));
  const seen = new Set(), chains = [];
  const walk = start => {
    const chain = [], pos = new Map();
    let cur = start, cycleTo = null;
    while (cur && heap[cur] && isNode(heap[cur], 'next')) {
      if (pos.has(cur)) { cycleTo = pos.get(cur); break; }
      pos.set(cur, chain.length); chain.push(cur); seen.add(cur);
      cur = link(heap[cur], 'next');
    }
    chains.push({ ids: chain, cycleTo });
  };
  for (const id of ids) if (!pointed.has(id) && !seen.has(id)) walk(id);
  for (const id of ids) if (!seen.has(id)) walk(id); // pure cycles have no head
  const pointers = {};
  for (const id of ids) pointers[id] = namesPointingAt(step, id);
  return { chains, pointers };
}

/** Tree roots: nodes with left/right that no other node points at via left/right. */
export function treeRoots(step) {
  const heap = step?.heap || {};
  const ids = Object.keys(heap).filter(k => isNode(heap[k], 'left', 'right'));
  const pointed = new Set();
  for (const id of ids) for (const k of ['left', 'right']) { const t = link(heap[id], k); if (t) pointed.add(t); }
  return ids.filter(id => !pointed.has(id));
}

export const TREE = { dx: 46, dy: 60, r: 18, pad: 24 };

/** Inorder-x / depth-y tree layout. Nodes never overlap (unique inorder slot). */
export function treeLayout(step, rootId) {
  const heap = step?.heap || {};
  const nodes = [], edges = [], seen = new Set();
  let col = 0, maxD = 0;
  const visit = (id, d) => {
    if (!id || seen.has(id) || !isNode(heap[id], 'left', 'right')) return null;
    seen.add(id);
    const l = visit(link(heap[id], 'left'), d + 1);
    const n = { id, col: col++, depth: d, label: nodeLabel(heap[id]), pointers: namesPointingAt(step, id) };
    maxD = Math.max(maxD, d);
    nodes.push(n);
    const r = visit(link(heap[id], 'right'), d + 1);
    if (l) edges.push({ from: id, to: l, side: 'left' });
    if (r) edges.push({ from: id, to: r, side: 'right' });
    return id;
  };
  visit(rootId, 0);
  const { dx, dy, pad } = TREE;
  for (const n of nodes) { n.x = pad + n.col * dx; n.y = pad + n.depth * dy; }
  return { nodes, edges, width: pad * 2 + Math.max(col - 1, 0) * dx, height: pad * 2 + maxD * dy + 14 };
}

const sig = (step, v) => (isRef(v) ? JSON.stringify(deref(step, v.id) || null) : JSON.stringify(v ?? null));

/** Changed variable names per frame index: Array<Set<string>> aligned with step.stack (first step / new frames flash nothing). */
export function diffLocals(prev, step) {
  const out = (step?.stack || []).map(() => new Set());
  if (!prev || !step) return out;
  step.stack.forEach((f, i) => {
    const p = prev.stack[i];
    if (!p || p.fn !== f.fn) return;
    for (const [n, v] of Object.entries(f.locals || {})) {
      if (!(n in p.locals) || sig(step, v) !== sig(prev, p.locals[n])) out[i].add(n);
    }
  });
  return out;
}

/** Item indexes of a sequence heap object that changed between two steps (same id). */
export function diffItems(prev, step, id) {
  const a = seqItems(deref(prev, id)), b = seqItems(deref(step, id)), out = new Set();
  if (!a || !b) return out;
  b.forEach((v, i) => { if (i >= a.length || JSON.stringify(a[i]) !== JSON.stringify(v)) out.add(i); });
  return out;
}

/** Which visual to use for a heap object. */
export function pickView(obj, step, id) {
  if (!obj) return 'object';
  id = id || idOf(step, obj);
  switch (obj.kind) {
    case 'map': case 'set': return 'table';
    case 'stack': return 'stack';
    case 'queue': case 'deque': return 'queue';
    case 'pq': return 'pq';
    case 'string': return 'object';
    case 'struct': case 'object':
      if (isNode(obj, 'left', 'right')) return 'tree';
      if (isNode(obj, 'next')) return 'list';
      return 'object';
    default:
      if (is2D(obj, step)) return id && isGraphName(step, id) ? 'graph' : 'grid';
      return seqItems(obj) ? 'array' : 'object';
  }
}

/** Heap roots to draw: [{id, names, view}] for objects referenced by locals; node-based structures are merged into one entry each. */
export function heapRoots(step) {
  const roots = [], byId = new Map();
  for (const f of step?.stack || []) for (const [n, v] of Object.entries(f.locals || {})) {
    if (!isRef(v) || !deref(step, v.id)) continue;
    if (!byId.has(v.id)) { const r = { id: v.id, names: [], view: pickView(deref(step, v.id), step, v.id) }; byId.set(v.id, r); roots.push(r); }
    if (!byId.get(v.id).names.includes(n)) byId.get(v.id).names.push(n);
  }
  const out = [];
  let listDone = false;
  const treeSeen = new Set();
  for (const r of roots) {
    if (r.view === 'list') { if (!listDone) { listDone = true; out.push({ ...r, names: ['list'] }); } }
    else if (r.view === 'tree') {
      const rootId = treeRoots(step).find(t => treeLayout(step, t).nodes.some(n => n.id === r.id)) || r.id;
      if (!treeSeen.has(rootId)) { treeSeen.add(rootId); out.push({ ...r, id: rootId }); }
    } else out.push(r);
  }
  return out;
}
