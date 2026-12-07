import { describe, it, expect } from 'vitest';
import { create, step, run, leaderOf, clientWrite, kill, revive, setPartition, strandLeader, electionSafe, N } from './raft.js';
import { rng } from './util.js';

const elected = seed => { let st = create(seed); for (let i = 0; i < 120 && !leaderOf(st); i++) st = step(st); return st; };

describe('raft', () => {
  it('elects exactly one leader in a healthy cluster', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const st = run(elected(seed), 30);
      expect(st.nodes.filter(n => n.role === 'leader')).toHaveLength(1);
      expect(new Set(st.nodes.map(n => n.term)).size).toBe(1);
    }
  });

  it('never has two leaders in one term under random kills, revives and partitions', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = rng(seed * 101);
      let st = create(seed);
      for (let t = 0; t < 400; t++) {
        st = step(st);
        if (t % 9 === 0) {
          const x = r(), id = Math.floor(r() * N);
          if (x < 0.25) st = kill(st, id);
          else if (x < 0.5) st = revive(st, id);
          else if (x < 0.6) st = setPartition(st, strandLeader(st));
          else if (x < 0.7) st = setPartition(st, null);
          else if (x < 0.85) { const l = leaderOf(st); if (l) st = clientWrite(st, l.id).st; }
        }
        expect(electionSafe(st)).toBe(true);
      }
    }
  });

  it('commits a write once a majority has it', () => {
    let st = elected(3);
    const l = leaderOf(st);
    st = clientWrite(st, l.id).st;
    expect(st.nodes[l.id].commit).toBe(0);
    st = run(st, 12);
    expect(st.nodes[l.id].commit).toBe(1);
    expect(st.nodes.filter(n => n.commit === 1).length).toBeGreaterThanOrEqual(3);
  });

  it('cannot commit without a majority alive, and commits again after a revive', () => {
    let st = run(elected(5), 10);
    const l = leaderOf(st);
    const others = st.nodes.filter(n => n.id !== l.id).map(n => n.id);
    for (const id of others.slice(0, 3)) st = kill(st, id);
    st = clientWrite(st, l.id).st;
    st = run(st, 80);
    expect(st.nodes.every(n => n.commit === 0)).toBe(true);
    st = revive(st, others[0]);
    st = run(st, 60);
    expect(st.nodes[l.id].commit).toBe(1);
  });

  it('a minority partition cannot commit; the majority elects a new leader and commits', () => {
    let st = run(elected(2), 10);
    const l = leaderOf(st);
    const groups = strandLeader(st);
    st = setPartition(st, groups);
    st = clientWrite(st, l.id).st;
    st = run(st, 80);
    expect(st.nodes[l.id].commit).toBe(0);
    expect(st.nodes[l.id].log.length).toBe(1);
    const maj = leaderOf({ ...st, nodes: st.nodes.filter(n => groups[1].includes(n.id)) });
    expect(maj).not.toBeNull();
    expect(maj.term).toBeGreaterThan(l.term);
    st = clientWrite(st, maj.id).st;
    st = run(st, 20);
    expect(st.nodes[maj.id].commit).toBe(1);
    // heal: the stranded leader steps down and its uncommitted entry is replaced
    st = run(setPartition(st, null), 60);
    expect(st.nodes.filter(n => n.role === 'leader')).toHaveLength(1);
    const lens = new Set(st.nodes.map(n => n.log.length));
    expect(lens.size).toBe(1);
    expect(electionSafe(st)).toBe(true);
  });

  it('a new leader has a higher term after the old one is killed', () => {
    let st = run(elected(4), 5);
    const l = leaderOf(st);
    st = kill(st, l.id);
    st = run(st, 60);
    const n = leaderOf(st);
    expect(n).not.toBeNull();
    expect(n.term).toBeGreaterThan(l.term);
  });
});
