import { describe, it, expect } from 'vitest';
import { simulate, fresh } from './quorum.js';

describe('quorum', () => {
  it('R+W>N gives zero stale reads for every N/R/W/lag/seed', () => {
    for (let N = 2; N <= 7; N++) for (let R = 1; R <= N; R++) for (let W = 1; W <= N; W++) {
      if (!fresh({ N, R, W })) continue;
      for (const lag of [0, 3, 8]) for (const seed of [1, 2, 3]) {
        expect(simulate({ N, R, W, lag, seed }).stale, `N${N} R${R} W${W} lag${lag}`).toBe(0);
      }
    }
  });
  it('R=W=1 with lag gives stale reads', () => {
    const s = simulate({ N: 3, R: 1, W: 1, lag: 4 });
    expect(s.stale).toBeGreaterThan(0);
    expect(s.pct).toBeGreaterThan(0.1);
  });
  it('no lag means no stale reads even at R=W=1', () => {
    expect(simulate({ N: 3, R: 1, W: 1, lag: 0 }).stale).toBe(0);
  });
  it('more lag means more stale reads', () => {
    expect(simulate({ N: 5, R: 1, W: 1, lag: 8 }).pct).toBeGreaterThan(simulate({ N: 5, R: 1, W: 1, lag: 1 }).pct);
  });
  it('read repair lowers the stale rate when R+W<=N', () => {
    const base = simulate({ N: 5, R: 2, W: 1, lag: 6 }), rr = simulate({ N: 5, R: 2, W: 1, lag: 6, readRepair: true });
    expect(base.stale).toBeGreaterThan(0);
    expect(rr.stale).toBeLessThan(base.stale);
  });
});
