// Quorum reads/writes over N replicas with replication lag. No failures: every replica eventually gets every write.
// A write touches W random replicas immediately (that is when it is acknowledged); the rest catch up `lag` ticks later.
import { rng } from './util.js';

export const fresh = ({ N, R, W }) => R + W > N;

export function simulate({ N, R, W, lag, readRepair = false, ticks = 100, readsPerTick = 3, writeEvery = 2, seed = 1 }) {
  const r = rng(seed * 7919 + N * 31 + R * 7 + W);
  const pick = k => { const ids = [...Array(N).keys()]; for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } return ids.slice(0, k); };
  const ver = Array(N).fill(0), pending = [];
  let latest = 0, reads = 0, stale = 0, last = null;
  const trail = [];
  const apply = (i, v) => { if (v > ver[i]) ver[i] = v; };
  for (let t = 0; t < ticks; t++) {
    for (let i = pending.length - 1; i >= 0; i--) if (pending[i].at <= t) { apply(pending[i].i, pending[i].v); pending.splice(i, 1); }
    if (t % writeEvery === 0) {
      const v = ++latest, now = new Set(pick(W));
      for (let i = 0; i < N; i++) { if (now.has(i) || lag === 0) apply(i, v); else pending.push({ i, v, at: t + lag }); }
    }
    for (let k = 0; k < readsPerTick; k++) {
      const asked = pick(R), got = Math.max(...asked.map(i => ver[i]));
      reads++;
      const isStale = got < latest;
      if (isStale) stale++;
      trail.push(isStale);
      last = { asked, got, latest, stale: isStale, ver: [...ver] };
      if (readRepair) for (const i of asked) apply(i, got);
    }
  }
  return { reads, stale, pct: reads ? stale / reads : 0, last, ver, trail: trail.slice(-60) };
}
