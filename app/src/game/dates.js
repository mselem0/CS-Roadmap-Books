// Date helpers on local calendar days ("YYYY-MM-DD"), noon-anchored to dodge DST edges.
export const DAY_MS = 86400000;
export const iso = d => d.toLocaleDateString('en-CA');
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
export const parse = s => new Date(s + 'T12:00:00');
export const addDays = (s, n) => iso(new Date(parse(s).getTime() + n * DAY_MS));
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / DAY_MS);
