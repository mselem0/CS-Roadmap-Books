// Study heatmap as an SVG: 7 rows (Sun..Sat) x N week columns, newest week on the left (RTL time flows right to left).
import { heatmap, cellLabel } from '../game/heatmap.js';
import { AR } from '../lib/ui.jsx';
import './heatmap.css';

const CELL = 10, GAP = 3, TOP = 16;

export function Heatmap({ state, now, weeks = 53, compact = false, label = 'خريطة المذاكرة' }) {
  const h = heatmap(state, now, weeks);
  const cell = compact ? 14 : CELL, gap = compact ? 4 : GAP, step = cell + gap;
  const width = weeks * step - gap, height = TOP + 7 * step - gap;
  const x = col => (weeks - 1 - col) * step;
  return <figure class={'hm' + (compact ? ' compact' : '')}>
    <svg class="hm-svg" viewBox={`0 0 ${width} ${height}`} style={{ width: width + 'px' }} role="group" aria-label={label} focusable="false">
      {h.months.map(m => <text key={m.month} class={'hm-month' + (m.month === h.current.month ? ' now' : '')} x={Math.min(width - 14, Math.max(14, x(m.col) + cell / 2))} y={10} text-anchor="middle">{m.name}</text>)}
      {h.weeks.flat().filter(c => !c.future).map(c => <rect key={c.date} role="img" aria-label={cellLabel(c)} class={`hm-c hm-${c.frozen && !c.active ? 'ice' : c.level}${c.today ? ' today' : ''}${c.rest ? ' rest' : ''}`} x={x(c.col)} y={TOP + c.row * step} width={cell} height={cell} rx={compact ? 4 : 2.5}><title>{cellLabel(c)}</title></rect>)}
    </svg>
    <figcaption class="hm-legend">
      <span class="hm-sum"><b class="num">{AR(h.activeDays)}</b> يوم نشاط · <b class="num">{AR(Math.round(h.totalMinutes / 60))}</b> ساعة</span>
      <span class="hm-scale" aria-hidden="true"><i class="hm-sw hm-0" /><i class="hm-sw hm-1" /><i class="hm-sw hm-2" /><i class="hm-sw hm-3" /><i class="hm-sw hm-4" /></span>
      <span class="hm-ice-key"><i class="hm-sw hm-ice" aria-hidden="true" /> ❄️ حماية</span>
    </figcaption>
  </figure>;
}
