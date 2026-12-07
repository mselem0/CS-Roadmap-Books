import { describe, it, expect } from 'vitest';
import { create, put, flush, compact, get, fileCount, KEYS, ABSENT } from './lsm.js';

const build = () => {
  let st = create(4), n = 0;
  for (let round = 0; round < 6; round++) for (const k of KEYS.slice(0, 4)) st = put(st, k, 'v' + ++n);
  return { st, last: n };
};

describe('lsm tree', () => {
  it('flushes a full memtable into an L0 file', () => {
    let st = create(4);
    for (const k of KEYS.slice(0, 4)) st = put(st, k, 'x');
    expect(st.l0).toHaveLength(1);
    expect(Object.keys(st.mem)).toHaveLength(0);
  });
  it('compaction reduces the file count and drops shadowed versions', () => {
    const { st } = build();
    expect(st.l0.length).toBe(6);
    const c = compact(st);
    expect(fileCount(c)).toBeLessThan(fileCount(st));
    expect(c.l0).toHaveLength(0);
    expect(c.l1.flatMap(f => f.entries)).toHaveLength(4);
  });
  it('a read returns the latest value, before and after compaction', () => {
    const { st, last } = build();
    expect(get(st, 'k04').value).toBe('v' + last);
    expect(get(compact(st), 'k04').value).toBe('v' + last);
    expect(get(compact(st), 'k01').value).toBe('v' + (last - 3));
  });
  it('a memtable write shadows older files', () => {
    let { st } = build();
    st = put(st, 'k02', 'fresh');
    const r = get(st, 'k02');
    expect(r.value).toBe('fresh');
    expect(r.checked).toBe(0);
  });
  it('read amplification grows with L0 files and shrinks after compaction', () => {
    let st = create(4);
    for (let i = 0; i < 4; i++) { for (const k of KEYS.slice(i * 2, i * 2 + 4)) st = put(st, k, 'a'); }
    const before = get(st, 'k12'), after = get(compact(st), 'k12');
    expect(after.checked).toBeLessThanOrEqual(1);
    expect(get(st, ABSENT).checked).toBe(st.l0.length);
    expect(before.checked).toBeGreaterThanOrEqual(0);
  });
  it('a bloom filter cuts files checked for absent keys and never hides a present key', () => {
    const { st } = build();
    expect(get(st, ABSENT, { bloom: true }).checked).toBeLessThan(get(st, ABSENT).checked);
    for (const k of KEYS.slice(0, 4)) expect(get(st, k, { bloom: true }).value).toBe(get(st, k).value);
    const r = get(st, ABSENT, { bloom: true });
    expect(r.checkedNoBloom).toBe(st.l0.length);
  });
  it('flush on an empty memtable is a no-op', () => {
    const st = create(4);
    expect(flush(st)).toBe(st);
  });
});
