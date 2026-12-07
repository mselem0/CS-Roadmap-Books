// Pure, deterministic system-design simulator (fluid + sampled hybrid).
// Each tick: clients draw Poisson arrivals, rates flow through the graph in topological order as "chunks"
// {k:'r'|'w', rate, a:async, lat}; every node turns load into utilization = load/capacity, a wait of
// ms/(1-rho) (rho capped at .98) and drops once the load exceeds capacity by the 25% queue allowance.
// Assumptions: cache/CDN hits are a fixed ratio of reads; reads spread across primary+replicas, writes go to the
// primary; queue acks sync writes at once and drains asynchronously to workers; a store gets 10% of app reads.

export const NODE_TYPES = {
  client: { ar: 'مستخدمين', en: 'Clients', icon: 'user', params: { qps: 100, readRatio: 0.8 }, cost: 0 },
  cdn: { ar: 'شبكة توصيل', en: 'CDN', icon: 'globe', params: { hitRatio: 0.8, ms: 20 }, cost: 20 },
  lb: { ar: 'موزّع أحمال', en: 'Load Balancer', icon: 'split', params: { algo: 'rr', ms: 1 }, cost: 25 },
  app: { ar: 'سيرفر التطبيق', en: 'App Server', icon: 'server', params: { capacityRps: 500, ms: 20, instances: 1 }, cost: 40 },
  cache: { ar: 'كاش', en: 'Cache', icon: 'bolt', params: { hitRatio: 0.9, ms: 1, capacityRps: 20000 }, cost: 50 },
  db: { ar: 'قاعدة بيانات', en: 'Database', icon: 'database', params: { role: 'primary', capacityRps: 1000, readMs: 5, writeMs: 15 }, cost: 120 },
  queue: { ar: 'طابور', en: 'Queue', icon: 'list', params: { capacity: 10000 }, cost: 15 },
  worker: { ar: 'عامل', en: 'Worker', icon: 'gear', params: { capacityRps: 200, ms: 50 }, cost: 30 },
  store: { ar: 'تخزين ملفات', en: 'Object Storage', icon: 'box', params: { ms: 30 }, cost: 10 },
  ratelimiter: { ar: 'محدد المعدل', en: 'Rate Limiter', icon: 'shield', params: { limitRps: 1000 }, cost: 5 },
};

export const QUEUE_ALLOWANCE = 0.25, RHO_CAP = 0.98, RING = 4000;

function rng(seed) {
  let a = (Number(seed) || 0) >>> 0 || 0x9e3779b9;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function poisson(lambda, rnd) {
  if (lambda <= 0) return 0;
  if (lambda > 60) { // normal approximation
    const u = Math.max(rnd(), 1e-12), v = rnd();
    return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)));
  }
  const L = Math.exp(-lambda); let k = 0, p = 1;
  do { k++; p *= rnd(); } while (p > L);
  return k - 1;
}

const P = (n, k) => ({ ...NODE_TYPES[n.type]?.params, ...(n.params || {}) })[k];
const capOf = n => {
  const p = { ...NODE_TYPES[n.type]?.params, ...(n.params || {}) };
  switch (n.type) {
    case 'app': return p.capacityRps * Math.max(1, p.instances || 1);
    case 'cache': case 'db': case 'worker': return p.capacityRps;
    case 'lb': return 100000;
    default: return Infinity;
  }
};

export function graphCost(graph) {
  let c = 0;
  for (const n of graph.nodes) {
    const base = NODE_TYPES[n.type]?.cost || 0;
    c += n.type === 'app' ? base * Math.max(1, P(n, 'instances') || 1) : n.type === 'db' && P(n, 'role') === 'replica' ? base * 0.8 : base;
  }
  return Math.round(c);
}

function topo(graph) {
  const ids = graph.nodes.map(n => n.id), indeg = Object.fromEntries(ids.map(i => [i, 0]));
  for (const e of graph.edges) if (e.from in indeg && e.to in indeg) indeg[e.to]++;
  const q = ids.filter(i => !indeg[i]), out = [];
  while (q.length) {
    const i = q.shift(); out.push(i);
    for (const e of graph.edges) if (e.from === i && e.to in indeg && --indeg[e.to] === 0) q.push(e.to);
  }
  return out;
}

export function createSim(graph, { seed = 1, chaos = {} } = {}) {
  const rnd = rng(seed), g = structuredClone(graph), byId = Object.fromEntries(g.nodes.map(n => [n.id, n]));
  const order = topo(g), succOf = id => g.edges.filter(e => e.from === id && byId[e.to]).map(e => e.to);
  let ch = { ...chaos }, time = 0;
  const ewma = (old, v, a = 0.2) => (old === undefined ? v : old + (v - old) * a);
  const nodeStat = Object.fromEntries(g.nodes.map(n => [n.id, { util: 0, rps: 0, readRps: 0, writeRps: 0, drops: 0 }]));
  const edgeFlow = {}, ring = [], depth = {};
  const tot = { offered: 0, failed: 0 };
  let lastOffered = 0;

  const alive = id => !(ch.kill || []).includes(id);
  const ms = (n, kind) => {
    let v = n.type === 'db' ? (kind === 'w' ? P(n, 'writeMs') : P(n, 'readMs')) : n.type === 'queue' ? 1 : P(n, 'ms') ?? 0;
    if (ch.spike?.id === n.id) v += ch.spike.ms || 0;
    return v;
  };

  function tick(dtMs) {
    const dt = dtMs / 1000, ins = Object.fromEntries(g.nodes.map(n => [n.id, []]));
    const terminals = [], loads = {};
    let offered = 0, failed = 0;
    const push = (from, to, chunk) => {
      if (chunk.rate <= 1e-9) return;
      const key = `${from}>${to}`; edgeFlow[key] = (edgeFlow[key] || 0) + chunk.rate;
      ins[to].push(chunk);
    };
    const failSync = c => { if (!c.a) failed += c.rate; };
    const term = c => { if (!c.a) terminals.push({ rate: c.rate, lat: c.lat }); };
    const merge = list => { // collapse similar chunks to keep path explosion bounded
      const m = new Map();
      for (const c of list) { const k = `${c.k}${c.a ? 'a' : 's'}${Math.round(c.lat)}`; const o = m.get(k); if (o) { o.lat = (o.lat * o.rate + c.lat * c.rate) / (o.rate + c.rate); o.rate += c.rate; } else m.set(k, { ...c }); }
      return [...m.values()];
    };
    const kindOf = id => byId[id].type;
    const aliveSucc = (id, types) => succOf(id).filter(s => alive(s) && (!types || types.includes(kindOf(s))));
    const dbPlan = id => { // read targets and write target among db successors, replicas reached via a primary edge excluded
      const dbs = aliveSucc(id, ['db']), viaPrimary = new Set(dbs.flatMap(d => succOf(d)));
      const prim = dbs.filter(d => P(byId[d], 'role') !== 'replica'), rep = dbs.filter(d => P(byId[d], 'role') === 'replica' && !viaPrimary.has(d));
      return { reads: [...prim, ...rep], write: prim[0] || null, anyDb: succOf(id).some(s => kindOf(s) === 'db') };
    };
    const spread = (from, targets, chunk) => targets.forEach(t => push(from, t, { ...chunk, rate: chunk.rate / targets.length }));

    for (const id of order) {
      const n = byId[id], st = nodeStat[id];
      const list = merge(ins[id]);
      if (n.type === 'db' && alive(id) && P(n, 'role') !== 'replica') { // replicas take an equal share of reads before the primary's load is measured
        const reps = aliveSucc(id, ['db']).filter(d => P(byId[d], 'role') === 'replica');
        if (reps.length) for (const c of list) if (c.k === 'r') { const share = c.rate * reps.length / (1 + reps.length); spread(id, reps, { ...c, rate: share }); c.rate -= share; }
      }
      let out = [];
      if (n.type === 'client') {
        const lam = P(n, 'qps') * (ch.surge || 1) * dt, count = poisson(lam, rnd), rate = count / dt, rr = P(n, 'readRatio');
        offered += rate;
        out = [{ k: 'r', rate: rate * rr, a: false, lat: 0 }, { k: 'w', rate: rate * (1 - rr), a: false, lat: 0 }];
        st.rps = ewma(st.rps, rate); st.readRps = ewma(st.readRps, rate * rr); st.writeRps = ewma(st.writeRps, rate * (1 - rr));
        for (const c of out) { const s = aliveSucc(id); if (!s.length) { failSync(c); } else spread(id, s, c); }
        continue;
      }
      const load = list.reduce((s, c) => s + c.rate, 0), r = list.filter(c => c.k === 'r').reduce((s, c) => s + c.rate, 0);
      loads[id] = load;
      st.rps = ewma(st.rps, load); st.readRps = ewma(st.readRps, r); st.writeRps = ewma(st.writeRps, load - r);
      if (!load && n.type !== 'queue') { st.util = ewma(st.util, 0); continue; }
      if (!alive(id)) { list.forEach(failSync); st.util = ewma(st.util, 0); st.drops = ewma(st.drops, load); continue; }

      let cap = capOf(n), keep = 1;
      if (n.type === 'ratelimiter') { cap = P(n, 'limitRps'); keep = load > cap ? cap / load : 1; }
      else if (load > cap * (1 + QUEUE_ALLOWANCE)) keep = cap * (1 + QUEUE_ALLOWANCE) / load;
      st.util = ewma(st.util, cap === Infinity ? 0 : load / cap);
      st.drops = ewma(st.drops, load * (1 - keep));
      const rho = Math.min(RHO_CAP, cap === Infinity ? 0 : load / cap);
      const wait = k => ms(n, k) / (1 - rho);
      for (const c of list) { const dropped = c.rate * (1 - keep); if (dropped > 0) failSync({ ...c, rate: dropped }); c.rate *= keep; }

      const fwd = (c, targets) => (targets.length ? spread(id, targets, c) : failSync(c));
      const all = aliveSucc(id), plan = dbPlan(id);
      for (const c0 of list) {
        const c = { ...c0, lat: c0.lat + (n.type === 'queue' ? 0 : wait(c0.k)) };
        if (c.rate <= 0) continue;
        switch (n.type) {
          case 'ratelimiter': case 'lb': {
            if (!all.length) { term(c); break; }
            if (n.type === 'lb' && P(n, 'algo') === 'least') {
              const spare = all.map(t => Math.max(1, capOf(byId[t]) - (loads[t] || 0))), sum = spare.reduce((a, b) => a + b, 0);
              all.forEach((t, i) => push(id, t, { ...c, rate: c.rate * spare[i] / sum }));
            } else spread(id, all, c);
            break;
          }
          case 'cdn': {
            if (c.k === 'r') { const hit = c.rate * P(n, 'hitRatio'); term({ ...c, rate: hit }); if (c.rate - hit > 0) { all.length ? spread(id, all, { ...c, rate: c.rate - hit }) : term({ ...c, rate: c.rate - hit }); } }
            else all.length ? spread(id, all, c) : term(c);
            break;
          }
          case 'app': {
            const caches = aliveSucc(id, ['cache']), stores = aliveSucc(id, ['store']), queues = aliveSucc(id, ['queue']);
            const downReads = caches.length ? caches : plan.reads;
            if (c.k === 'r') {
              let rest = c.rate;
              if (stores.length) { const s = c.rate * 0.1; rest -= s; spread(id, stores, { ...c, rate: s }); }
              const cc = { ...c, rate: rest };
              if (downReads.length) spread(id, downReads, cc); else if (plan.anyDb || succOf(id).some(s => kindOf(s) === 'cache')) failSync(cc); else term(cc);
            } else if (queues.length) spread(id, queues, c);
            else if (plan.write) push(id, plan.write, c);
            else if (plan.anyDb) failSync(c);
            else term(c);
            break;
          }
          case 'cache': {
            if (c.k === 'r') {
              const hit = c.rate * P(n, 'hitRatio'); term({ ...c, rate: hit });
              const miss = { ...c, rate: c.rate - hit };
              if (miss.rate > 0) { if (plan.reads.length) spread(id, plan.reads, miss); else if (plan.anyDb) failSync(miss); else term(miss); }
            } else if (plan.write) push(id, plan.write, c);
            else if (plan.anyDb) failSync(c);
            else term(c);
            break;
          }
          case 'db': {
            if (c.k === 'w' && ch.dbReadOnly) { failSync(c); break; }
            term(c);
            break;
          }
          case 'queue': {
            if (c.a) break;
            term({ ...c, lat: c0.lat + 1 });
            fwd({ ...c, a: true }, all.length ? all : []); // async copy continues; with no workers it just sinks
            break;
          }
          case 'worker': case 'store': {
            if (n.type === 'worker') { const dbs = plan.write ? [plan.write] : aliveSucc(id, ['store']); if (c.k === 'w' && plan.write && ch.dbReadOnly) break; dbs.length ? spread(id, dbs, c) : 0; } else term(c);
            break;
          }
          default: term(c);
        }
      }
      if (n.type === 'queue') { /* stateful drain handled below */ }
    }
    // queue state: depth carries the async backlog (approximated from sync write inflow vs worker capacity)
    for (const id of order) {
      const n = byId[id]; if (n.type !== 'queue' || !alive(id)) continue;
      const inRate = ins[id].filter(c => !c.a).reduce((s, c) => s + c.rate, 0);
      const wcap = aliveSucc(id, ['worker']).reduce((s, w) => s + capOf(byId[w]), 0) || Infinity;
      const d0 = depth[id] || 0, outRate = Math.min(inRate + d0 / dt, wcap);
      let d1 = d0 + (inRate - outRate) * dt;
      const capQ = P(n, 'capacity');
      if (d1 > capQ) { failed += (d1 - capQ) / dt; nodeStat[id].drops = ewma(nodeStat[id].drops, (d1 - capQ) / dt); d1 = capQ; }
      depth[id] = Math.max(0, d1);
      nodeStat[id].util = ewma(nodeStat[id].util, capQ ? depth[id] / capQ : 0, 0.5);
    }
    // latency samples from terminal chunks (weighted, with an exponential tail for realism)
    const tw = terminals.reduce((s, t) => s + t.rate, 0);
    if (tw > 0) for (let i = 0; i < 60; i++) {
      let x = rnd() * tw, t = terminals[terminals.length - 1];
      for (const c of terminals) { x -= c.rate; if (x <= 0) { t = c; break; } }
      ring.push(t.lat * (0.7 + 0.3 * -Math.log(Math.max(rnd(), 1e-9))));
    }
    if (ring.length > RING) ring.splice(0, ring.length - RING);
    tot.offered = ewma(tot.offered, offered); tot.failed = ewma(tot.failed, Math.min(failed, offered));
    lastOffered = offered; time += dtMs;
  }

  const pct = (arr, p) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(p * arr.length))] : 0);
  return {
    graph: g,
    setChaos(c) { ch = { ...c }; },
    step(dtMs = 100) { tick(dtMs); },
    metrics() {
      const s = [...ring].sort((a, b) => a - b), nodes = {};
      let bottleneck = null, top = 0;
      for (const n of g.nodes) {
        const x = nodeStat[n.id]; nodes[n.id] = { util: +x.util.toFixed(4), rps: +x.rps.toFixed(2), readRps: +x.readRps.toFixed(2), writeRps: +x.writeRps.toFixed(2), drops: +x.drops.toFixed(2) };
        if (n.type !== 'client' && x.util > top) { top = x.util; bottleneck = n.id; }
      }
      const off = tot.offered || 0;
      return {
        p50: +pct(s, 0.5).toFixed(2), p95: +pct(s, 0.95).toFixed(2), p99: +pct(s, 0.99).toFixed(2),
        throughput: +Math.max(0, off - tot.failed).toFixed(2), offered: +off.toFixed(2),
        errorRate: off > 0 ? +Math.min(1, tot.failed / off).toFixed(4) : 0,
        nodes, bottleneck: top > 0.05 ? bottleneck : null, cost: graphCost(g),
      };
    },
    /** Up to 200 in-flight request dots: {edge: "from>to", t: 0..1 along the edge, ok}. */
    sampleRequests() {
      const keys = g.edges.map(e => `${e.from}>${e.to}`).filter(k => edgeFlow[k] > 0), total = keys.reduce((s, k) => s + edgeFlow[k], 0);
      const out = [];
      for (const k of keys) {
        const to = k.split('>')[1], n = Math.max(1, Math.round(150 * edgeFlow[k] / total)), bad = nodeStat[to]?.drops / Math.max(1, nodeStat[to]?.rps) || 0;
        for (let i = 0; i < n && out.length < 200; i++) out.push({ edge: k, t: ((time / 1000) * 0.8 + i / n) % 1, ok: !(!alive(to)) && ((i * 0.618) % 1) >= bad });
      }
      return out;
    },
  };
}

/** Run a graph headless for `seconds` (dt 100 ms) and return the metrics. */
export function simulate(graph, { seconds = 20, seed = 1, chaos = {}, dtMs = 100 } = {}) {
  const sim = createSim(graph, { seed, chaos });
  for (let t = 0; t < seconds * 1000; t += dtMs) sim.step(dtMs);
  return sim.metrics();
}
