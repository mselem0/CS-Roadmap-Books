// Design review rules over a graph (and optionally a finished sim's metrics). Messages are Arabic.
import { NODE_TYPES } from './model.js';

const prm = n => ({ ...NODE_TYPES[n.type]?.params, ...(n.params || {}) });
const of = (g, t) => g.nodes.filter(n => n.type === t);
const reach = (g, from) => { const seen = new Set([from]), q = [from]; while (q.length) { const i = q.shift(); for (const e of g.edges) if (e.from === i && !seen.has(e.to)) { seen.add(e.to); q.push(e.to); } } return seen; };

/** @returns {{nodeId: string|null, kind: 'spof'|'bottleneck'|'missing'|'consistency', ar: string}[]} */
export function checkDesign(graph, sim = null, { surge = false } = {}) {
  const out = [], add = (nodeId, kind, ar) => out.push({ nodeId, kind, ar });
  const apps = of(graph, 'app'), dbs = of(graph, 'db'), clients = of(graph, 'client');
  if (apps.reduce((s, a) => s + Math.max(1, prm(a).instances || 1), 0) > 1 && !of(graph, 'lb').length) add(null, 'missing', 'عندك أكتر من سيرفر تطبيق من غير موزّع أحمال (LB) يوزّع عليهم.');
  const primaries = dbs.filter(d => prm(d).role !== 'replica'), replicas = dbs.filter(d => prm(d).role === 'replica');
  if (primaries.length && !replicas.length) for (const d of primaries) add(d.id, 'spof', 'قاعدة البيانات نقطة فشل واحدة (SPOF): ضيف replica.');
  for (const c of clients) {
    if (prm(c).readRatio > 0.8 && !of(graph, 'cache').length && !of(graph, 'cdn').length) { add(c.id, 'missing', 'القراءات أكتر من 80٪ ومفيش كاش: ضيف cache قدام الـ DB.'); break; }
  }
  if (surge) {
    for (const c of clients) {
      if (prm(c).readRatio >= 1) continue;
      const r = [...reach(graph, c.id)].map(i => graph.nodes.find(n => n.id === i)?.type);
      if (!r.includes('queue') && r.includes('db')) { add(c.id, 'consistency', 'مسار الكتابة متزامن ومفيش queue: أي ذروة هتضغط على الـ DB مباشرة.'); break; }
    }
  }
  for (const c of clients) if (prm(c).qps >= 1000 && !of(graph, 'ratelimiter').length) { add(c.id, 'missing', 'حمل عالي من غير محدد معدل (rate limiter): عرضة للإساءة والذروة.'); break; }
  if (sim) {
    const m = typeof sim.metrics === 'function' ? sim.metrics() : sim;
    for (const [id, x] of Object.entries(m.nodes || {})) if (x.util > 0.85 && graph.nodes.find(n => n.id === id)?.type !== 'client') add(id, 'bottleneck', `الاستخدام ${Math.round(x.util * 100)}٪: عنق زجاجة، زوّد السعة أو وزّع الحمل.`);
  }
  return out;
}
