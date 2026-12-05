// What the focus view shows under the clock: the running problem, else the first open one, else the reading / lesson title.
import { dayProblems } from '../game/plan.js';

export function focusTarget(day, ds, step, books = {}) {
  if (step?.id === 'solve') {
    const probs = dayProblems(day), pm = ds?.problems || {};
    const p = probs.find(x => pm[x.key]?.startedAt && !pm[x.key]?.level) || probs.find(x => !pm[x.key]?.level) || probs[0];
    if (p) return { kind: 'problem', title: p.name };
  }
  if (step?.id === 'read') return { kind: 'reading', title: books[day.read?.[0]?.book] || day.title };
  return { kind: 'title', title: day.title };
}
