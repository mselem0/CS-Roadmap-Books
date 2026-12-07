// Cache-aside vs write-through vs write-back over one deterministic op stream (1 op = 1 tick). LRU cache of `cap` keys.
import { rng } from './util.js';

export const STRATEGIES = ['aside', 'through', 'back'];
const KEYS = 24;

/** Skewed key popularity (a few hot keys) and a write/read mix, same stream for every strategy. */
export function ops(writePct, n = 300, seed = 5) {
  const r = rng(seed);
  return Array.from({ length: n }, () => ({ key: Math.floor(KEYS * Math.pow(r(), 2.2)), write: r() * 100 < writePct }));
}

export function simulate({ strategy, writePct, ttl, invalidate = false, flushEvery = 16, cap = 8, n = 300, seed = 5 }) {
  const stream = ops(writePct, n, seed);
  const db = new Map(), cache = new Map(); // db: key -> ver ; cache: key -> { ver, at, dirty }
  const dbVer = k => db.get(k) || 0;
  let reads = 0, hits = 0, dbReads = 0, dbWrites = 0, stale = 0, writes = 0, tick = 0;
  const pendingWrites = new Map(); // write-back: key -> number of writes not yet in the DB
  const persist = (k, e) => { db.set(k, Math.max(dbVer(k), e.ver)); dbWrites++; e.dirty = false; pendingWrites.delete(k); };
  const evict = k => { const e = cache.get(k); if (e?.dirty) persist(k, e); cache.delete(k); };
  const touch = (k, e) => { cache.delete(k); cache.set(k, e); while (cache.size > cap) evict(cache.keys().next().value); };
  for (const op of stream) {
    tick++;
    if (strategy === 'back' && tick % flushEvery === 0) for (const [k, e] of cache) if (e.dirty) persist(k, e);
    const { key } = op, e = cache.get(key), live = e && tick - e.at < ttl;
    if (e && !live) evict(key);
    if (op.write) {
      writes++;
      if (strategy === 'aside') { db.set(key, dbVer(key) + 1); dbWrites++; if (invalidate) cache.delete(key); }
      else if (strategy === 'through') { const ver = Math.max(dbVer(key), cache.get(key)?.ver || 0) + 1; db.set(key, ver); dbWrites++; touch(key, { ver, at: tick, dirty: false }); }
      else { const ver = Math.max(dbVer(key), cache.get(key)?.ver || 0) + 1; touch(key, { ver, at: tick, dirty: true }); pendingWrites.set(key, (pendingWrites.get(key) || 0) + 1); }
    } else {
      reads++;
      if (live && cache.has(key)) { hits++; const truth = Math.max(dbVer(key), e.ver); if (e.ver < truth) stale++; touch(key, e); }
      else { dbReads++; touch(key, { ver: dbVer(key), at: tick, dirty: false }); }
    }
  }
  const lostWrites = [...pendingWrites.values()].reduce((s, x) => s + x, 0);
  return { strategy, reads, writes, hits, hitRatio: reads ? hits / reads : 0, dbReads, dbWrites, staleReads: stale, staleRate: reads ? stale / reads : 0, dirtyKeys: pendingWrites.size, lostWrites };
}

export const compare = p => Object.fromEntries(STRATEGIES.map(s => [s, simulate({ ...p, strategy: s })]));
