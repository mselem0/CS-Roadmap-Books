// Reusable system-design canvas (SVG, pan/zoom, drag, tap-to-connect, live request dots, utilization rings).
// Units: the SVG viewBox is the container's pixel size; nodes live in a world <g> with translate/scale.
// Request dots move imperatively in their own rAF loop (the parent re-renders `samples` at a few Hz), so frames stay cheap.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NODE_TYPES, createSim } from './model.js';
import { Icon } from '../../ui/icons.jsx';
import '../../ui/lab.css';

export const NW = 132, NH = 56, RING_R = 16;
const MINK = 0.15, MAXK = 2.5;
let uid = 0;

/** Simple per-type glyphs on a 24 grid (stroke style, currentColor). */
const GLYPH = {
  client: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.7-3.6 3.4-5.5 7-5.5s6.3 1.9 7 5.5" /></>,
  cdn: <><circle cx="12" cy="12" r="8.5" /><ellipse cx="12" cy="12" rx="3.6" ry="8.5" /><path d="M3.5 12h17" /></>,
  lb: <path d="M12 4v6M12 10l-6 5v5M12 10l6 5v5" />,
  app: <><rect x="4" y="4" width="16" height="6" rx="2" /><rect x="4" y="14" width="16" height="6" rx="2" /><path d="M7.5 7h.01M7.5 17h.01" /></>,
  cache: <path d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z" />,
  db: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" /></>,
  queue: <path d="M9 7h11M9 12h11M9 17h11M4.6 7h.01M4.6 12h.01M4.6 17h.01" />,
  worker: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" /></>,
  store: <path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" />,
  ratelimiter: <path d="M12 3.5l7 2.5v5.5c0 4.2-3 7.3-7 9-4-1.7-7-4.8-7-9V6z" />,
};
export const Glyph = ({ type, size = 20 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{GLYPH[type] || GLYPH.app}</svg>;

const utilClass = u => (u < 0.6 ? 'ok' : u < 0.9 ? 'warn' : 'bad');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const trunc = (s, n) => { const a = [...String(s || '')]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };

/** Edge geometry: anchors on the facing sides and a cubic bezier. */
export function edgeGeo(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) >= NW / 2 + 8) {
    const s = dx > 0 ? 1 : -1, p0 = { x: a.x + (s > 0 ? NW : 0), y: a.y + NH / 2 }, p1 = { x: b.x + (s > 0 ? 0 : NW), y: b.y + NH / 2 }, off = Math.max(28, Math.abs(p1.x - p0.x) / 2);
    return { p0, p1, c1: { x: p0.x + s * off, y: p0.y }, c2: { x: p1.x - s * off, y: p1.y } };
  }
  const s = dy >= 0 ? 1 : -1, p0 = { x: a.x + NW / 2, y: a.y + (s > 0 ? NH : 0) }, p1 = { x: b.x + NW / 2, y: b.y + (s > 0 ? 0 : NH) }, off = Math.max(24, Math.abs(p1.y - p0.y) / 2);
  return { p0, p1, c1: { x: p0.x, y: p0.y + s * off }, c2: { x: p1.x, y: p1.y - s * off } };
}
const bez = (g, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * g.p0.x + b * g.c1.x + c * g.c2.x + d * g.p1.x, a * g.p0.y + b * g.c1.y + c * g.c2.y + d * g.p1.y]; };
const pathD = g => `M${g.p0.x} ${g.p0.y}C${g.c1.x} ${g.c1.y} ${g.c2.x} ${g.c2.y} ${g.p1.x} ${g.p1.y}`;

export const TOOLS_H = 60; // bottom strip reserved for the zoom/connect buttons
export function fitView(graph, w, h, pad = 20) {
  h -= TOOLS_H - pad;
  const ns = graph?.nodes || [];
  if (!ns.length || !w || !h) return { x: 0, y: 0, k: 1 };
  const x0 = Math.min(...ns.map(n => n.x)), y0 = Math.min(...ns.map(n => n.y)), x1 = Math.max(...ns.map(n => n.x + NW)), y1 = Math.max(...ns.map(n => n.y + NH));
  const cw = x1 - x0, ch = y1 - y0, k = clamp(Math.min((w - pad * 2) / cw, (h - pad * 2) / ch), MINK, 1.25);
  return { k, x: (w - cw * k) / 2 - x0 * k, y: (h - ch * k) / 2 - y0 * k };
}

const reaches = (graph, from, to) => { const seen = new Set([from]), q = [from]; while (q.length) { const i = q.shift(); if (i === to) return true; for (const e of graph.edges) if (e.from === i && !seen.has(e.to)) { seen.add(e.to); q.push(e.to); } } return false; };

export function Canvas({ graph, onChange, readOnly = false, running = false, metrics = null, samples = [], highlights = [], selected = null, onSelect, killed = [], speed = 1, label = 'لوحة تصميم النظام', fitKey = '', connect: connectProp, onConnect }) {
  const ref = useRef(null), dotsRef = useRef(null), marker = useMemo(() => 'lb-ar-' + ++uid, []);
  const [size, setSize] = useState({ w: 0, h: 0 }), [view, setView] = useState({ x: 0, y: 0, k: 1 }), [anim, setAnim] = useState(false);
  const [drag, setDrag] = useState(null), [pending, setPending] = useState(null), [connLocal, setConnLocal] = useState(false), [tip, setTip] = useState(null);
  const connect = connectProp ?? connLocal, setConnect = v => { setPending(null); (onConnect || setConnLocal)(v); };
  const ptrs = useRef(new Map()), gest = useRef(null), touched = useRef(false), rm = useRef(reduced()), samp = useRef({ list: [], at: 0 });
  const editable = !readOnly && typeof onChange === 'function';
  const nodes = graph?.nodes || [], pos = id => (drag && drag.id === id ? drag : nodes.find(n => n.id === id));
  const hl = useMemo(() => Object.fromEntries(highlights.map(h => [h.nodeId, h])), [highlights]);
  const geos = useMemo(() => { const m = {}; for (const e of graph?.edges || []) { const a = pos(e.from), b = pos(e.to); if (a && b) m[`${e.from}>${e.to}`] = edgeGeo(a, b); } return m; }, [graph, drag]);
  const geosRef = useRef(geos); geosRef.current = geos;

  // measure the container
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => { const r = el.getBoundingClientRect(); setSize(s => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: r.width, h: r.height })); };
    measure(); const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null; ro?.observe(el);
    const mq = matchMedia?.('(prefers-reduced-motion: reduce)'); const on = () => { rm.current = reduced(); }; mq?.addEventListener?.('change', on);
    return () => { ro?.disconnect(); mq?.removeEventListener?.('change', on); };
  }, []);
  // fit: on size change until the user moves the view, and whenever fitKey changes (new ladder step, loaded design)
  useEffect(() => { if (!size.w) return; touched.current = false; setAnim(!rm.current); setView(fitView(graph, size.w, size.h)); }, [fitKey, size.w > 0]);
  useEffect(() => { if (size.w && !touched.current) setView(fitView(graph, size.w, size.h)); }, [size.w, size.h]);

  // request dots: pre-rendered circles, moved imperatively every frame
  useEffect(() => { samp.current = { list: samples || [], at: performance.now() }; }, [samples]);
  useEffect(() => {
    const g = dotsRef.current; if (!g || rm.current || !running) return;
    let raf = 0;
    const frame = now => {
      const { list, at } = samp.current, adv = ((now - at) / 1000) * 0.8 * speed, ch = g.children;
      for (let i = 0; i < ch.length; i++) {
        const s = list[ch[i].dataset.i | 0], geo = s && geosRef.current[s.edge];
        if (!geo) { ch[i].setAttribute('r', 0); continue; }
        const [x, y] = bez(geo, (s.t + adv) % 1);
        ch[i].setAttribute('cx', x.toFixed(1)); ch[i].setAttribute('cy', y.toFixed(1)); ch[i].setAttribute('r', 3.5);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, speed, size.w > 0]);

  // non-passive wheel zoom
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const wheel = e => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); };
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel);
  }, []);
  const zoomAt = (px, py, f) => { touched.current = true; setAnim(false); setView(v => { const k = clamp(v.k * f, MINK, MAXK), r = k / v.k; return { k, x: px - (px - v.x) * r, y: py - (py - v.y) * r }; }); };
  const zoomBtn = f => { setAnim(!rm.current); zoomAt(size.w / 2, size.h / 2, f); };

  const local = e => { const r = ref.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = e => {
    if (e.button > 0) return;
    ref.current.setPointerCapture?.(e.pointerId);
    const p = local(e); ptrs.current.set(e.pointerId, p);
    if (ptrs.current.size === 2) { const [a, b] = [...ptrs.current.values()]; gest.current = { mode: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: view.k, view0: view, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; setDrag(null); return; }
    const nid = e.target.closest?.('[data-nid]')?.dataset.nid;
    if (nid) { const n = nodes.find(x => x.id === nid); gest.current = { mode: 'node', id: nid, sx: p.x, sy: p.y, ox: n.x, oy: n.y, moved: false }; }
    else gest.current = { mode: 'pan', sx: p.x, sy: p.y, view0: view, moved: false };
  };
  const move = e => {
    const g = gest.current; if (!g || !ptrs.current.has(e.pointerId)) return;
    const p = local(e); ptrs.current.set(e.pointerId, p);
    if (g.mode === 'pinch') {
      const [a, b] = [...ptrs.current.values()]; if (!b) return;
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, k = clamp(g.k0 * d / g.d0, MINK, MAXK), r = k / g.view0.k, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      touched.current = true; setAnim(false); setView({ k, x: mid.x - (g.mid.x - g.view0.x) * r, y: mid.y - (g.mid.y - g.view0.y) * r }); return;
    }
    const dx = p.x - g.sx, dy = p.y - g.sy;
    if (!g.moved && Math.hypot(dx, dy) < 5) return;
    g.moved = true;
    if (g.mode === 'pan') { touched.current = true; setAnim(false); setView({ ...g.view0, x: g.view0.x + dx, y: g.view0.y + dy }); }
    else if (g.mode === 'node' && editable && !connect) setDrag({ id: g.id, x: Math.round(g.ox + dx / view.k), y: Math.round(g.oy + dy / view.k) });
  };
  const tap = nid => {
    if (!nid) { onSelect?.(null); setPending(null); setTip(null); return; }
    if (editable && connect) {
      if (!pending) setPending(nid);
      else if (pending !== nid) {
        if (!graph.edges.some(x => x.from === pending && x.to === nid) && !reaches(graph, nid, pending)) onChange({ ...graph, edges: [...graph.edges, { from: pending, to: nid }] });
        setPending(null);
      } else setPending(null);
      return;
    }
    onSelect?.(selected === nid ? null : nid); setTip(hl[nid] ? nid : null);
  };
  const up = e => {
    const g = gest.current; ptrs.current.delete(e.pointerId);
    if (!g) return;
    if (g.mode === 'pinch') { gest.current = ptrs.current.size ? { mode: 'pan', sx: 0, sy: 0, view0: view, moved: true } : null; return; }
    if (g.mode === 'node') {
      if (g.moved && drag && editable) onChange({ ...graph, nodes: nodes.map(n => (n.id === drag.id ? { ...n, x: drag.x, y: drag.y } : n)) });
      else if (!g.moved) tap(g.id);
      setDrag(null);
    } else if (!g.moved) tap(null);
    gest.current = null;
  };
  const key = (e, n) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(n.id); return; }
    const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
    if (d && editable && !connect) { e.preventDefault(); onChange({ ...graph, nodes: nodes.map(x => (x.id === n.id ? { ...x, x: x.x + d[0], y: x.y + d[1] } : x)) }); }
  };

  const m = metrics?.nodes || {}, dotCount = running && !rm.current ? Math.min(120, samples.length) : 0;
  const tipNode = tip && hl[tip] ? pos(tip) : null;
  const sr = nodes.map(n => `${n.label || NODE_TYPES[n.type]?.ar} (${NODE_TYPES[n.type]?.ar}${m[n.id] ? ` — استخدام ${Math.round(m[n.id].util * 100)}%` : ''}${killed.includes(n.id) ? ' — واقع' : ''})`);
  return <div class={'lb-canvas' + (editable ? ' editable' : '') + (connect ? ' connecting' : '')} ref={ref} role="application" aria-label={label} aria-roledescription="لوحة تصميم تفاعلية" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <svg class="lb-svg" width={size.w || 10} height={size.h || 10} viewBox={`0 0 ${size.w || 10} ${size.h || 10}`} focusable="false" aria-hidden="true">
      <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M1 1.5 9 5 1 8.5z" class="lb-arrow" /></marker></defs>
      <g class={'lb-world' + (anim ? ' anim' : '')} style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.k})` }}>
        {(graph?.edges || []).map(e => { const g = geos[`${e.from}>${e.to}`]; return g ? <path key={e.from + '>' + e.to} class="lb-edge" d={pathD(g)} marker-end={`url(#${marker})`} /> : null; })}
        <g ref={dotsRef} class="lb-dots">{Array.from({ length: dotCount }, (_, i) => <circle key={i} data-i={i} r="0" class={'lb-dot' + (samples[i]?.ok === false ? ' bad' : '')} />)}</g>
        {nodes.map(n => {
          const p = pos(n.id), u = m[n.id]?.util ?? 0, dead = killed.includes(n.id), h = hl[n.id], C = 2 * Math.PI * RING_R, T = NODE_TYPES[n.type];
          const cls = 'lb-node' + (selected === n.id ? ' sel' : '') + (pending === n.id ? ' pend' : '') + (dead ? ' dead' : '');
          return <g key={n.id} class={cls} data-nid={n.id} transform={`translate(${p.x} ${p.y})`} role="button" tabindex="0" aria-label={`${n.label || T?.ar}${selected === n.id ? ' (مختار)' : ''}`} onKeyDown={e => key(e, n)}>
            <rect class="lb-card" width={NW} height={NH} rx="14" />
            {h && <rect class={'lb-hl ' + h.kind} x="-4" y="-4" width={NW + 8} height={NH + 8} rx="18" />}
            <circle class="lb-track" cx="28" cy={NH / 2} r={RING_R} />
            {n.type !== 'client' && metrics && !dead && <circle class={'lb-ring ' + utilClass(u)} cx="28" cy={NH / 2} r={RING_R} stroke-dasharray={`${(C * clamp(u, 0.02, 1)).toFixed(1)} ${C.toFixed(1)}`} transform={`rotate(-90 28 ${NH / 2})`} />}
            <g class="lb-glyph" transform={`translate(${28 - 10} ${NH / 2 - 10})`}><Glyph type={n.type} /></g>
            <text class="lb-label" x="52" y="24">{trunc(n.label || T?.ar, 11)}</text>
            <text class="lb-sub" x="52" y="41">{dead ? '✕ واقع' : metrics && n.type !== 'client' ? `${Math.round(u * 100)}% · ${Math.round(m[n.id]?.rps || 0)}/s` : T?.en}</text>
          </g>;
        })}
      </g>
    </svg>
    <div class="lb-tools" onPointerDown={e => e.stopPropagation()}>
      <button type="button" class="lb-tool" aria-label="تكبير" onClick={() => zoomBtn(1.25)}><span aria-hidden="true">+</span></button>
      <button type="button" class="lb-tool" aria-label="تصغير" onClick={() => zoomBtn(0.8)}><span aria-hidden="true">−</span></button>
      <button type="button" class="lb-tool" aria-label="ملاءمة الشاشة" onClick={() => { touched.current = false; setAnim(!rm.current); setView(fitView(graph, size.w, size.h)); }}><Icon name="crop" size={18} /></button>
      {editable && <button type="button" class={'lb-tool wide' + (connect ? ' on' : '')} aria-pressed={connect} onClick={() => setConnect(!connect)}>وصّل</button>}
    </div>
    {editable && connect && <p class="lb-hint" role="status">{pending ? 'دوس على العقدة التانية' : 'دوس على العقدة المصدر'}</p>}
    {tipNode && <div class="lb-tip" role="status" style={{ left: clamp(tipNode.x * view.k + view.x + (NW * view.k) / 2, 90, Math.max(90, size.w - 90)) + 'px', top: Math.max(4, tipNode.y * view.k + view.y - 8) + 'px' }}>{hl[tip].ar}</div>}
    <div class="lb-vh">
      <p>{`${label}: ${nodes.length} عقدة و ${graph?.edges?.length || 0} وصلة`}</p>
      <ul>{sr.map((t, i) => <li key={i}>{t}</li>)}</ul>
      {metrics && <p>{`p50 ${metrics.p50} ms، p99 ${metrics.p99} ms، أخطاء ${Math.round(metrics.errorRate * 100)}%`}</p>}
    </div>
  </div>;
}

/** Runs a sim for `graph` in a rAF loop (fixed 16 ms ticks x speed). The UI snapshot (metrics + request samples) is published at 4 Hz.
    The sim restarts only when the topology or params change (not when nodes merely move), warmed up so rings are meaningful at once. */
export function useSimLoop(graph, { chaos = {}, running = true, speed = 1, seed = 1 } = {}) {
  const simRef = useRef(null), chaosRef = useRef(chaos), [out, setOut] = useState({ metrics: null, samples: [] });
  chaosRef.current = chaos;
  const sig = useMemo(() => JSON.stringify([graph.nodes.map(n => [n.id, n.type, n.params]), graph.edges]), [graph]);
  const publish = () => { const s = simRef.current; if (s) setOut({ metrics: s.metrics(), samples: s.sampleRequests() }); };
  useEffect(() => { const s = createSim(graph, { seed, chaos: chaosRef.current }); for (let i = 0; i < 40; i++) s.step(100); simRef.current = s; publish(); }, [sig]);
  const csig = JSON.stringify(chaos);
  useEffect(() => { simRef.current?.setChaos(chaos); if (!running) publish(); }, [csig]);
  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now(), acc = 0, pub = last;
    const frame = now => {
      acc += Math.min(100, now - last); last = now;
      let n = 0; while (acc >= 16 && n < 4) { simRef.current?.step(16 * speed); acc -= 16; n++; }
      if (n === 4) acc = 0;
      if (now - pub >= 250) { pub = now; publish(); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, speed]);
  return { ...out, step: () => { for (let i = 0; i < 10; i++) simRef.current?.step(100); publish(); } };
}
