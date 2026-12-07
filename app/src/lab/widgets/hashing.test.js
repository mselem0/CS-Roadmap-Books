import { describe, it, expect } from 'vitest';
import { makeKeys, assign, change, buildRing, load } from './hashing.js';

const keys = makeKeys(3000);
const five = [0, 1, 2, 3, 4];

describe('consistent hashing', () => {
  it('moves about 1/N of the keys on add with virtual nodes', () => {
    const r = change(five, 150, keys, 'add');
    expect(r.servers).toHaveLength(6);
    expect(r.ring).toBeGreaterThan(0.1);
    expect(r.ring).toBeLessThan(0.24);
  });
  it('moves about 1/N of the keys on remove with virtual nodes', () => {
    const r = change(five, 150, keys, 'remove');
    expect(r.servers).toHaveLength(4);
    expect(r.ring).toBeGreaterThan(0.12);
    expect(r.ring).toBeLessThan(0.3);
  });
  it('mod-N moves most of the keys', () => {
    expect(change(five, 150, keys, 'add').mod).toBeGreaterThan(0.7);
    expect(change(five, 150, keys, 'remove').mod).toBeGreaterThan(0.6);
  });
  it('only keys that now belong to the new server move on add', () => {
    const r = change(five, 100, keys, 'add');
    const after = assign(r.servers, 100, keys).ring;
    for (const i of r.movedKeys) expect(after[i]).toBe(5);
  });
  it('more virtual nodes balance the load better', () => {
    const spread = v => { const l = load(assign(five, v, keys).ring, five); return Math.max(...l) - Math.min(...l); };
    expect(spread(200)).toBeLessThan(spread(1));
  });
  it('ring has servers x vnodes points', () => {
    expect(buildRing(five, 7)).toHaveLength(35);
  });
});
