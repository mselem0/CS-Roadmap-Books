import { describe, it, expect } from 'vitest';
import { simulate, compare } from './cache.js';

const base = { writePct: 40, ttl: 60 };

describe('cache patterns', () => {
  it('write-back issues fewer DB writes than write-through', () => {
    const c = compare(base);
    expect(c.through.dbWrites).toBe(c.through.writes);
    expect(c.back.dbWrites).toBeLessThan(c.through.dbWrites);
  });
  it('cache-aside serves stale reads until the TTL, and a shorter TTL reduces them', () => {
    const long = simulate({ ...base, strategy: 'aside', ttl: 80 }), short = simulate({ ...base, strategy: 'aside', ttl: 3 });
    expect(long.staleReads).toBeGreaterThan(0);
    expect(short.staleReads).toBeLessThan(long.staleReads);
  });
  it('invalidating on write removes cache-aside staleness', () => {
    expect(simulate({ ...base, strategy: 'aside', invalidate: true }).staleReads).toBe(0);
  });
  it('write-through and write-back never read stale data', () => {
    const c = compare(base);
    expect(c.through.staleReads).toBe(0);
    expect(c.back.staleReads).toBe(0);
  });
  it('only write-back can lose acknowledged writes on a crash', () => {
    const c = compare(base);
    expect(c.back.lostWrites).toBeGreaterThan(0);
    expect(c.aside.lostWrites).toBe(0);
    expect(c.through.lostWrites).toBe(0);
  });
  it('a read-only workload hits the cache and writes nothing', () => {
    const c = compare({ writePct: 0, ttl: 100 });
    for (const s of Object.values(c)) { expect(s.dbWrites).toBe(0); expect(s.hitRatio).toBeGreaterThan(0.5); }
  });
});
