// A tiny deterministic Raft: 5 nodes, randomized election timeouts, terms, votes, heartbeats, log replication and
// majority commit. Time is discrete (one `step` = one tick). All functions are pure: they clone and return new state.
import { rng } from './util.js';

export const N = 5, MAJ = 3, HB = 3, DELAY = 1, T_MIN = 10, T_MAX = 20;

const draw = st => { const r = rng(st.seed); const v = r(); st.seed = (st.seed + 0x6d2b79f5 + (v * 1e9 | 0)) | 0; return v; };
const timeout = st => T_MIN + Math.floor(draw(st) * (T_MAX - T_MIN + 1));
const lastTerm = n => n.log.length ? n.log[n.log.length - 1].term : 0;
const ev = (st, e) => { st.events.push({ tick: st.tick, ...e }); if (st.events.length > 8) st.events.shift(); };

export function create(seed = 7) {
  const st = { tick: 0, seed, nodes: [], msgs: [], groups: null, leaders: {}, stats: { killedLeaderTerm: null, minorityWrites: 0 }, events: [], nextCmd: 1 };
  for (let id = 0; id < N; id++) st.nodes.push({ id, alive: true, role: 'follower', term: 0, votedFor: null, log: [], commit: 0, timer: 0, votes: [], next: [], match: [], hb: 0 });
  for (const n of st.nodes) n.timer = timeout(st);
  return st;
}

export const canReach = (st, a, b) => !st.groups || st.groups.some(g => g.includes(a) && g.includes(b));
const send = (st, from, to, m) => st.msgs.push({ ...m, from, to, at: st.tick + DELAY });

function sendAE(st, n, j) {
  const prevIdx = n.next[j];
  send(st, n.id, j, { type: 'ae', term: n.term, prevIdx, prevTerm: prevIdx ? n.log[prevIdx - 1].term : 0, entries: n.log.slice(prevIdx), commit: n.commit });
}
function beat(st, n) { n.hb = HB; for (let j = 0; j < N; j++) if (j !== n.id) sendAE(st, n, j); }

function elect(st, n) {
  n.term++; n.role = 'candidate'; n.votedFor = n.id; n.votes = [n.id]; n.timer = timeout(st);
  ev(st, { k: 'elect', id: n.id, term: n.term });
  for (let j = 0; j < N; j++) if (j !== n.id) send(st, n.id, j, { type: 'rv', term: n.term, lastIdx: n.log.length, lastTerm: lastTerm(n) });
}

function lead(st, n) {
  n.role = 'leader'; n.next = Array(N).fill(n.log.length); n.match = Array(N).fill(0);
  const l = st.leaders[n.term] ||= [];
  if (!l.includes(n.id)) l.push(n.id);
  ev(st, { k: 'leader', id: n.id, term: n.term });
  beat(st, n);
}

function advance(st, n) {
  for (let idx = n.log.length; idx > n.commit; idx--) {
    if (n.log[idx - 1].term !== n.term) break; // Raft only commits current-term entries by counting
    const have = 1 + n.match.filter((m, j) => j !== n.id && m >= idx).length;
    if (have >= MAJ) { n.commit = idx; ev(st, { k: 'commit', id: n.id, idx }); break; }
  }
}

function handle(st, n, m) {
  if (m.term > n.term) {
    if (n.role === 'leader') ev(st, { k: 'stepdown', id: n.id, term: m.term });
    n.term = m.term; n.votedFor = null; n.role = 'follower'; n.timer = timeout(st);
  }
  if (m.type === 'rv') {
    const upToDate = m.lastTerm > lastTerm(n) || (m.lastTerm === lastTerm(n) && m.lastIdx >= n.log.length);
    const grant = m.term === n.term && (n.votedFor === null || n.votedFor === m.from) && upToDate;
    if (grant) { n.votedFor = m.from; n.timer = timeout(st); }
    send(st, n.id, m.from, { type: 'rvr', term: n.term, granted: grant });
  } else if (m.type === 'rvr') {
    if (n.role === 'candidate' && m.term === n.term && m.granted && !n.votes.includes(m.from)) {
      n.votes.push(m.from);
      if (n.votes.length >= MAJ) lead(st, n);
    }
  } else if (m.type === 'ae') {
    if (m.term < n.term) return send(st, n.id, m.from, { type: 'aer', term: n.term, ok: false });
    n.role = 'follower'; n.timer = timeout(st);
    if (m.prevIdx > n.log.length || (m.prevIdx > 0 && n.log[m.prevIdx - 1].term !== m.prevTerm)) return send(st, n.id, m.from, { type: 'aer', term: n.term, ok: false });
    let i = m.prevIdx;
    for (const e of m.entries) { if (n.log[i] && n.log[i].term !== e.term) n.log.length = i; if (!n.log[i]) n.log.push(e); i++; }
    if (m.commit > n.commit) n.commit = Math.min(m.commit, i);
    send(st, n.id, m.from, { type: 'aer', term: n.term, ok: true, match: i });
  } else if (m.type === 'aer') {
    if (n.role !== 'leader' || m.term !== n.term) return;
    if (m.ok) { n.match[m.from] = Math.max(n.match[m.from], m.match); n.next[m.from] = n.match[m.from]; advance(st, n); }
    else n.next[m.from] = Math.max(0, n.next[m.from] - 1);
  }
}

/** Advance one tick: deliver due messages, then run heartbeat / election timers. */
export function step(prev) {
  const st = structuredClone(prev);
  st.tick++;
  const due = st.msgs.filter(m => m.at <= st.tick);
  st.msgs = st.msgs.filter(m => m.at > st.tick);
  for (const m of due) { const n = st.nodes[m.to]; if (n.alive && canReach(st, m.from, m.to)) handle(st, n, m); }
  for (const n of st.nodes) {
    if (!n.alive) continue;
    if (n.role === 'leader') { if (--n.hb <= 0) beat(st, n); }
    else if (--n.timer <= 0) elect(st, n);
  }
  return st;
}

export function run(st, ticks) { for (let i = 0; i < ticks; i++) st = step(st); return st; }

/** Highest-term alive leader, or null. */
export const leaderOf = st => st.nodes.filter(n => n.alive && n.role === 'leader').sort((a, b) => b.term - a.term)[0] || null;

/** Client write to a specific node; only a leader accepts it. */
export function clientWrite(prev, id) {
  const st = structuredClone(prev), n = st.nodes[id];
  if (!n.alive || n.role !== 'leader') return { st: prev, ok: false };
  n.log.push({ term: n.term, cmd: st.nextCmd++ });
  if (st.groups) { const g = st.groups.find(x => x.includes(id)); if (g && g.length < MAJ) st.stats.minorityWrites++; }
  ev(st, { k: 'write', id, idx: n.log.length });
  beat(st, n);
  return { st, ok: true };
}

export function kill(prev, id) {
  const st = structuredClone(prev), n = st.nodes[id];
  if (!n.alive) return prev;
  if (n.role === 'leader') st.stats.killedLeaderTerm = n.term;
  n.alive = false; n.role = 'follower'; ev(st, { k: 'kill', id });
  return st;
}
export function revive(prev, id) {
  const st = structuredClone(prev), n = st.nodes[id];
  if (n.alive) return prev;
  n.alive = true; n.role = 'follower'; n.timer = timeout(st); ev(st, { k: 'revive', id });
  return st;
}

/** groups: array of id arrays (a network partition) or null to heal. */
export function setPartition(prev, groups) {
  const st = structuredClone(prev);
  st.groups = groups; ev(st, { k: groups ? 'split' : 'heal' });
  return st;
}
/** 2|3 split that strands the current leader (plus one follower) in the minority. */
export function strandLeader(st) {
  const l = leaderOf(st);
  if (!l) return [[0, 1], [2, 3, 4]];
  const other = st.nodes.find(n => n.id !== l.id).id;
  return [[l.id, other], st.nodes.map(n => n.id).filter(i => i !== l.id && i !== other)];
}
export const minorityOf = st => st.groups ? st.groups.find(g => g.length < MAJ) || null : null;

/** True if no term has had two different leaders (Raft election safety). */
export const electionSafe = st => Object.values(st.leaders).every(l => l.length <= 1);
