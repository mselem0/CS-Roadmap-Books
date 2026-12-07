import { useMemo, useState } from 'preact/hooks';
import { AR } from '../../lib/ui.jsx';
import { Widget, Slider, Btn, useTicks, pct } from './Shell.jsx';
import { compare, simulate, STRATEGIES } from './cache.js';

const NAMES = { aside: 'Cache-aside', through: 'Write-through', back: 'Write-back' };
const W = 340, BX = 78, BW = 200;

export function CachePatterns() {
  const [strategy, setStrategy] = useState('aside');
  const [writePct, setWritePct] = useState(30);
  const [ttl, setTtl] = useState(30);
  const [invalidate, setInvalidate] = useState(false);
  const [crash, setCrash] = useState(null);
  const p = { writePct, ttl, invalidate };
  const c = useMemo(() => compare(p), [writePct, ttl, invalidate]);
  const cur = c[strategy];
  const longTtl = useMemo(() => simulate({ ...p, strategy: 'aside', ttl: 60 }), [writePct, invalidate]);
  const change = fn => v => { fn(v); setCrash(null); };
  const ticks = useTicks({
    a: strategy === 'back' && writePct >= 20 && c.back.dbWrites < c.through.dbWrites,
    b: !!crash && crash.strategy === 'back' && crash.lost > 0,
    c: strategy === 'aside' && !invalidate && ttl <= 10 && longTtl.staleReads > 0 && c.aside.staleReads < longTtl.staleReads,
  });
  const summary = `${NAMES[strategy]}: hit ratio ${AR(pct(cur.hitRatio))}%، ${AR(cur.dbWrites)} كتابة على الـ DB من ${AR(cur.writes)} كتابة، وقراءات قديمة ${AR(pct(cur.staleRate))}%.`
    + (strategy === 'aside' && cur.staleReads > 0 ? ' الكتابة بتحدّث الـ DB بس، فالـ cache بيفضل يرجّع القديم لحد ما الـ TTL ينتهي.' : '')
    + (strategy === 'back' ? ` الكتابات متأجلة: ${AR(cur.lostWrites)} كتابة لسه في الـ cache بس.` : '')
    + (crash ? ` لو الـ cache وقع الآن: ${crash.lost > 0 ? `هتضيع ${AR(crash.lost)} كتابة اتأكدت للمستخدم` : 'مفيش بيانات بتضيع'}.` : '');
  const rows = [
    { k: 'hitRatio', label: 'Hit ratio %', max: 1, fmt: v => pct(v) + '%' },
    { k: 'dbWrites', label: 'كتابات الـ DB', max: Math.max(1, ...STRATEGIES.map(s => c[s].dbWrites)), fmt: v => v },
    { k: 'staleRate', label: 'قراءات قديمة %', max: Math.max(.05, ...STRATEGIES.map(s => c[s].staleRate)), fmt: v => pct(v) + '%' },
    { k: 'lostWrites', label: 'كتابات ضايعة عند crash', max: Math.max(1, ...STRATEGIES.map(s => c[s].lostWrites)), fmt: v => v },
  ];
  const GH = 72;

  return <Widget kind="cache" title="Cache patterns: aside وwrite-through وwrite-back" intro="نفس الطلبات بالظبط على الأنماط التلاتة (300 عملية بقراءات على مفاتيح شائعة). النمط المختار بلون كامل."
    summary={summary} ticks={ticks} challenges={[
      { id: 'a', text: 'اختار write-back بنسبة كتابة 20% أو أكتر وقارن كتابات الـ DB بـ write-through: أقل بسبب تجميع الكتابات.' },
      { id: 'b', text: 'على write-back اضغط "وقّع الـ cache" وشوف الكتابات اللي ضاعت.' },
      { id: 'c', text: 'على cache-aside قلّل الـ TTL إلى 10 أو أقل: القراءات القديمة تقل.' }]}
    controls={<>
      <div class="wgt-sliders" style="width:100%">
        <Slider label="نسبة الكتابة" value={writePct} min={0} max={100} suffix="%" onChange={change(setWritePct)} />
        <Slider label="TTL (عمليات)" value={ttl} min={2} max={100} onChange={change(setTtl)} />
      </div>
      {STRATEGIES.map(s => <Btn key={s} pressed={strategy === s} onClick={() => { setStrategy(s); setCrash(null); }}>{NAMES[s]}</Btn>)}
      {strategy === 'aside' && <Btn pressed={invalidate} role="switch" aria-checked={String(invalidate)} onClick={() => { setInvalidate(v => !v); setCrash(null); }}>امسح عند الكتابة</Btn>}
      <Btn class="danger" onClick={() => setCrash({ strategy, lost: cur.lostWrites })}>وقّع الـ cache</Btn>
    </>}>
    <svg class="wgt-svg" viewBox={`0 0 ${W} ${rows.length * GH + 4}`} role="img" aria-label="مقارنة الأنماط التلاتة: hit ratio وكتابات DB وقراءات قديمة وكتابات ضايعة" focusable="false">
      <title>مقارنة أنماط الـ cache</title>
      {rows.map((r, ri) => <g key={r.k} transform={`translate(0 ${ri * GH})`}>
        <text x={W - 2} y="12" text-anchor="end" class="tb">{r.label}</text>
        {STRATEGIES.map((s, i) => {
          const v = c[s][r.k], w = Math.max(v ? 3 : 0, v / r.max * BW);
          return <g key={s}>
            <text x="2" y={32 + i * 19} class="t2" style="font-size:10px">{NAMES[s]}</text>
            <rect class={'ch-bar c-' + s + (s === strategy ? ' sel' : '')} x={BX} y={22 + i * 19} width={w} height="13" rx="3" />
            <text x={BX + w + 5} y={32 + i * 19} class="num" style="font-size:10px">{r.fmt(v)}</text>
          </g>;
        })}
      </g>)}
    </svg>
  </Widget>;
}
