// Heap views for the Code Studio visualizer. All SVG/HTML here is LTR (the parent sets dir="ltr").
import { deref, isRef } from '../trace.js';
import {
  pointerArrows, gridCells, linkedChains, treeLayout, graphLayout, diffItems, nodeLabel, TREE,
} from './layout.js';

/** Scalar text for a ValueRef (heap refs shown as an arrow to the short type). */
export function fmt(v, step) {
  if (!v) return '';
  if (v.t === 'null') return '∅';
  if (v.t === 'ref') { const o = deref(step, v.id); return '→' + (o ? (o.cls || o.type || o.kind) : v.id); }
  if (v.type === 'char') return "'" + v.v + "'";
  if (v.type === 'bool') return v.v ? 'true' : 'false';
  return typeof v.v === 'string' ? JSON.stringify(v.v) : String(v.v);
}

/** One-line preview of a value, expanding small sequences. */
export function preview(v, step, max = 8) {
  if (isRef(v)) {
    const o = deref(step, v.id);
    if (o && o.items && o.kind !== 'struct') {
      const parts = o.items.slice(0, max).map(x => (isRef(x) ? fmt(x, step) : fmt(x, step)));
      return '[' + parts.join(', ') + (o.items.length > max || o.more ? ', …' : '') + ']';
    }
    if (o && o.entries) return '{' + o.entries.slice(0, 4).map(([k, x]) => fmt(k, step) + (x ? ':' + fmt(x, step) : '')).join(', ') + (o.entries.length > 4 || o.more ? ', …' : '') + '}';
  }
  return fmt(v, step);
}

const More = ({ n }) => (n ? <span class="cv-more">+{n}</span> : null);

export function ArrayView({ step, prev, id, obj, top = false, label }) {
  const items = obj.items || [];
  const arrows = pointerArrows(step, id);
  const changed = diffItems(prev, step, id);
  return <div class="cv-arr" role="group" aria-label={label}>
    <div class="cv-arr-scroll">
      <div class="cv-arr-row" style={{ width: items.length * 48 }}>
        {items.map((v, i) => <div key={i + ':' + (changed.has(i) ? step.__tick : '')} class={'cv-cell' + (changed.has(i) ? ' flash' : '') + (top && i === 0 ? ' top' : '')}>{fmt(v, step)}</div>)}
      </div>
      <div class="cv-arr-idx" style={{ width: items.length * 48 }}>{items.map((_, i) => <span key={i}>{i}</span>)}</div>
      {arrows.length > 0 && <div class="cv-arr-ptrs" style={{ width: items.length * 48 }}>
        {arrows.map(a => <span key={a.index} class="cv-ptr" style={{ left: a.index * 48 }}><i aria-hidden="true">▲</i><b>{a.name}</b></span>)}
      </div>}
    </div>
    <More n={obj.more} />
  </div>;
}

export function GridView({ step, obj }) {
  const g = gridCells(obj, step);
  const isMark = (r, c) => g.marks.some(m => m.r === r && m.c === c);
  const isRow = r => g.rowMarks.some(m => m.r === r);
  return <div class="cv-grid-wrap"><table class="cv-grid">
    <thead><tr><th />{Array.from({ length: g.colCount }, (_, c) => <th key={c}>{c}</th>)}</tr></thead>
    <tbody>{g.rows.map((row, r) => <tr key={r} class={isRow(r) ? 'row-on' : ''}>
      <th>{r}</th>
      {Array.from({ length: g.colCount }, (_, c) => <td key={c} class={isMark(r, c) ? 'on' : ''}>{row[c] ? fmt(row[c], step) : ''}</td>)}
    </tr>)}</tbody>
  </table>
  {g.marks.map(m => <div key={m.r + ',' + m.c} class="cv-hint">[{m.r}][{m.c}] ← {m.names.join(' ')}</div>)}</div>;
}

const BW = 52, BH = 34, GAP = 34;
export function ListView({ step }) {
  const { chains, pointers } = linkedChains(step);
  const heap = step.heap;
  if (!chains.length) return null;
  return <div class="cv-svg-scroll">{chains.map((c, ci) => {
    const w = c.ids.length * (BW + GAP) + 40, h = 112;
    const x = i => 12 + i * (BW + GAP), y = 46;
    return <svg key={ci} class="cv-svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="linked list">
      <defs><marker id={`cvah${ci}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" class="cv-arrowhead" /></marker></defs>
      {c.ids.map((id, i) => <g key={id}>
        <rect class={'cv-node' + (pointers[id].length ? ' on' : '')} x={x(i)} y={y} width={BW} height={BH} rx="9" />
        <text class="cv-node-t" x={x(i) + BW / 2} y={y + BH / 2 + 5} text-anchor="middle">{nodeLabel(heap[id])}</text>
        {pointers[id].length > 0 && <text class="cv-ptr-t" x={x(i) + BW / 2} y={y - 18} text-anchor="middle">{pointers[id].join(', ')}</text>}
        {pointers[id].length > 0 && <path class="cv-ptr-l" d={`M${x(i) + BW / 2} ${y - 14}V${y - 2}`} marker-end={`url(#cvah${ci})`} />}
        {i < c.ids.length - 1 && <path class="cv-edge" d={`M${x(i) + BW} ${y + BH / 2}H${x(i + 1) - 2}`} marker-end={`url(#cvah${ci})`} />}
      </g>)}
      {c.cycleTo == null
        ? <text class="cv-null" x={x(c.ids.length - 1) + BW + 8} y={y + BH / 2 + 5}>∅</text>
        : <path class="cv-edge cycle" d={`M${x(c.ids.length - 1) + BW / 2} ${y + BH}V${y + BH + 26}H${x(c.cycleTo) + BW / 2}V${y + BH + 2}`} marker-end={`url(#cvah${ci})`} />}
      {c.cycleTo != null && <text class="cv-ptr-t" x={x(c.cycleTo) + BW / 2 + 6} y={y + BH + 40}>cycle</text>}
    </svg>;
  })}</div>;
}

export function TreeView({ step, rootId }) {
  const L = treeLayout(step, rootId);
  if (!L.nodes.length) return null;
  const at = Object.fromEntries(L.nodes.map(n => [n.id, n]));
  const top = 22;
  return <div class="cv-svg-scroll"><svg class="cv-svg" width={L.width + 20} height={L.height + top} viewBox={`-10 ${-top} ${L.width + 20} ${L.height + top}`} role="img" aria-label="tree">
    {L.edges.map(e => <line key={e.from + e.to} class="cv-edge" x1={at[e.from].x} y1={at[e.from].y} x2={at[e.to].x} y2={at[e.to].y} />)}
    {L.nodes.map(n => <g key={n.id}>
      <circle class={'cv-node' + (n.pointers.length ? ' on' : '')} cx={n.x} cy={n.y} r={TREE.r} />
      <text class="cv-node-t" x={n.x} y={n.y + 5} text-anchor="middle">{n.label}</text>
      {n.pointers.length > 0 && <text class="cv-ptr-t" x={n.x} y={n.y - TREE.r - 5} text-anchor="middle">{n.pointers.join(', ')}</text>}
    </g>)}
  </svg></div>;
}

export function TableView({ step, obj }) {
  const ents = obj.entries || [];
  const isSet = obj.kind === 'set';
  return <div class="cv-table-wrap"><table class="cv-table">
    <thead><tr><th>{isSet ? 'value' : 'key'}</th>{!isSet && <th>value</th>}</tr></thead>
    <tbody>{ents.map(([k, v], i) => <tr key={i}><td>{fmt(k, step)}</td>{!isSet && <td>{preview(v, step)}</td>}</tr>)}</tbody>
  </table><More n={obj.more} /></div>;
}

export function StackView({ step, obj }) {
  const items = obj.items || [];
  return <div class="cv-stack">
    <span class="cv-tag">top</span>
    {items.slice().reverse().map((v, i) => <div key={items.length - i} class={'cv-cell wide' + (i === 0 ? ' top' : '')}>{fmt(v, step)}</div>)}
    {!items.length && <div class="cv-empty">∅</div>}
    <More n={obj.more} />
  </div>;
}

export function QueueView({ step, obj }) {
  const items = obj.items || [];
  return <div class="cv-queue">
    <span class="cv-tag">front</span>
    {items.map((v, i) => <div key={i} class={'cv-cell' + (i === 0 ? ' top' : '')}>{fmt(v, step)}</div>)}
    {!items.length && <div class="cv-empty">∅</div>}
    <span class="cv-tag">back</span><More n={obj.more} />
  </div>;
}

export function ObjectView({ step, obj }) {
  if (obj.kind === 'string') return <code class="cv-str">{(obj.items || []).map(v => v.v).join('') || String(obj.value ?? '')}</code>;
  const f = obj.fields || {};
  return <table class="cv-table"><tbody>{Object.entries(f).map(([k, v]) => <tr key={k}><th>{k}</th><td>{preview(v, step)}</td></tr>)}</tbody></table>;
}

export function GraphView({ step, obj }) {
  const g = graphLayout(obj, step);
  return <div class="cv-svg-scroll"><svg class="cv-svg" width={g.size} height={g.size} viewBox={`0 0 ${g.size} ${g.size}`} role="img" aria-label="graph">
    <defs><marker id="cvgh" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" class="cv-arrowhead" /></marker></defs>
    {g.edges.map(([a, b], i) => {
      const A = g.pos[a], B = g.pos[b];
      if (a === b) return <circle key={i} class="cv-edge" cx={A.x} cy={A.y - 22} r="8" fill="none" />;
      const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1;
      return <line key={i} class="cv-edge" x1={A.x + dx / d * 16} y1={A.y + dy / d * 16} x2={B.x - dx / d * 19} y2={B.y - dy / d * 19} marker-end="url(#cvgh)" />;
    })}
    {g.pos.map((p, i) => <g key={i}>
      <circle class={'cv-node' + (g.marks[i] ? ' on' : '')} cx={p.x} cy={p.y} r="16" />
      <text class="cv-node-t" x={p.x} y={p.y + 5} text-anchor="middle">{i}</text>
      {g.marks[i] && <text class="cv-ptr-t" x={p.x} y={p.y - 21} text-anchor="middle">{g.marks[i].join(', ')}</text>}
    </g>)}
  </svg></div>;
}
