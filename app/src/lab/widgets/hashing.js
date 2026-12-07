// Consistent hashing vs hash mod N. Pure: servers are ids, keys are strings.
import { hash32 } from './util.js';

export const SPACE = 4294967296;
export const makeKeys = (n = 200) => Array.from({ length: n }, (_, i) => 'key-' + i);
export const serverName = i => String.fromCharCode(65 + i);

/** Sorted ring of virtual nodes: [{ pos, server }]. */
export function buildRing(servers, vnodes) {
  const ring = [];
  for (const s of servers) for (let v = 0; v < vnodes; v++) ring.push({ pos: hash32(`srv-${s}#${v}`), server: s });
  return ring.sort((a, b) => a.pos - b.pos || a.server - b.server);
}

/** First virtual node clockwise from the key's hash (binary search, wraps around). */
export function ringOwner(ring, key) {
  const h = hash32(key);
  let lo = 0, hi = ring.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ring[m].pos < h) lo = m + 1; else hi = m; }
  return ring[lo % ring.length].server;
}

export const modOwner = (servers, key) => servers[hash32(key) % servers.length];

export function assign(servers, vnodes, keys) {
  const ring = buildRing(servers, vnodes);
  return { ring: keys.map(k => ringOwner(ring, k)), mod: keys.map(k => modOwner(servers, k)) };
}

const fraction = (a, b) => a.reduce((n, x, i) => n + (x !== b[i] ? 1 : 0), 0) / a.length;

/** Add or remove a server and report how many keys changed owner under each scheme. */
export function change(servers, vnodes, keys, action) {
  const next = action === 'add' ? [...servers, Math.max(-1, ...servers) + 1] : servers.slice(0, -1);
  const a = assign(servers, vnodes, keys), b = assign(next, vnodes, keys);
  const movedKeys = new Set(keys.map((_, i) => i).filter(i => a.ring[i] !== b.ring[i]));
  return { servers: next, ring: fraction(a.ring, b.ring), mod: fraction(a.mod, b.mod), movedKeys };
}

/** Keys per server under the ring, for the balance read-out. */
export function load(owners, servers) {
  return servers.map(s => owners.filter(o => o === s).length);
}
