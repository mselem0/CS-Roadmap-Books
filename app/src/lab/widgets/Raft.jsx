import { useEffect, useState } from 'preact/hooks';
import { AR } from '../../lib/ui.jsx';
import { Widget, Btn, useTicks, useReducedMotion } from './Shell.jsx';
import { create, step, run, leaderOf, clientWrite, kill, revive, setPartition, strandLeader, minorityOf, N, MAJ, T_MAX, HB } from './raft.js';

const CX = 170, CY = 150, RR = 100, NR = 26, CIRC = 2 * Math.PI * (NR + 5);
const pos = i => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [CX + RR * Math.cos(a), CY + RR * Math.sin(a)]; };
const ROLE = { leader: 'قائد', candidate: 'مرشح', follower: 'متابع' };
const EV = {
  elect: e => `N${e.id} بدأ انتخاب (term ${e.term})`, leader: e => `N${e.id} بقى قائد (term ${e.term})`,
  commit: e => `N${e.id} عمل commit للإدخال ${e.idx}`, write: e => `كتابة جديدة على N${e.id}`,
  stepdown: e => `القائد N${e.id} نزل لمتابع (term ${e.term})`, kill: e => `N${e.id} وقع`, revive: e => `N${e.id} رجع`,
  split: () => 'الشبكة اتقسمت', heal: () => 'الشبكة اتلمّت',
};

export function Raft() {
  const [st, setSt] = useState(() => create(7));
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => { if (!playing || reduced) return; const id = setInterval(() => setSt(s => step(s)), 500); return () => clearInterval(id); }, [playing, reduced]);

  const leader = leaderOf(st), minor = minorityOf(st);
  const minorLeader = minor && st.nodes.find(n => n.alive && n.role === 'leader' && minor.includes(n.id));
  const alive = st.nodes.filter(n => n.alive).length;
  const toggle = id => setSt(s => s.nodes[id].alive ? kill(s, id) : revive(s, id));
  const ticks = useTicks({
    a: st.stats.killedLeaderTerm !== null && !!leader && leader.term > st.stats.killedLeaderTerm,
    b: st.nodes.some(n => n.commit >= 1),
    c: !!minor && st.stats.minorityWrites > 0 && !!minorLeader && minorLeader.log.length > minorLeader.commit,
  });
  const summary = `tick ${AR(st.tick)}. ` + (leader ? `القائد N${leader.id} في term ${AR(leader.term)}، وعنده ${AR(leader.log.length)} إدخال، ${AR(leader.commit)} منها committed (محتاج ${AR(MAJ)} من ${AR(N)}). ` : 'مفيش قائد دلوقتي؛ العقد بتنتظر انتهاء الـ timeout وتنتخب. ')
    + `${AR(alive)} عقد شغالة.` + (minor ? ` الشبكة مقسومة ${AR(minor.length)}|${AR(N - minor.length)}${minorLeader ? ` والقائد N${minorLeader.id} معزول في الأقلية` : ''}.` : '');
  const doWrite = id => setSt(s => clientWrite(s, id).st);
  const split = () => setSt(s => setPartition(s, s.groups ? null : strandLeader(s)));
  const reset = () => { setPlaying(false); setSt(create(((st.seed ^ 0x9e37) | 0) % 997 + 1)); };

  return <Widget kind="raft" title="Raft: انتخاب قائد وreplication" intro="اضغط على أي عقدة لإيقافها أو تشغيلها. الحلقة البرتقالية عدّاد الـ election timeout العشوائي لكل عقدة."
    summary={summary} ticks={ticks} challenges={[
      { id: 'a', text: 'اقتل القائد وشوف عقدة تانية تتنتخب بـ term أعلى.' },
      { id: 'b', text: 'اضغط "اكتب" وراقب الإدخال لحد ما يتعمل commit بعد ما الأغلبية تكرره.' },
      { id: 'c', text: 'قسّم الشبكة 2|3 واكتب على القائد المعزول: الإدخال بيفضل غير committed.' }]}
    controls={<>
      {!reduced && <Btn pressed={playing} onClick={() => setPlaying(p => !p)}>{playing ? 'إيقاف' : 'تشغيل'}</Btn>}
      <Btn onClick={() => setSt(s => step(s))}>خطوة</Btn>
      <Btn onClick={() => setSt(s => run(s, 5))}>5 خطوات</Btn>
      <Btn onClick={() => leader && doWrite(leader.id)} disabled={!leader}>اكتب</Btn>
      <Btn onClick={() => minorLeader && doWrite(minorLeader.id)} disabled={!minorLeader}>اكتب على الأقلية</Btn>
      <Btn onClick={() => leader && setSt(s => kill(s, leader.id))} disabled={!leader}>اقتل القائد</Btn>
      <Btn onClick={split} pressed={!!st.groups}>{st.groups ? 'لمّ الشبكة' : 'قسّم الشبكة 2|3'}</Btn>
      <Btn onClick={reset}>إعادة</Btn>
    </>}>
    <svg class="wgt-svg" viewBox="0 0 340 310" role="group" aria-label="خمس عقد Raft في دائرة" focusable="false">
      {st.nodes.map(n => { const [x, y] = pos(n.id); return st.nodes.filter(m => m.id > n.id).map(m => { const [x2, y2] = pos(m.id); return <line key={n.id + '-' + m.id} class="rf-link" x1={x} y1={y} x2={x2} y2={y2} />; }); })}
      {st.msgs.slice(-24).map((m, i) => { const [x1, y1] = pos(m.from), [x2, y2] = pos(m.to); return <circle key={i} class={'rf-msg ' + m.type} cx={x1 + (x2 - x1) * .62} cy={y1 + (y2 - y1) * .62} r="3.5" />; })}
      {st.nodes.map(n => {
        const [x, y] = pos(n.id), role = n.alive ? n.role : 'dead', frac = n.alive ? (n.role === 'leader' ? n.hb / HB : n.timer / T_MAX) : 0;
        return <g key={n.id} class={'rf-node ' + role} role="button" tabindex="0" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
          aria-label={`عقدة ${n.id}: ${n.alive ? ROLE[n.role] : 'واقعة'}، term ${n.term}. اضغط ${n.alive ? 'لإيقافها' : 'لتشغيلها'}`}
          onClick={() => toggle(n.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(n.id); } }}>
          {minor?.includes(n.id) && <circle class="rf-minor" r={NR + 10} />}
          <circle class="body" r={NR} />
          {n.alive && <circle class="rf-timer" r={NR + 5} stroke-dasharray={`${(Math.max(0, Math.min(1, frac)) * CIRC).toFixed(1)} ${CIRC.toFixed(1)}`} transform="rotate(-90)" />}
          <text class="id tb" y="5" text-anchor="middle" style="font-size:15px">N{n.id}</text>
          <text class="t2" y={NR + 15} text-anchor="middle">{n.alive ? ROLE[n.role] : 'واقعة'} · T{n.term}{n.role === 'candidate' && n.alive ? ` · ${n.votes.length}/${MAJ}` : ''}</text>
        </g>;
      })}
    </svg>
    <ul class="wgt-logs" aria-label="سجلات العقد">
      {st.nodes.map(n => <li key={n.id}><span class="id">N{n.id}</span>
        <span>{n.log.length === 0 ? <span class="faint">فاضي</span> : n.log.map((e, i) => <i key={i} class={'wgt-box' + (i < n.commit ? ' on' : '')} style="margin-inline-end:3px" title={'term ' + e.term} />)}</span>
        {!n.alive && <span>(واقعة)</span>}</li>)}
    </ul>
    <p class="wgt-intro" aria-hidden="true">{st.events.slice(-3).map((e, i) => <span key={i}>{EV[e.k](e)}{i < 2 ? ' · ' : ''}</span>)}</p>
    <div class="wgt-legend" aria-hidden="true"><span><i class="wgt-dot" style="background:var(--tint)" />قائد</span><span><i class="wgt-dot" style="background:var(--orange)" />مرشح</span><span><span class="wgt-box on" /> committed</span><span><span class="wgt-box" /> غير committed</span></div>
  </Widget>;
}
