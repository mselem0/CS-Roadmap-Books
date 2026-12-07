// Pure helpers for the end-of-mock design review: merge AI + local critiques, run a graph at a target QPS, pick random chaos.
import { simulate } from './model.js';
import { checkDesign } from './rules.js';

export const KINDS = ['spof', 'bottleneck', 'missing', 'consistency'];
export const KIND_AR = { spof: 'نقطة فشل', bottleneck: 'عنق زجاجة', missing: 'ناقص', consistency: 'اتساق' };

/** Local checkDesign issues first, then the AI's; deduped by nodeId+kind, unknown nodes become null, unknown kinds 'missing'. */
export function mergeIssues(graph, local = [], ai = []) {
  const ids = new Set((graph?.nodes || []).map(n => n.id)), seen = new Set(), out = [];
  const add = (i, from) => {
    if (!i || typeof i.ar !== 'string' || !i.ar.trim()) return;
    const nodeId = typeof i.nodeId === 'string' && ids.has(i.nodeId) ? i.nodeId : null, kind = KINDS.includes(i.kind) ? i.kind : 'missing', key = `${nodeId}|${kind}`;
    if (seen.has(key)) return;
    seen.add(key); out.push({ nodeId, kind, ar: i.ar.trim(), from });
  };
  local.forEach(i => add(i, 'local')); (Array.isArray(ai) ? ai : []).forEach(i => add(i, 'ai'));
  return out;
}

/** One highlight per node (first issue wins) for Canvas. */
export function toHighlights(issues) {
  const seen = new Set();
  return issues.filter(i => i.nodeId && !seen.has(i.nodeId) && seen.add(i.nodeId)).map(i => ({ nodeId: i.nodeId, kind: i.kind, ar: i.ar }));
}

/** Copy of the graph with its clients' QPS rescaled so they sum to `qps`. */
export function atQps(graph, qps) {
  const clients = graph.nodes.filter(n => n.type === 'client'), sum = clients.reduce((s, c) => s + (c.params?.qps ?? 100), 0);
  return { ...graph, nodes: graph.nodes.map(n => (n.type !== 'client' ? n : { ...n, params: { ...n.params, qps: Math.max(1, Math.round(sum > 0 ? ((n.params?.qps ?? 100) / sum) * qps : qps / clients.length)) } })) };
}

/** Run the design headless at a target QPS (optionally under chaos); returns the sim metrics plus the local rule findings. */
export function runAtQps(graph, qps, chaos = {}) {
  const g = atQps(graph, qps), metrics = simulate(g, { seconds: 15, seed: 7, chaos });
  return { graph: g, metrics, issues: checkDesign(g, metrics, { surge: (chaos.surge || 1) > 1 }) };
}

export const nodeName = (g, id) => g.nodes.find(n => n.id === id)?.label || id || '';

/** Random chaos for a graph: kill a node, x10 surge, or a +200ms DB spike. `rnd` in [0,1). */
export function pickChaos(graph, rnd = Math.random()) {
  const live = graph.nodes.filter(n => n.type !== 'client'), dbs = graph.nodes.filter(n => n.type === 'db');
  const opts = [];
  if (live.length) opts.push(() => { const n = live[Math.floor(((rnd * 7919) % 1) * live.length)]; return { chaos: { kill: [n.id] }, ar: `${nodeName(graph, n.id)} وقع`, en: `${nodeName(graph, n.id)} goes down`, nodeId: n.id }; });
  opts.push(() => ({ chaos: { surge: 10 }, ar: 'ذروة حمل ×10', en: 'traffic surges 10x', nodeId: null }));
  if (dbs.length) opts.push(() => { const d = dbs[0]; return { chaos: { spike: { id: d.id, ms: 200 } }, ar: `${nodeName(graph, d.id)} بقت أبطأ بـ 200ms`, en: `${nodeName(graph, d.id)} becomes 200ms slower`, nodeId: d.id }; });
  return opts[Math.min(opts.length - 1, Math.floor(rnd * opts.length))]();
}
