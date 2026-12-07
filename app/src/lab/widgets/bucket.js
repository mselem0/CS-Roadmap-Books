// Token bucket vs sliding-window log. Time is in whole seconds; `arrivals[t]` requests arrive at second t.

/** Burst: `load` requests at t=0 and again at t=15. Steady: `load` requests every second. */
export function traffic(pattern, load, ticks = 30) {
  const a = Array(ticks).fill(0);
  if (pattern === 'steady') return a.fill(load);
  for (let t = 0; t < ticks; t += 15) a[t] = load;
  return a;
}

/** Bucket starts full, refills `rate` tokens/second up to `capacity`, each allowed request costs one token. */
export function runBucket(arrivals, { capacity, rate }) {
  let tokens = capacity;
  return arrivals.map((n, t) => {
    if (t > 0) tokens = Math.min(capacity, tokens + rate);
    const allowed = Math.min(n, Math.floor(tokens));
    tokens -= allowed;
    return { arrived: n, allowed, blocked: n - allowed, tokens };
  });
}

/** Keeps a log of allowed timestamps; allows while fewer than `limit` fall inside the last `window` seconds. */
export function runWindow(arrivals, { limit, window }) {
  const log = [];
  return arrivals.map((n, t) => {
    while (log.length && log[0] <= t - window) log.shift();
    const allowed = Math.max(0, Math.min(n, limit - log.length));
    for (let i = 0; i < allowed; i++) log.push(t);
    return { arrived: n, allowed, blocked: n - allowed, tokens: limit - log.length };
  });
}

export const sum = (rows, key, from = 0) => rows.slice(from).reduce((s, r) => s + r[key], 0);

export function simulate({ capacity, rate, pattern, load, window = 10, ticks = 30 }) {
  const arrivals = traffic(pattern, load, ticks);
  const tb = runBucket(arrivals, { capacity, rate });
  const sw = runWindow(arrivals, { limit: rate * window, window });
  return { arrivals, tb, sw, limit: rate * window, window,
    tbAllowed: sum(tb, 'allowed'), swAllowed: sum(sw, 'allowed'), total: sum(tb, 'arrived'),
    tbFirst: tb[0].allowed, swFirst: sw[0].allowed };
}
