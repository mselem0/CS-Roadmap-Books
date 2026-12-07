// Pure helpers for the system-design diagram (no DOM, no network).
export const NODE_TYPES = ['client', 'cdn', 'lb', 'app', 'cache', 'db', 'queue', 'worker', 'store', 'ratelimiter'];
export const MAX_NODES = 25;
const LAYER_ORDER = ['client', 'cdn', 'ratelimiter', 'lb', 'app', 'cache', 'queue', 'worker', 'db', 'store'];
export const COL_W = 180, ROW_H = 90, PAD = 40;

export function slug(v, fallback = 'node') {
  const t = String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
  return t || fallback;
}

function cleanParams(type, params) {
  const out = {};
  if (params && typeof params === 'object' && !Array.isArray(params)) {
    for (const [k, v] of Object.entries(params).slice(0, 6)) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(k)) continue;
      if (typeof v === 'string') out[k] = v.slice(0, 60);
      else if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[k] = v;
    }
  }
  if (type === 'db') out.role = out.role === 'replica' ? 'replica' : 'primary';
  else delete out.role;
  return out;
}

/** Layered left->right layout by type order; columns by layer, rows spread vertically. Positions every node (applyPatch keeps old positions itself). */
export function autoLayout(graph) {
  const nodes = (graph?.nodes || []).map(n => ({ ...n }));
  const cols = new Map();
  for (const n of nodes) {
    const c = Math.max(0, LAYER_ORDER.indexOf(n.type));
    if (!cols.has(c)) cols.set(c, []);
    cols.get(c).push(n);
  }
  const used = [...cols.keys()].sort((a, b) => a - b);
  const tallest = Math.max(1, ...used.map(c => cols.get(c).length));
  const height = (tallest - 1) * ROW_H;
  used.forEach((c, ci) => {
    const list = cols.get(c), off = (height - (list.length - 1) * ROW_H) / 2;
    list.forEach((n, i) => { n.x = PAD + ci * COL_W; n.y = PAD + off + i * ROW_H; });
  });
  return { ...graph, nodes, edges: (graph?.edges || []).map(e => ({ ...e })) };
}

/**
 * Immutable, re-validated patch application. Order: remove -> add -> connect.
 * Unknown types dropped, ids made unique slugs (<=24), dangling edges dropped, 25-node cap, removes must exist.
 * Existing nodes keep positions; if anything was added, only new nodes get positions from autoLayout.
 */
export function applyPatch(graph, patch) {
  const g = { nodes: Array.isArray(graph?.nodes) ? graph.nodes : [], edges: Array.isArray(graph?.edges) ? graph.edges : [] };
  const p = patch && typeof patch === 'object' ? patch : {};
  const existing = new Set(g.nodes.map(n => n.id));
  const removes = new Set((Array.isArray(p.remove) ? p.remove : []).filter(id => typeof id === 'string' && existing.has(id)));
  const kept = g.nodes.filter(n => !removes.has(n.id)).map(n => ({ ...n, params: n.params ? { ...n.params } : n.params }));
  const used = new Set(existing);
  const alias = new Map();
  const added = [];
  for (const n of Array.isArray(p.add) ? p.add : []) {
    if (kept.length + added.length >= MAX_NODES) break;
    if (!n || typeof n !== 'object' || !NODE_TYPES.includes(n.type)) continue;
    const raw = slug(n.id, n.type);
    let id = raw, i = 2;
    while (used.has(id)) { const suf = `-${i++}`; id = raw.slice(0, 24 - suf.length) + suf; }
    used.add(id);
    if (!alias.has(raw)) alias.set(raw, id);
    if (typeof n.id === 'string' && !alias.has(n.id)) alias.set(n.id, id);
    added.push({ id, type: n.type, label: String(n.label ?? '').trim().slice(0, 40) || n.type, params: cleanParams(n.type, n.params) });
  }
  const alive = new Set(kept.map(n => n.id));
  const final = new Set([...alive, ...added.map(n => n.id)]);
  const ref = x => (typeof x !== 'string' ? null : alive.has(x) ? x : alias.get(x) || alias.get(slug(x)) || null);
  const edges = g.edges.filter(e => final.has(e.from) && final.has(e.to)).map(e => ({ ...e }));
  const seen = new Set(edges.map(e => `${e.from}>${e.to}`));
  for (const pair of Array.isArray(p.connect) ? p.connect : []) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const a = ref(pair[0]), b = ref(pair[1]);
    if (!a || !b || a === b || !final.has(a) || !final.has(b) || seen.has(`${a}>${b}`)) continue;
    seen.add(`${a}>${b}`); edges.push({ from: a, to: b });
  }
  const merged = { nodes: [...kept, ...added], edges };
  if (!added.length) return merged;
  const laid = autoLayout(merged);
  const fresh = new Set(added.map(n => n.id));
  return { ...laid, nodes: laid.nodes.map(n => (fresh.has(n.id) || n.x == null ? n : { ...n, x: kept.find(k => k.id === n.id).x ?? n.x, y: kept.find(k => k.id === n.id).y ?? n.y })) };
}

/** Compact text description of a graph for prompts. */
export function graphSummary(graph) {
  const nodes = graph?.nodes || [], edges = graph?.edges || [];
  if (!nodes.length) return 'Empty diagram.';
  const label = new Map(nodes.map(n => [n.id, n.label || n.id]));
  const ns = nodes.map(n => `${n.label || n.id} (${n.type}${n.type === 'db' && n.params?.role ? ':' + n.params.role : ''})`).join(', ');
  const es = edges.map(e => `${label.get(e.from) || e.from} -> ${label.get(e.to) || e.to}`).join('; ');
  return `Components: ${ns}.` + (es ? ` Flows: ${es}.` : ' No connections.');
}
