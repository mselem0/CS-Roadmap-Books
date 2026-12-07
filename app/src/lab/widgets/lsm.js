// LSM tree: memtable -> L0 SSTables (may overlap) -> compaction into L1 (sorted, non-overlapping), with per-file bloom filters.
import { hash32 } from './util.js';

export const KEYS = Array.from({ length: 12 }, (_, i) => 'k' + String(i + 1).padStart(2, '0'));
export const ABSENT = 'k99';
const BITS = 64;

const positions = key => [hash32(key + '#1') % BITS, hash32(key + '#2') % BITS];
function makeBloom(keys) { const b = Array(BITS).fill(0); for (const k of keys) for (const p of positions(k)) b[p] = 1; return b; }
export const bloomMay = (file, key) => positions(key).every(p => file.bloom[p]);

export const create = (memCap = 4) => ({ memCap, seq: 0, mem: {}, l0: [], l1: [], nextId: 1 });

function makeFile(st, level, entries) {
  entries.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { id: st.nextId++, level, entries, min: entries[0][0], max: entries.at(-1)[0], bloom: makeBloom(entries.map(e => e[0])) };
}

/** Write a key; a full memtable flushes to a new L0 file automatically. */
export function put(prev, key, value) {
  const st = structuredClone(prev);
  st.mem[key] = [value, ++st.seq];
  return Object.keys(st.mem).length >= st.memCap ? flush(st) : st;
}

export function flush(prev) {
  const st = structuredClone(prev), keys = Object.keys(st.mem);
  if (!keys.length) return prev;
  st.l0.unshift(makeFile(st, 0, keys.map(k => [k, ...st.mem[k]]))); // newest first
  st.mem = {};
  return st;
}

/** Merge every L0 file and the L1 files into fresh L1 files, keeping only the newest version of each key. */
export function compact(prev) {
  if (!prev.l0.length) return prev;
  const st = structuredClone(prev), newest = new Map();
  for (const f of [...st.l1, ...st.l0]) for (const [k, v, s] of f.entries) if (!newest.has(k) || newest.get(k)[1] < s) newest.set(k, [v, s]);
  const all = [...newest].map(([k, [v, s]]) => [k, v, s]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const size = st.memCap * 2;
  st.l0 = []; st.l1 = [];
  for (let i = 0; i < all.length; i += size) st.l1.push(makeFile(st, 1, all.slice(i, i + size)));
  return st;
}

export const fileCount = st => st.l0.length + st.l1.length;

/** Read path: memtable, then L0 newest-first, then the one L1 file covering the key. Counts SSTables actually read. */
export function get(st, key, { bloom = false } = {}) {
  const trace = (useBloom) => {
    if (st.mem[key]) return { found: true, value: st.mem[key][0], from: 'mem', checked: 0, files: [] };
    const files = [];
    const candidates = [...st.l0, ...st.l1.filter(f => f.min <= key && key <= f.max)];
    for (const f of candidates) {
      if (useBloom && !bloomMay(f, key)) continue;
      const hit = f.entries.find(e => e[0] === key);
      files.push({ id: f.id, level: f.level, hit: !!hit });
      if (hit) return { found: true, value: hit[1], from: 'L' + f.level, checked: files.length, files };
    }
    return { found: false, value: null, from: null, checked: files.length, files };
  };
  const r = trace(bloom);
  return { ...r, checkedNoBloom: bloom ? trace(false).checked : r.checked };
}
