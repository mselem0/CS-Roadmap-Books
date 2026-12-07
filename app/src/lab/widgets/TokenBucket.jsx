import { useMemo, useState } from 'preact/hooks';
import { AR } from '../../lib/ui.jsx';
import { Widget, Slider, Btn, Meter, useTicks } from './Shell.jsx';
import { simulate } from './bucket.js';

const W = 340, ROW = 96, PAD = 12, TOP = 18;

function Row({ y, title, rows, max, cols }) {
  const bw = W / cols;
  return <g transform={`translate(0 ${y})`}>
    <text x="2" y="10" class="tb">{title}</text>
    {rows.map((r, t) => {
      const ha = r.allowed / max * (ROW - TOP - PAD), hb = r.blocked / max * (ROW - TOP - PAD), base = ROW - PAD;
      return <g key={t}>
        {r.allowed > 0 && <rect class="bk-ok" x={t * bw + 1} y={base - ha} width={bw - 2} height={ha} rx="1.5" />}
        {r.blocked > 0 && <rect class="bk-no" x={t * bw + 1} y={base - ha - hb} width={bw - 2} height={hb} rx="1.5" />}
      </g>;
    })}
    <line class="bk-axis" x1="0" x2={W} y1={ROW - PAD + .5} y2={ROW - PAD + .5} />
  </g>;
}

export function TokenBucket() {
  const [capacity, setCapacity] = useState(10);
  const [rate, setRate] = useState(2);
  const [pattern, setPattern] = useState('steady');
  const [load, setLoad] = useState(2);
  const s = useMemo(() => simulate({ capacity, rate, pattern, load }), [capacity, rate, pattern, load]);
  const max = Math.max(1, ...s.arrivals);
  const tail = s.tb.slice(15).reduce((a, r) => a + r.allowed, 0) / 15;
  const burst = pattern === 'burst';
  const ticks = useTicks({
    a: burst && load > capacity && s.tbFirst === capacity,
    b: !burst && load > rate && tail === rate,
    c: burst && load > s.tbFirst && s.swFirst > s.tbFirst,
  });
  const summary = burst
    ? `burst من ${AR(load)} طلب في ثانية واحدة: token bucket سمح بـ ${AR(s.tbFirst)} (الـ capacity = ${AR(capacity)})، وsliding window سمح بـ ${AR(s.swFirst)} (حد ${AR(s.limit)} طلب لكل ${AR(s.window)} ث). الإجمالي المسموح خلال 30 ث: ${AR(s.tbAllowed)} مقابل ${AR(s.swAllowed)}.`
    : `حمل ثابت ${AR(load)} طلب/ث: token bucket بعد ما يفضى بيسمح بمتوسط ${AR(+tail.toFixed(1))} طلب/ث${load > rate ? ' (= rate)' : ' (الكل بيعدّي)'}. الإجمالي المسموح خلال 30 ث: ${AR(s.tbAllowed)} من ${AR(s.total)} مقابل ${AR(s.swAllowed)} للـ sliding window.`;
  return <Widget kind="bucket" title="Token bucket مقابل Sliding window log" intro="الأخضر مسموح والأحمر مرفوض، كل عمود ثانية. الـ sliding window ليه حد = rate × 10 ثواني."
    summary={summary} ticks={ticks} challenges={[
      { id: 'a', text: 'اختار burst بحجم أكبر من الـ capacity: المسموح في أول ثانية = الـ capacity بالظبط.' },
      { id: 'b', text: 'اختار steady بحمل أكبر من الـ rate: بعد ما الـ bucket يفضى المسموح بيثبت على الـ rate.' },
      { id: 'c', text: 'في burst كبير قارن الاتنين: الـ sliding window بيسمح بـ burst أكبر من token bucket.' }]}
    controls={<>
      <div class="wgt-sliders" style="width:100%">
        <Slider label="Capacity" value={capacity} min={1} max={20} onChange={setCapacity} />
        <Slider label="Refill rate (طلب/ث)" value={rate} min={1} max={10} onChange={setRate} />
        <Slider label={burst ? 'حجم الـ burst' : 'الطلبات كل ثانية'} value={load} min={1} max={burst ? 60 : 20} onChange={setLoad} />
      </div>
      <Btn pressed={burst} onClick={() => { setPattern('burst'); setLoad(25); }}>Burst</Btn>
      <Btn pressed={!burst} onClick={() => { setPattern('steady'); setLoad(Math.min(load, 6)); }}>Steady</Btn>
    </>}>
    <svg class="wgt-svg" viewBox={`0 0 ${W} ${ROW * 2 + 14}`} role="img" aria-label="خط زمني للطلبات المسموحة والمرفوضة في الـ token bucket والـ sliding window" focusable="false">
      <title>خط زمني للطلبات المسموحة والمرفوضة</title>
      <Row y={0} title="Token bucket" rows={s.tb} max={max} cols={30} />
      <Row y={ROW + 6} title="Sliding window" rows={s.sw} max={max} cols={30} />
      <text x="2" y={ROW * 2 + 12} class="t2">0s</text><text x={W - 2} y={ROW * 2 + 12} text-anchor="end" class="t2">30s</text>
    </svg>
    <div class="wgt-legend"><span><i class="wgt-dot" style="background:var(--green)" />مسموح</span><span><i class="wgt-dot" style="background:var(--red)" />مرفوض</span></div>
    <Meter label="Token bucket" value={s.tbAllowed} max={s.total} text={`${s.tbAllowed}/${s.total}`} tone="tint" />
    <Meter label="Sliding window" value={s.swAllowed} max={s.total} text={`${s.swAllowed}/${s.total}`} tone="blue" />
  </Widget>;
}
