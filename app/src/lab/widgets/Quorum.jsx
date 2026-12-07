import { useMemo, useState } from 'preact/hooks';
import { AR } from '../../lib/ui.jsx';
import { Widget, Slider, Btn, Meter, useTicks, pct } from './Shell.jsx';
import { simulate, fresh } from './quorum.js';

const W = 340;

export function Quorum() {
  const [p, setP] = useState({ N: 5, R: 2, W: 2, lag: 4 });
  const [repair, setRepair] = useState(false);
  const [seed, setSeed] = useState(1);
  const { N, R, W: Wq, lag } = p;
  const set = patch => setP(o => { const n = { ...o, ...patch }; n.R = Math.min(n.R, n.N); n.W = Math.min(n.W, n.N); return n; });
  const s = useMemo(() => simulate({ N, R, W: Wq, lag, readRepair: repair, seed }), [N, R, Wq, lag, repair, seed]);
  const base = useMemo(() => repair ? simulate({ N, R, W: Wq, lag, seed }) : s, [N, R, Wq, lag, repair, seed, s]);
  const ok = fresh({ N, R, W: Wq });
  const ticks = useTicks({
    a: R === 1 && Wq === 1 && lag >= 2 && s.stale > 0,
    b: ok && lag > 0 && s.stale === 0,
    c: repair && !ok && base.stale > 0 && s.stale < base.stale,
  });
  const summary = `N=${AR(N)}، R=${AR(R)}، W=${AR(Wq)} → R+W=${AR(R + Wq)} ${ok ? 'أكبر من' : 'مش أكبر من'} N. ` + (ok
    ? `أي مجموعة قراءة لازم تتقاطع مع مجموعة الكتابة، فالقراءات كلها حديثة (${AR(s.reads)} قراءة، 0% قديمة، من غير أعطال).`
    : `قراءات قديمة: ${AR(pct(s.pct))}% من ${AR(s.reads)}${repair ? ` (من غير read repair كانت ${AR(pct(base.pct))}%)` : ''}.`)
    + (s.last ? ` آخر قراءة سألت ${s.last.asked.map(i => 'R' + (i + 1)).join(' و')} وجابت v${AR(s.last.got)} بينما آخر كتابة v${AR(s.last.latest)}.` : '');
  const bw = Math.min(44, (W - (N - 1) * 6) / N), x0 = (W - (N * bw + (N - 1) * 6)) / 2;
  const L = s.last, dw = W / 60;

  return <Widget kind="quorum" title="Quorum: N / R / W وقراءات قديمة" intro="الكتابة بتوصل لـ W نسخ فورًا والباقي يلحق بعد الـ lag. القراءة بتسأل R نسخ وتاخد أعلى نسخة."
    summary={summary} ticks={ticks} challenges={[
      { id: 'a', text: 'خلّي R=1 وW=1 مع lag عالي (2 أو أكتر) وشوف قراءات قديمة.' },
      { id: 'b', text: 'خلّي R+W أكبر من N مع lag: القراءات القديمة تبقى 0%.' },
      { id: 'c', text: 'مع R+W مش أكبر من N شغّل read repair: نسبة القديم تقل.' }]}
    controls={<>
      <div class="wgt-sliders" style="width:100%">
        <Slider label="N (النسخ)" value={N} min={3} max={7} onChange={v => set({ N: v })} />
        <Slider label="R (قراءة)" value={R} min={1} max={N} onChange={v => set({ R: v })} />
        <Slider label="W (كتابة)" value={Wq} min={1} max={N} onChange={v => set({ W: v })} />
        <Slider label="Replication lag (ticks)" value={lag} min={0} max={10} onChange={v => set({ lag: v })} />
      </div>
      <Btn pressed={repair} role="switch" aria-checked={String(repair)} onClick={() => setRepair(r => !r)}>Read repair</Btn>
      <Btn onClick={() => setSeed(x => x + 1)}>جرّب عيّنة تانية</Btn>
    </>}>
    <svg class="wgt-svg" viewBox={`0 0 ${W} 150`} role="img" aria-label={`${N} نسخ بنسخ بيانات مختلفة وآخر ${s.trail.length} قراءة`} focusable="false">
      <title>حالة النسخ وآخر القراءات</title>
      {Array.from({ length: N }, (_, i) => {
        const v = s.ver[i], cls = !L ? '' : v >= L.latest ? ' fresh' : ' stale', asked = L?.asked.includes(i);
        return <g key={i}>
          <rect class={'qr-rep' + cls + (asked ? ' asked' : '')} x={x0 + i * (bw + 6)} y="14" width={bw} height="62" rx="10" />
          <text x={x0 + i * (bw + 6) + bw / 2} y="38" text-anchor="middle" class="tb num">R{i + 1}</text>
          <text x={x0 + i * (bw + 6) + bw / 2} y="58" text-anchor="middle" class="num">v{v}</text>
          {asked && <text x={x0 + i * (bw + 6) + bw / 2} y="70" text-anchor="middle" class="t2" style="font-size:9px">اتسألت</text>}
        </g>;
      })}
      <text x="2" y="10" class="t2 num">latest: v{L?.latest ?? 0}</text>
      <text x="2" y="102" class="t2">آخر {s.trail.length} قراءة (الطويل = قديمة)</text>
      {s.trail.map((st, i) => <rect key={i} class={st ? 'qr-stale' : 'qr-fresh'} x={i * dw + 1} y={st ? 110 : 118} width={dw - 2} height={st ? 30 : 22} rx="1.5" />)}
    </svg>
    <Meter label="قراءات قديمة" value={s.pct} tone={s.pct > 0 ? 'red' : 'tint'} />
  </Widget>;
}
