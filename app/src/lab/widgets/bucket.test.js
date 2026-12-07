import { describe, it, expect } from 'vitest';
import { traffic, runBucket, runWindow, simulate, sum } from './bucket.js';

describe('token bucket', () => {
  it('allows exactly `capacity` requests from a burst when load exceeds capacity', () => {
    for (const capacity of [1, 5, 10, 20]) {
      const rows = runBucket(traffic('burst', 50), { capacity, rate: 2 });
      expect(rows[0].allowed).toBe(capacity);
      expect(rows[0].blocked).toBe(50 - capacity);
    }
  });
  it('allows the whole burst when it fits in the bucket', () => {
    expect(runBucket(traffic('burst', 4), { capacity: 10, rate: 1 })[0].allowed).toBe(4);
  });
  it('settles at the refill rate under steady overload', () => {
    const rows = runBucket(traffic('steady', 12, 60), { capacity: 10, rate: 3 });
    for (const r of rows.slice(20)) expect(r.allowed).toBe(3);
    expect(sum(rows, 'allowed', 20) / 40).toBe(3);
  });
  it('refills between bursts up to capacity', () => {
    const rows = runBucket(traffic('burst', 50, 30), { capacity: 10, rate: 1 });
    expect(rows[15].allowed).toBe(10); // 15 seconds of refill is capped at capacity
  });
});

describe('sliding window log', () => {
  it('never exceeds the limit inside any window', () => {
    const rows = runWindow(traffic('steady', 9, 40), { limit: 20, window: 10 });
    for (let t = 0; t < rows.length; t++) {
      const inWin = rows.slice(Math.max(0, t - 9), t + 1).reduce((s, r) => s + r.allowed, 0);
      expect(inWin).toBeLessThanOrEqual(20);
    }
  });
  it('allows a burst up to the limit, more than a small token bucket', () => {
    const s = simulate({ capacity: 5, rate: 2, pattern: 'burst', load: 50 });
    expect(s.tbFirst).toBe(5);
    expect(s.swFirst).toBe(20);
  });
});
