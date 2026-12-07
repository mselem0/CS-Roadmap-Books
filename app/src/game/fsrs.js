// FSRS-5 scheduling for the whole app: plan/log problems and lesson recall questions.
// Card maths live in fsrs-core.js (re-exported here); this file adds the state-aware queue.
import { diffDays } from './dates.js';
import { logEntries, canonicalProblem } from './practice.js';
import { DECKS, cardKey } from '../data/decks/latency.js';
import { initCard, review, retrievability, cardFromLegacy, toDay, RECALL_GRADES } from './fsrs-core.js';

export * from './fsrs-core.js';

const normKey = k => (k.startsWith('lc:') ? k.toLowerCase() : k);
const dayOfMs = ms => (ms > 0 ? toDay(ms) : null);

/** The card of a pre-FSRS recall grade: graded once, on the best date we can recover. Null when ungraded/undated. */
export function cardFromRecall(r, dayState) {
  const g = RECALL_GRADES[r?.grade];
  const at = r?.at || dayState?.doneAt || dayOfMs(dayState?.u);
  return g && at ? review(initCard(at), g, at) : null;
}

/**
 * Grade a recall question (`grade`: yes | partly | no | null to clear) and schedule it. Run inside `update(...)`.
 * A regrade on the same day only replaces a card that has been reviewed once.
 */
export function gradeRecall(st, dayNum, i, grade, { date = toDay(Date.now()), now = Date.now() } = {}) {
  const d = (st.days[dayNum] ||= { items: {}, read: {}, problems: {}, recall: {}, u: 0 });
  d.recall ||= {};
  const r = (d.recall[i] ||= {});
  const base = r.card || cardFromRecall(r, d);
  r.grade = grade || null;
  if (!grade) delete r.card;
  else {
    const g = RECALL_GRADES[grade];
    r.card = !base || (base.last === date && base.reps <= 1) ? review(initCard(date), g, date) : base.last === date ? base : review(base, g, date);
    r.at = date;
  }
  d.u = Math.max(now, (d.u || 0) + 1);
  return r;
}

/** Grade a generic deck card (`key` = "deck:id"; yes|partly|no) and schedule it. Run inside `update(...)`. */
export function gradeCard(st, key, grade, { now = Date.now() } = {}) {
  st.cards ||= {};
  const e = st.cards[key];
  if (!e || !RECALL_GRADES[grade]) return null;
  const day = toDay(now);
  e.card = review(e.card || initCard(day), RECALL_GRADES[grade], day);
  e.grade = grade; e.u = Math.max(typeof now === 'number' ? now : Date.now(), (e.u || 0) + 1);
  return e;
}

/** Introduce up to `n` new cards of a deck per calendar day (counts cards already introduced today). Returns the new keys. */
export function introduceDeck(st, deckId, n = 5, { now = Date.now(), decks = DECKS } = {}) {
  const deck = decks[deckId];
  if (!deck) return [];
  st.cards ||= {};
  const day = toDay(now), stamp = typeof now === 'number' ? now : Date.now();
  let room = n - Object.values(st.cards).filter(e => e.deck === deckId && e.intro === day).length;
  const added = [];
  for (const c of deck.cards) {
    if (room <= 0) break;
    const key = cardKey(deckId, c.id);
    if (st.cards[key]) continue;
    st.cards[key] = { deck: deckId, id: c.id, intro: day, card: initCard(day), u: stamp };
    added.push(key); room--;
  }
  return added;
}

/** How many cards of the deck are not introduced yet. */
export const deckRemaining = (st, deckId, decks = DECKS) => (decks[deckId]?.cards || []).filter(c => !st.cards?.[cardKey(deckId, c.id)]).length;

/** Entry -> card for a plan retry / log entry: its FSRS card, a migrated legacy card, or null when it is finished. */
export function cardOfEntry(x) {
  if (!x || x.deleted || x.cleared) return null;
  if (x.card) return x.card;
  return x.due ? cardFromLegacy(x) : null;
}

/**
 * Everything due on `now`: plan retries, practice-log entries and graded recall questions, as
 * {kind: 'problem' | 'recall', source: 'plan' | 'log' | 'recall', bag, key, name, due, overdue, retrievability, card}.
 * Most urgent first: lowest retrievability, then the oldest due date. One row per problem.
 */
export function dueReviews(state, plan, now = Date.now()) {
  const day = toDay(now), out = [];
  const known = new Map();
  for (const d of plan?.days || []) for (const [src, id, name] of d.problems || []) known.set(normKey(`${src}:${id}`), name);
  const mk = (item, card) => ({ ...item, due: card.due, overdue: Math.max(0, diffDays(card.due, day)), retrievability: retrievability(card, day), card });
  const add = (item, card) => out.push(mk(item, card));
  for (const [key, r] of Object.entries(state.retry || {})) {
    const card = cardOfEntry(r), due = r?.due || card?.due;
    if (card && due && due <= day) add({ kind: 'problem', source: 'plan', bag: 'retry', key, pkey: normKey(r.src ? `${r.src}:${r.id}` : key), name: r.name || known.get(normKey(key)) || key }, { ...card, due });
  }
  for (const e of logEntries(state)) {
    const card = cardOfEntry(e), due = e.due || card?.due;
    if (card && due && due <= day) add({ kind: 'problem', source: 'log', bag: 'log', key: e.id, pkey: normKey(e.problemKey || canonicalProblem(e.url, e.name)), name: e.name }, { ...card, due });
  }
  const seen = new Map();
  out.sort((a, b) => a.due.localeCompare(b.due)).forEach(r => { if (!seen.has(r.pkey)) seen.set(r.pkey, r); });
  const rows = [...seen.values()];
  for (const d of plan?.days || []) {
    const ds = state.days?.[d.day];
    for (const [i, r] of Object.entries(ds?.recall || {})) {
      const card = r?.grade ? r.card || cardFromRecall(r, ds) : null;
      if (card && card.due <= day) rows.push(mk({ kind: 'recall', source: 'recall', bag: 'recall', key: `recall:${d.day}:${i}`, day: d.day, index: +i, name: d.recall?.[i] || '' }, card));
    }
  }
  for (const [key, e] of Object.entries(state.cards || {})) {
    const card = e?.card, def = DECKS[e?.deck]?.cards.find(c => c.id === e.id);
    if (card && def && card.due <= day) rows.push(mk({ kind: 'card', source: 'card', bag: 'cards', key, deck: e.deck, name: def.q, answer: def.a, note: def.note }, card));
  }
  return rows.sort((a, b) => a.retrievability - b.retrievability || a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
}
