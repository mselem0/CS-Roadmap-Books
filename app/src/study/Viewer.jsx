// Study PDF viewer: single, continuous vertical scroll, and 2-page spread modes (persisted),
// with selectable PDF TextLayer (copy/select), conflict-free instant translation (free API +
// tap-word/selection lookup + pronunciation + save-to-notes), movable text boxes, Apple Pencil
// support (pressure, finger-scroll + pencil-draw, palm rejection, hold-to-snap), highlighter,
// pen, underline, shapes, study stamps, sticky notes, laser pointer, eraser, reading guide,
// bookmarks, eye filters, fullscreen zen, and annotated crop-to-notes.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AR, Icon, toast } from '../lib/ui.jsx';
import { ui, setUi, useStore, touch, update } from '../sync/store.js';
import {
  COLORS, SIZES, STAMPS, pageKey, roundPt, simplifyPoints,
  snapLine, detectHoldShape, hitStroke, drawAllStrokes, extractWordAt,
} from './annotations.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const docCache = new Map();
const getDoc = url => {
  if (!docCache.has(url)) {
    docCache.set(
      url,
      pdfjs.getDocument({ url, disableRange: true, disableStream: true }).promise.catch(e => {
        docCache.delete(url);
        throw e;
      })
    );
  }
  return docCache.get(url);
};
const fileUrl = path => '/' + path.split('/').map(encodeURIComponent).join('/');

const MODES = [
  ['single', 'صفحة', 'singlePage'],
  ['scroll', 'تحت بعض', 'scrollPages'],
  ['spread', 'صفحتين', 'spreadPages'],
];

const TOOLS = [
  ['pan', 'تصفح', 'hand', '1'],
  ['highlight', 'هايلايت', 'highlight', '2'],
  ['pen', 'قلم', 'pen', '3'],
  ['underline', 'تسطير', 'underline', '4'],
  ['rect', 'مستطيل', 'rect', '5'],
  ['arrow', 'سهم', 'arrow', '6'],
  ['textbox', 'نص', 'text', 'T'],
  ['stamp', 'ختم', 'stamp', '7'],
  ['note', 'ملصق', 'pin', '8'],
  ['laser', 'ليزر', 'laser', '9'],
  ['eraser', 'ممحاة', 'eraser', '0'],
];

const CORE_TOOLS = new Set(['pan', 'highlight', 'note']);
const INK_TOOLS = new Set(['highlight', 'pen', 'underline', 'rect', 'arrow']);

const FILTERS = {
  none: { label: 'عادي', title: 'إضاءة الصفحة العادية' },
  warm: { label: 'دافي', title: 'ورق دافي لراحة العين' },
  night: { label: 'ليلي', title: 'عكس هادي للمذاكرة بالليل' },
};


// «⋯ عرض»: view-mode, filter, ruler, stylus, crop and fullscreen live here (same handlers as before).
function ViewMenu({ children, label = 'عرض', title = 'خيارات العرض' }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 8 });
  const btn = useRef(null), box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    const onDown = e => { if (!box.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => { window.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true); };
  }, [open]);
  const toggle = () => {
    if (!open && btn.current) {
      const r = btn.current.getBoundingClientRect();
      const up = r.top > window.innerHeight / 2; // bottom toolbars open upwards
      setPos({ ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), left: Math.max(8, Math.min(r.left, window.innerWidth - 268)) });
    }
    setOpen(o => !o);
  };
  return (
    <span class="vm-wrap">
      <button ref={btn} class={'btn sm ghost' + (open ? ' on' : '')} onClick={toggle} aria-haspopup="true" aria-expanded={open} title={title}>
        <Icon name="more" size={16} /><span class="v-lbl">{label}</span>
      </button>
      {open && <div ref={box} class="vm-menu card" role="group" aria-label={title} style={{ top: pos.top != null ? pos.top + 'px' : 'auto', bottom: pos.bottom != null ? pos.bottom + 'px' : 'auto', left: pos.left + 'px' }}>{children}</div>}
    </span>
  );
}

function AdvancedToolsMenu({ tool, onSelect }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 8 });
  const btn = useRef(null), box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    const onDown = e => { if (!box.current?.contains(e.target) && !btn.current?.contains(e.target)) setOpen(false); };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => { window.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true); };
  }, [open]);
  const toggle = () => {
    if (!open && btn.current) {
      const r = btn.current.getBoundingClientRect();
      const up = r.top > window.innerHeight / 2; // bottom toolbars open upwards
      setPos({ ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), left: Math.max(8, Math.min(r.left, window.innerWidth - 268)) });
    }
    setOpen(o => !o);
  };
  return (
    <span class="vm-wrap v-tools-overflow">
      <button ref={btn} type="button" class={'btn sm ghost' + (open ? ' on' : '')} onClick={toggle} aria-haspopup="true" aria-expanded={open} title="أدوات الرسم والإضافة">
        <Icon name="more" size={16} /><span>المزيد</span>
      </button>
      {open && <div ref={box} class="vm-menu card v-advanced-menu" role="group" aria-label="أدوات الرسم والإضافة" style={{ top: pos.top != null ? pos.top + 'px' : 'auto', bottom: pos.bottom != null ? pos.bottom + 'px' : 'auto', left: pos.left + 'px' }}>
        <div class="vm-label">أدوات الرسم والإضافة</div>
        {TOOLS.filter(([id]) => !CORE_TOOLS.has(id)).map(([id, label, icon, keyHint]) => (
          <button key={id} type="button" class={'btn sm vm-item ' + (tool === id ? 'filter-on' : 'ghost')} onClick={() => { onSelect(id); setOpen(false); btn.current?.focus(); }} aria-pressed={tool === id} title={`${label} (${keyHint})`}>
            <Icon name={icon} size={15} /><span class="vm-t">{label}</span><span class="spacer" /><kbd>{keyHint}</kbd>
          </button>
        ))}
      </div>}
    </span>
  );
}

const EMPTY_ANN = { strokes: [], notes: [], stamps: [], texts: [], bookmarked: false };

function findWordAtPoint(textLayerEl, clientX, clientY) {
  if (!textLayerEl) return null;
  for (const sp of textLayerEl.querySelectorAll('span')) {
    const str = sp.textContent;
    if (!str || !/[A-Za-z]/.test(str)) continue;
    const rect = sp.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (clientX < rect.left - 4 || clientX > rect.right + 4 || clientY < rect.top - 4 || clientY > rect.bottom + 4) continue;
    const tn = sp.firstChild;
    if (!tn || tn.nodeType !== 3) continue;
    const r = document.createRange();
    let lo = 0, hi = str.length - 1, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      r.setStart(tn, mid);
      r.setEnd(tn, mid + 1);
      const cr = r.getBoundingClientRect();
      if (cr.width === 0 && cr.height === 0) {
        if (mid < str.length - 1) lo = mid + 1;
        else break;
        continue;
      }
      if (clientX < cr.left) hi = mid - 1;
      else if (clientX > cr.right) lo = mid + 1;
      else { best = mid; break; }
      best = mid;
    }
    const res = extractWordAt(str, best);
    if (!res) continue;
    r.setStart(tn, res.start);
    r.setEnd(tn, res.end);
    const wr = r.getBoundingClientRect();
    if (wr.width > 0 && clientX >= wr.left - 8 && clientX <= wr.right + 8) {
      return {
        word: res.word,
        anchor: { x: wr.left + wr.width / 2, y: wr.top, bottom: wr.bottom, right: wr.right },
      };
    }
  }
  return null;
}

function findCaretAtPoint(textLayerEl, clientX, clientY, padX = 24, padY = 12) {
  if (!textLayerEl) return null;
  let bestSpan = null, bestDy = Infinity;
  for (const sp of textLayerEl.querySelectorAll('span')) {
    const str = sp.textContent;
    if (!str || !sp.firstChild || sp.firstChild.nodeType !== 3) continue;
    const rect = sp.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (clientY < rect.top - padY || clientY > rect.bottom + padY) continue;
    if (clientX < rect.left - padX || clientX > rect.right + padX) continue;
    const dy = Math.abs(clientY - (rect.top + rect.bottom) / 2);
    if (dy < bestDy) { bestDy = dy; bestSpan = sp; }
  }
  if (!bestSpan) return null;
  const tn = bestSpan.firstChild, str = tn.textContent;
  const spRect = bestSpan.getBoundingClientRect();
  if (clientX <= spRect.left) return { node: tn, offset: 0 };
  if (clientX >= spRect.right) return { node: tn, offset: str.length };
  const r = document.createRange();
  let lo = 0, hi = str.length - 1, best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    r.setStart(tn, mid);
    r.setEnd(tn, mid + 1);
    const cr = r.getBoundingClientRect();
    if (cr.width === 0 && cr.height === 0) {
      if (mid < str.length - 1) lo = mid + 1;
      else break;
      continue;
    }
    const cx = (cr.left + cr.right) / 2;
    if (clientX < cx) { best = mid; hi = mid - 1; }
    else { best = mid + 1; lo = mid + 1; }
  }
  return { node: tn, offset: Math.max(0, Math.min(str.length, best)) };
}

function rectsToNormBoxes(clientRects, wrapRect) {
  if (!wrapRect || !wrapRect.width || !wrapRect.height) return null;
  const raw = Array.from(clientRects || []).filter(cr => cr.width > 1 && cr.height > 1);
  if (!raw.length) return null;
  const merged = [];
  for (const cr of raw) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(prev.top - cr.top) < cr.height * 0.5 && Math.abs(prev.bottom - cr.bottom) < cr.height * 0.5) {
      prev.left = Math.min(prev.left, cr.left);
      prev.right = Math.max(prev.right, cr.right);
      prev.top = Math.min(prev.top, cr.top);
      prev.bottom = Math.max(prev.bottom, cr.bottom);
    } else {
      merged.push({ left: cr.left, right: cr.right, top: cr.top, bottom: cr.bottom });
    }
  }
  const rw = wrapRect.width, rh = wrapRect.height;
  return merged.map(m => [
    Math.round(Math.max(0, (m.left - wrapRect.left) / rw) * 10000) / 10000,
    Math.round(Math.max(0, (m.top - wrapRect.top) / rh) * 10000) / 10000,
    Math.round(Math.min(1, (m.right - m.left) / rw) * 10000) / 10000,
    Math.round(Math.min(1, (m.bottom - m.top) / rh) * 10000) / 10000,
  ]);
}

function rangeToNormBoxes(startCaret, endCaret, wrapRect) {
  if (!startCaret || !endCaret || !wrapRect || !wrapRect.width || !wrapRect.height) return null;
  const r = document.createRange();
  const cmp = startCaret.node === endCaret.node
    ? startCaret.offset - endCaret.offset
    : (startCaret.node.compareDocumentPosition(endCaret.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  if (cmp <= 0) {
    r.setStart(startCaret.node, startCaret.offset);
    r.setEnd(endCaret.node, endCaret.offset);
  } else {
    r.setStart(endCaret.node, endCaret.offset);
    r.setEnd(startCaret.node, startCaret.offset);
  }
  return rectsToNormBoxes(r.getClientRects(), wrapRect);
}

function TextBoxItem({ tb, dispW, tool, wrapRef, isNew, onUpdate, onDelete }) {
  const taRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const sizeK = SIZES[tb.size]?.k || 1.15;
  const fontPx = Math.max(12, Math.round(dispW * 0.02 * sizeK));
  const colorHex = COLORS[tb.color]?.pen || COLORS.ink.pen;

  const autoFit = () => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  };

  useEffect(() => { autoFit(); }, [tb.text, fontPx, dispW]);
  useEffect(() => { if (isNew) taRef.current?.focus(); }, [isNew]);

  const startDrag = e => {
    e.stopPropagation();
    e.preventDefault();
    setDragging(true);
    const startX = e.clientX, startY = e.clientY;
    const origX = tb.x, origY = tb.y;
    const rect = wrapRef.current.getBoundingClientRect();
    const move = ev => {
      const nx = Math.max(0.01, Math.min(0.88, origX + (ev.clientX - startX) / Math.max(1, rect.width)));
      const ny = Math.max(0.01, Math.min(0.92, origY + (ev.clientY - startY) / Math.max(1, rect.height)));
      onUpdate({ x: Math.round(nx * 10000) / 10000, y: Math.round(ny * 10000) / 10000 });
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const nextSize = () => {
    const order = ['sm', 'md', 'lg'];
    onUpdate({ size: order[(order.indexOf(tb.size || 'md') + 1) % order.length] });
  };

  return (
    <div
      class={'v-textbox' + (tb.boxed !== false ? ' boxed' : ' plain') + (dragging ? ' dragging' : '') + (!(tb.text || '').trim() ? ' empty' : '')}
      dir="rtl"
      style={{ left: `${tb.x * 100}%`, top: `${tb.y * 100}%` }}
      onPointerDown={e => {
        e.stopPropagation();
        if (tool === 'eraser') { e.preventDefault(); onDelete(); }
      }}
      onClick={e => e.stopPropagation()}
      onDblClick={e => e.stopPropagation()}
    >
      <div class="v-tb-bar">
        <button type="button" class="v-tb-drag" onPointerDown={startDrag} title="اسحب وحرك البوكس في أي مكان">
          <Icon name="move" size={12} />
          <span>اسحب</span>
        </button>
        <div class="v-pin-cols">
          {Object.values(COLORS).map(c => (
            <button
              key={c.id}
              type="button"
              class={'v-swatch sm' + ((tb.color || 'ink') === c.id ? ' on' : '')}
              style={{ background: c.pen }}
              onClick={() => onUpdate({ color: c.id })}
              aria-label={c.label}
            />
          ))}
        </div>
        <button type="button" class="v-tb-btn" onClick={nextSize} title="غيّر حجم الخط">
          {SIZES[tb.size || 'md']?.label || 'متوسط'}
        </button>
        <button type="button" class="v-tb-btn" onClick={() => onUpdate({ boxed: tb.boxed === false })} title="خلفية البوكس">
          {tb.boxed !== false ? 'شفاف' : 'خلفية'}
        </button>
        <button type="button" class="v-tb-btn del" onClick={onDelete} aria-label="امسح النص">×</button>
      </div>
      <textarea
        ref={taRef}
        dir="auto"
        rows={1}
        placeholder="اكتب هنا…"
        value={tb.text || ''}
        style={{ fontSize: fontPx + 'px', color: colorHex }}
        onInput={e => { onUpdate({ text: e.currentTarget.value }); autoFit(); }}
      />
    </div>
  );
}

function PageSurface({
  doc, bookPage, pageIdx, total, active, mode, zoom, stageW, spreadCols,
  tool, lastInk, pencilOnly, quickTranslate, guide, color, size, straight, stampKind,
  ann, visible, pageRatio, onRatio, onActivate, onPenDetected,
  onLookupText, onHoverWord, onHoverLeave, onSelectText, onClearLookup,
  onCrop, onCropDone, onCommitStroke, onEraseAt,
  onAddNote, onUpdateNote, onDeleteNote,
  onAddStamp, onDeleteStamp,
  onAddTextBox, onUpdateTextBox, onDeleteTextBox,
  onToggleBookmark, registerRef,
}) {
  const wrapRef = useRef(null);
  const pdfCanvas = useRef(null);
  const textLayerRef = useRef(null);
  const textLayerInst = useRef(null);
  const inkCanvas = useRef(null);
  const renderTask = useRef(null);
  const renderedKey = useRef('');
  const [dims, setDims] = useState(null);
  const [sel, setSel] = useState(null);
  const [activeStroke, setActiveStroke] = useState(null);
  const [openNoteId, setOpenNoteId] = useState(null);
  const [newestTbId, setNewestTbId] = useState(null);
  const [guideY, setGuideY] = useState(null);

  const selRef = useRef(null);
  const activeStrokeRef = useRef(null);
  const strokesRef = useRef(ann.strokes);
  strokesRef.current = ann.strokes;

  const startPt = useRef(null);
  const startCaretRef = useRef(null);
  const selAnchorRef = useRef(null);
  const downTimeRef = useRef(0);
  const downClientRef = useRef({ x: 0, y: 0 });
  const maxMovePxRef = useRef(0);
  const drawing = useRef(false);
  const penDownRef = useRef(false);
  const activeToolRef = useRef(tool);
  const activePointerType = useRef('mouse');
  const lastErased = useRef(0);
  const holdTimer = useRef(null);
  const laserPts = useRef([]);
  const laserRaf = useRef(0);

  const putSel = v => { selRef.current = v; setSel(v); };
  const putActiveStroke = v => { activeStrokeRef.current = v; setActiveStroke(v); };
  const clearHold = () => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };

  const availW = useMemo(() => {
    const baseW = stageW || 680;
    if (spreadCols === 2) return Math.max(200, Math.floor((baseW - 56) / 2));
    return Math.max(260, baseW - 32);
  }, [stageW, spreadCols]);

  const estW = Math.round(availW * zoom);
  const estH = Math.round(estW * (dims?.ratio || pageRatio || 1.294));
  const dispW = dims?.key === `${availW}:${zoom}` ? dims.w : estW;
  const dispH = dims?.key === `${availW}:${zoom}` ? dims.h : estH;

  const paintInk = () => {
    const ic = inkCanvas.current;
    if (!ic) return;
    const now = performance.now();
    laserPts.current = laserPts.current.filter(p => now - p.t < 1100);
    drawAllStrokes(ic.getContext('2d'), strokesRef.current, activeStrokeRef.current, ic.width, ic.height, laserPts.current);
    if (laserPts.current.length > 0 && !laserRaf.current) {
      laserRaf.current = requestAnimationFrame(() => {
        laserRaf.current = 0;
        paintInk();
      });
    }
  };

  useEffect(() => () => {
    clearHold();
    if (laserRaf.current) cancelAnimationFrame(laserRaf.current);
  }, []);

  // Prevent iPadOS Safari page scroll/Scribble when Apple Pencil (stylus) or active finger drawing moves
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const hasStylus = ev => ev.touches && Array.from(ev.touches).some(t => t.touchType === 'stylus');
    const onTouchStart = ev => {
      if (hasStylus(ev)) ev.preventDefault();
    };
    const onTouchMove = ev => {
      if (hasStylus(ev) || (drawing.current && (!pencilOnly || activePointerType.current !== 'touch'))) {
        ev.preventDefault();
      }
    };
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
    };
  }, [pencilOnly]);

  // Render PDF page + selectable TextLayer when visible
  useEffect(() => {
    if (!doc || !visible) return;
    const targetKey = `${bookPage}:${availW}:${zoom}`;
    if (renderedKey.current === targetKey) return;
    let cancelled = false;
    (async () => {
      try {
        const p = await doc.getPage(bookPage);
        if (cancelled) return;
        const base = p.getViewport({ scale: 1 });
        const ratio = base.height / base.width;
        onRatio?.(ratio);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const scale = (availW / base.width) * zoom;
        const vp = p.getViewport({ scale: scale * dpr });
        const c = pdfCanvas.current;
        if (!c) return;
        renderTask.current?.cancel?.();
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        const cssW = Math.round(vp.width / dpr);
        const cssH = Math.round(vp.height / dpr);
        renderTask.current = p.render({ canvasContext: c.getContext('2d'), viewport: vp });
        await renderTask.current.promise;
        if (cancelled) return;
        renderedKey.current = targetKey;
        setDims({ w: cssW, h: cssH, ratio, key: `${availW}:${zoom}` });

        const tl = textLayerRef.current;
        if (tl) {
          textLayerInst.current?.cancel?.();
          tl.innerHTML = '';
          const tc = await p.getTextContent();
          if (cancelled) return;
          const cssVp = p.getViewport({ scale });
          tl.style.setProperty('--scale-factor', String(scale));
          const layer = new pdfjs.TextLayer({
            textContentSource: tc,
            container: tl,
            viewport: cssVp,
          });
          textLayerInst.current = layer;
          await layer.render();
          if (cancelled) return;
          tl.style.width = cssW + 'px';
          tl.style.height = cssH + 'px';
          const textItems = tc.items.filter(it => it.str !== undefined);
          const divs = layer.textDivs;
          for (let i = 0; i < Math.min(textItems.length, divs.length); i++) {
            const item = textItems[i], div = divs[i];
            if (!item.str || !item.width || !div.offsetWidth) continue;
            if (Math.abs(item.transform?.[1] || 0) > 0.01 || Math.abs(item.transform?.[2] || 0) > 0.01) continue;
            const sx = (item.width * scale) / div.offsetWidth;
            div.style.transform = `scaleX(${sx.toFixed(5)})`;
          }
        }
      } catch { /* cancelled or failed */ }
    })();
    return () => {
      cancelled = true;
      textLayerInst.current?.cancel?.();
    };
  }, [doc, bookPage, availW, zoom, visible]);

  // Keep ink canvas sized and painted whenever strokes or dimensions update
  useEffect(() => {
    const ic = inkCanvas.current;
    if (!ic) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const pw = Math.max(1, Math.round(dispW * dpr));
    const ph = Math.max(1, Math.round(dispH * dpr));
    if (ic.width !== pw || ic.height !== ph) {
      ic.width = pw;
      ic.height = ph;
    }
    paintInk();
  }, [ann.strokes, activeStroke, dispW, dispH]);

  const relNorm = e => {
    const r = wrapRef.current.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
    ];
  };

  const relPx = e => {
    const r = wrapRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(r.width, e.clientX - r.left)),
      y: Math.max(0, Math.min(r.height, e.clientY - r.top)),
    };
  };

  const makeAnchor = (x, y, bottom) => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return { x, y, bottom, bookPage };
    const nx = Math.max(0.02, Math.min(0.82, Math.round(((x - r.left) / r.width) * 10000) / 10000));
    const ny = Math.max(0.01, Math.min(0.92, Math.round(((y - r.top) / r.height - 0.024) * 10000) / 10000));
    return { x, y, bottom, bookPage, pagePt: [nx, ny] };
  };

  const onPointerDown = e => {
    if (e.button && e.button !== 0) return;

    downTimeRef.current = performance.now();
    downClientRef.current = { x: e.clientX, y: e.clientY };
    maxMovePxRef.current = 0;

    if (e.altKey) {
      e.preventDefault();
      const hit = findWordAtPoint(textLayerRef.current, e.clientX, e.clientY);
      if (hit) onLookupText?.(hit.word, makeAnchor(hit.anchor.x, hit.anchor.y, hit.anchor.bottom));
      return;
    }

    const pType = e.pointerType || 'mouse';
    if (pType === 'pen') {
      onPenDetected?.();
      penDownRef.current = true;
    }

    // Apple Pencil Smart Mode: fingers scroll, zoom, and select text naturally without drawing
    if (pencilOnly && pType === 'touch') return;
    // Palm rejection: ignore stray finger/palm touches while Apple Pencil is touching the page
    if (penDownRef.current && pType !== 'pen') return;

    const effTool = (pType === 'pen' && tool === 'pan') ? (lastInk || 'pen') : tool;
    activeToolRef.current = effTool;
    activePointerType.current = pType;
    onActivate?.(pageIdx);

    if (effTool === 'pan') {
      if (pType === 'touch') return;
      const startCaret = findCaretAtPoint(textLayerRef.current, e.clientX, e.clientY, 24, 12);
      e.preventDefault();
      if (startCaret) {
        selAnchorRef.current = startCaret;
        window.getSelection()?.collapse(startCaret.node, startCaret.offset);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      } else {
        selAnchorRef.current = null;
        window.getSelection()?.removeAllRanges();
        onClearLookup?.();
      }
      return;
    }

    if (effTool === 'crop') {
      e.preventDefault();
      const p = relPx(e);
      startPt.current = p;
      putSel({ ...p, w: 0, h: 0 });
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      return;
    }

    if (effTool === 'textbox') {
      e.preventDefault();
      const pt = roundPt(relNorm(e));
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      onAddTextBox?.(bookPage, {
        id,
        x: Math.min(0.82, pt[0]),
        y: Math.min(0.88, pt[1]),
        text: '',
        color: color || 'ink',
        size: size || 'md',
        boxed: true,
      });
      setNewestTbId(id);
      return;
    }

    if (effTool === 'note') {
      e.preventDefault();
      const pt = roundPt(relNorm(e));
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      onAddNote?.(bookPage, { id, x: pt[0], y: pt[1], text: '', color });
      setOpenNoteId(id);
      return;
    }

    if (effTool === 'stamp') {
      e.preventDefault();
      const pt = roundPt(relNorm(e));
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      onAddStamp?.(bookPage, { id, x: pt[0], y: pt[1], kind: stampKind || 'important' });
      return;
    }

    if (effTool === 'laser') {
      e.preventDefault();
      drawing.current = true;
      const [x, y] = relNorm(e);
      laserPts.current.push({ x, y, t: performance.now() });
      paintInk();
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      return;
    }

    if (effTool === 'eraser') {
      e.preventDefault();
      drawing.current = true;
      onEraseAt?.(bookPage, roundPt(relNorm(e)));
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      return;
    }

    if (INK_TOOLS.has(effTool)) {
      e.preventDefault();
      drawing.current = true;
      const norm = relNorm(e);
      const pVal = pType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.5) : null;
      const pt = roundPt(pVal != null ? [...norm, pVal] : norm);
      startPt.current = pt;
      startCaretRef.current = (effTool === 'highlight' || effTool === 'underline')
        ? findCaretAtPoint(textLayerRef.current, e.clientX, e.clientY)
        : null;
      const stroke = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        type: effTool,
        color,
        size: SIZES[size]?.k || 1.15,
        pressure: pType === 'pen',
        pts: [pt],
      };
      putActiveStroke(stroke);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    }
  };

  const hoverRaf = useRef(0);
  const onPointerMove = e => {
    if (guide) setGuideY(relNorm(e)[1]);
    if (drawing.current || activeToolRef.current === 'pan') {
      maxMovePxRef.current = Math.max(
        maxMovePxRef.current,
        Math.hypot(e.clientX - downClientRef.current.x, e.clientY - downClientRef.current.y)
      );
    }

    const effTool = activeToolRef.current;
    if (effTool === 'pan' && selAnchorRef.current) {
      const endCaret = findCaretAtPoint(textLayerRef.current, e.clientX, e.clientY, 160, 48);
      if (endCaret) {
        try {
          window.getSelection()?.setBaseAndExtent(
            selAnchorRef.current.node,
            selAnchorRef.current.offset,
            endCaret.node,
            endCaret.offset
          );
        } catch { /* ignore */ }
      }
      return;
    }
    if (effTool === 'crop' && startPt.current) {
      const p = relPx(e), s = startPt.current;
      putSel({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
      return;
    }
    if (!drawing.current) {
      if (quickTranslate && (e.pointerType === 'mouse' || !e.pointerType) && (tool === 'pan' || INK_TOOLS.has(tool))) {
        const cx = e.clientX, cy = e.clientY;
        if (!hoverRaf.current) {
          hoverRaf.current = requestAnimationFrame(() => {
            hoverRaf.current = 0;
            const selObj = window.getSelection();
            if (selObj && !selObj.isCollapsed && selObj.toString().trim()) return;
            const hit = findWordAtPoint(textLayerRef.current, cx, cy);
            if (hit) onHoverWord?.({ word: hit.word, anchor: makeAnchor(hit.anchor.x, hit.anchor.y, hit.anchor.bottom) });
            else onHoverWord?.(null);
          });
        }
      }
      return;
    }
    if (pencilOnly && e.pointerType === 'touch') return;
    if (penDownRef.current && e.pointerType && e.pointerType !== 'pen') return;

    if (effTool === 'laser') {
      const [x, y] = relNorm(e);
      laserPts.current.push({ x, y, t: performance.now() });
      paintInk();
      return;
    }

    if (effTool === 'eraser') {
      const now = performance.now();
      if (now - lastErased.current < 24) return;
      lastErased.current = now;
      onEraseAt?.(bookPage, roundPt(relNorm(e)));
      return;
    }

    const cur = activeStrokeRef.current;
    if (!cur) return;
    const norm = relNorm(e);
    const pVal = e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.5) : null;
    const rawPt = roundPt(pVal != null ? [...norm, pVal] : norm);

    if (effTool === 'highlight' || effTool === 'underline') {
      if (startCaretRef.current) {
        const endCaret = findCaretAtPoint(textLayerRef.current, e.clientX, e.clientY);
        if (endCaret) {
          const boxes = rangeToNormBoxes(startCaretRef.current, endCaret, wrapRef.current.getBoundingClientRect());
          if (boxes?.length) {
            putActiveStroke({ ...cur, boxes, pts: [startPt.current, rawPt] });
            return;
          }
        }
      }
      putActiveStroke({ ...cur, boxes: null, pts: [startPt.current, roundPt(snapLine(startPt.current, rawPt))] });
      return;
    }

    if (effTool === 'rect' || effTool === 'arrow') {
      putActiveStroke({ ...cur, pts: [startPt.current, rawPt] });
      return;
    }

    if (cur.snapped) {
      if (cur.type === 'rect') return;
      const nextEnd = (straight || e.shiftKey) ? roundPt(snapLine(cur.pts[0], rawPt)) : rawPt;
      putActiveStroke({ ...cur, pts: [cur.pts[0], nextEnd] });
      return;
    }

    if (straight || e.shiftKey) {
      const snapped = roundPt(snapLine(startPt.current, rawPt));
      putActiveStroke({ ...cur, pts: [startPt.current, snapped] });
      return;
    }

    const prev = cur.pts[cur.pts.length - 1];
    if (Math.hypot(rawPt[0] - prev[0], rawPt[1] - prev[1]) < 0.002) return;
    putActiveStroke({ ...cur, pts: [...cur.pts, rawPt] });

    if (effTool === 'pen' || effTool === 'highlight') {
      clearHold();
      holdTimer.current = setTimeout(() => {
        const latest = activeStrokeRef.current;
        if (!drawing.current || !latest || latest.snapped || latest.pts.length < 5) return;
        const res = detectHoldShape(latest.pts);
        if (res.type === 'rect') {
          putActiveStroke({ ...latest, type: 'rect', pts: res.pts, snapped: true });
        } else if (res.type === 'line') {
          putActiveStroke({ ...latest, pts: res.pts, snapped: true });
        }
      }, 420);
    }
  };

  const handleTextSelectionLookup = () => {
    setTimeout(() => {
      const selObj = window.getSelection();
      const txt = selObj?.toString()?.trim();
      if (txt && selObj.rangeCount > 0) {
        const range = selObj.getRangeAt(0);
        if (textLayerRef.current?.contains(range.commonAncestorContainer)) {
          const rect = range.getBoundingClientRect();
          if (rect.width > 0 || rect.height > 0) {
            const boxes = rectsToNormBoxes(range.getClientRects(), wrapRef.current?.getBoundingClientRect());
            onSelectText?.(txt, makeAnchor(rect.left + rect.width / 2, rect.top, rect.bottom), boxes);
            return;
          }
        }
      }
      if (!txt) onClearLookup?.();
    }, 25);
  };

  const finishPointer = e => {
    const wasPen = e?.pointerType === 'pen';
    if (wasPen) penDownRef.current = false;
    clearHold();

    const effTool = activeToolRef.current;
    if (effTool === 'pan' && !wasPen) {
      selAnchorRef.current = null;
      handleTextSelectionLookup();
      return;
    }

    if (effTool === 'crop' && startPt.current) {
      startPt.current = null;
      const s = selRef.current;
      if (!s || s.w < 12 || s.h < 12) { putSel(null); return; }
      const pc = pdfCanvas.current, ic = inkCanvas.current;
      const rect = wrapRef.current.getBoundingClientRect();
      if (!pc || !pc.width || !rect.width) { putSel(null); return; }
      const k = pc.width / rect.width;
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(s.w * k));
      out.height = Math.max(1, Math.round(s.h * k));
      const octx = out.getContext('2d');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(pc, s.x * k, s.y * k, out.width, out.height, 0, 0, out.width, out.height);
      if (ic && ic.width && ic.height) {
        const ik = ic.width / rect.width;
        octx.drawImage(ic, s.x * ik, s.y * ik, s.w * ik, s.h * ik, 0, 0, out.width, out.height);
      }
      for (const st of ann.stamps || []) {
        const sx = st.x * rect.width - s.x;
        const sy = st.y * rect.height - s.y;
        if (sx >= 0 && sx <= s.w && sy >= 0 && sy <= s.h) {
          const info = STAMPS[st.kind] || STAMPS.important;
          octx.save();
          octx.font = `700 ${Math.round(13 * k)}px "IBM Plex Sans Arabic", sans-serif`;
          const text = `${info.emoji} ${info.label}`;
          const tw = octx.measureText(text).width + 16 * k;
          const th = 24 * k;
          const bx = sx * k - tw / 2, by = sy * k - th / 2;
          octx.fillStyle = '#ffffff';
          octx.strokeStyle = info.color;
          octx.lineWidth = Math.max(1.5, 1.5 * k);
          octx.beginPath();
          octx.roundRect(bx, by, tw, th, 999);
          octx.fill();
          octx.stroke();
          octx.fillStyle = info.color;
          octx.textBaseline = 'middle';
          octx.textAlign = 'center';
          octx.fillText(text, sx * k, sy * k);
          octx.restore();
        }
      }
      for (const tb of ann.texts || []) {
        if (!tb.text?.trim()) continue;
        const tx = tb.x * rect.width - s.x;
        const ty = tb.y * rect.height - s.y;
        if (tx >= -40 && tx <= s.w && ty >= -20 && ty <= s.h) {
          const sizeK = SIZES[tb.size]?.k || 1.15;
          const fontPx = Math.max(12, Math.round(rect.width * 0.02 * sizeK)) * k;
          const col = COLORS[tb.color]?.pen || COLORS.ink.pen;
          const lines = tb.text.split('\n');
          octx.save();
          octx.font = `500 ${Math.round(fontPx)}px "IBM Plex Sans Arabic", sans-serif`;
          const maxLineW = Math.max(...lines.map(l => octx.measureText(l).width), 40 * k);
          const pad = 8 * k, lh = fontPx * 1.35;
          if (tb.boxed !== false) {
            octx.fillStyle = 'rgba(251, 248, 241, 0.94)';
            octx.strokeStyle = '#cbbfa8';
            octx.lineWidth = Math.max(1, k);
            octx.beginPath();
            octx.roundRect(tx * k, ty * k, maxLineW + pad * 2, lines.length * lh + pad * 1.4, 8 * k);
            octx.fill();
            octx.stroke();
          }
          octx.fillStyle = col;
          octx.textBaseline = 'top';
          lines.forEach((l, li) => octx.fillText(l, tx * k + pad, ty * k + pad * 0.7 + li * lh));
          octx.restore();
        }
      }
      out.toBlob(b => { onCrop?.(b); putSel(null); onCropDone?.(); }, 'image/png');
      return;
    }

    if (!drawing.current) return;
    drawing.current = false;
    if (effTool === 'eraser' || effTool === 'laser') return;

    const cur = activeStrokeRef.current;
    putActiveStroke(null);
    startPt.current = null;
    startCaretRef.current = null;
    if (!cur) return;

    // Zero-conflict tap-to-translate: quick tap with no drag on a word translates instead of dropping a dot
    if (
      quickTranslate
      && ['pen', 'highlight', 'underline'].includes(cur.type)
      && maxMovePxRef.current < 5
      && (performance.now() - downTimeRef.current) < 350
    ) {
      const hit = findWordAtPoint(
        textLayerRef.current,
        e?.clientX ?? downClientRef.current.x,
        e?.clientY ?? downClientRef.current.y
      );
      if (hit?.word) {
        onHoverWord?.({ word: hit.word, anchor: makeAnchor(hit.anchor.x, hit.anchor.y, hit.anchor.bottom) });
        return;
      }
    }

    const isFree = (cur.type === 'pen' || cur.type === 'highlight') && !cur.snapped;
    const pts = isFree ? simplifyPoints(cur.pts) : cur.pts;
    if (!cur.boxes?.length && ['rect', 'arrow', 'underline'].includes(cur.type) && pts.length >= 2) {
      if (Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) < 0.006) return;
    }
    const { snapped: _s, ...cleanStroke } = cur;
    onCommitStroke?.(bookPage, { ...cleanStroke, pts });
  };

  const onDoubleClick = e => {
    const hit = findWordAtPoint(textLayerRef.current, e.clientX, e.clientY);
    if (hit) onHoverWord?.({ word: hit.word, anchor: makeAnchor(hit.anchor.x, hit.anchor.y, hit.anchor.bottom) });
  };

  const strokesCount = ann.strokes?.length || 0;
  const notesList = ann.notes || [];
  const stampsList = ann.stamps || [];
  const textsList = ann.texts || [];
  const showMetaHead = mode !== 'single' || ann.bookmarked;

  return (
    <div
      class={'v-page-slot' + (active ? ' active' : '') + (ann.bookmarked ? ' bookmarked' : '')}
      ref={el => registerRef?.(pageIdx, el)}
      data-page-idx={pageIdx}
    >
      {showMetaHead && (
        <div class="v-page-head">
          <span class="num">PDF {AR(pageIdx + 1)} من {AR(total)} <small class="faint">· الكتاب ص {AR(bookPage)}</small></span>
          <span class="spacer" />
          {(strokesCount > 0 || notesList.length > 0 || stampsList.length > 0 || textsList.length > 0) && (
            <span class="v-page-badges num">
              {strokesCount > 0 && <span title="تحديدات">{AR(strokesCount)} ✎</span>}
              {textsList.length > 0 && <span title="نصوص">{AR(textsList.length)} T</span>}
              {stampsList.length > 0 && <span title="أختام">{AR(stampsList.length)} 🔖</span>}
              {notesList.length > 0 && <span title="ملصقات">{AR(notesList.length)} 📌</span>}
            </span>
          )}
          <button
            class={'btn ghost icon sm v-bm-mini' + (ann.bookmarked ? ' on' : '')}
            onClick={() => onToggleBookmark?.(bookPage)}
            aria-label={ann.bookmarked ? 'شيل العلامة المرجعية' : 'علّم الصفحة'}
            title="علامة مرجعية"
          >
            <Icon name="bookmark" size={14} />
          </button>
        </div>
      )}
      <div
        class={'v-page tool-' + tool + (pencilOnly ? ' pencil-ready' : '')}
        ref={wrapRef}
        style={{ width: dispW + 'px', height: dispH + 'px' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onDoubleClick={onDoubleClick}
        onPointerLeave={() => { if (guide) setGuideY(null); onHoverLeave?.(); }}
        onContextMenu={e => { if (tool !== 'pan') e.preventDefault(); }}
      >
        <canvas
          ref={pdfCanvas}
          class="v-pdf-canvas"
          style={{ width: dispW + 'px', height: dispH + 'px' }}
        />
        <div ref={textLayerRef} class="textLayer v-text-layer" />
        <canvas
          ref={inkCanvas}
          class="v-ink-canvas"
          style={{ width: dispW + 'px', height: dispH + 'px' }}
        />
        {!visible && <div class="v-page-ph num">صفحة {AR(pageIdx + 1)}</div>}
        {guide && guideY != null && <div class="v-guide-line" style={{ top: `${guideY * 100}%` }} />}
        {sel && <div class="v-sel" style={{ left: sel.x, top: sel.y, width: sel.w, height: sel.h }} />}

        {textsList.map(tb => (
          <TextBoxItem
            key={tb.id}
            tb={tb}
            dispW={dispW}
            tool={tool}
            wrapRef={wrapRef}
            isNew={newestTbId === tb.id}
            onUpdate={patch => onUpdateTextBox?.(bookPage, tb.id, patch)}
            onDelete={() => onDeleteTextBox?.(bookPage, tb.id)}
          />
        ))}

        {stampsList.map(st => {
          const info = STAMPS[st.kind] || STAMPS.important;
          return (
            <div
              key={st.id}
              class="v-stamp"
              dir="rtl"
              style={{ left: `${st.x * 100}%`, top: `${st.y * 100}%`, '--st-col': info.color }}
              onPointerDown={e => {
                e.stopPropagation();
                if (tool === 'eraser') onDeleteStamp?.(bookPage, st.id);
              }}
            >
              <span>{info.emoji}</span>
              <span>{info.label}</span>
              <button
                type="button"
                class="v-stamp-x"
                onClick={e => { e.stopPropagation(); onDeleteStamp?.(bookPage, st.id); }}
                aria-label="امسح الختم"
              >
                ×
              </button>
            </div>
          );
        })}

        {notesList.map((note, ni) => {
          const isOpen = openNoteId === note.id;
          const colHex = COLORS[note.color]?.pen || COLORS.gold.pen;
          const flipX = note.x > 0.62;
          const flipY = note.y > 0.65;
          return (
            <div
              key={note.id}
              class={'v-pin-wrap' + (isOpen ? ' open' : '')}
              style={{ left: `${note.x * 100}%`, top: `${note.y * 100}%` }}
              onPointerDown={e => e.stopPropagation()}
            >
              <button
                type="button"
                class="v-pin"
                style={{ '--pin': colHex }}
                onClick={() => setOpenNoteId(isOpen ? null : note.id)}
                title={note.text || 'ملصق ملاحظة'}
                aria-label={`ملاحظة ${AR(ni + 1)}`}
              >
                {AR(ni + 1)}
              </button>
              {isOpen && (
                <div class={'v-pin-pop' + (flipX ? ' flip-x' : '') + (flipY ? ' flip-y' : '')} dir="rtl">
                  <div class="v-pin-bar">
                    <div class="v-pin-cols">
                      {Object.values(COLORS).map(c => (
                        <button
                          key={c.id}
                          type="button"
                          class={'v-swatch sm' + (note.color === c.id ? ' on' : '')}
                          style={{ background: c.pen }}
                          onClick={() => onUpdateNote?.(bookPage, note.id, { color: c.id })}
                          aria-label={c.label}
                        />
                      ))}
                    </div>
                    <span class="spacer" />
                    <button
                      type="button"
                      class="btn ghost icon sm"
                      onClick={() => { onDeleteNote?.(bookPage, note.id); setOpenNoteId(null); }}
                      aria-label="امسح الملاحظة"
                    >
                      <Icon name="trash" size={14} />
                    </button>
                    <button
                      type="button"
                      class="btn ghost icon sm"
                      onClick={() => setOpenNoteId(null)}
                      aria-label="اقفل"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                  <textarea
                    dir="auto"
                    autoFocus
                    rows={3}
                    placeholder="اكتب ملاحظتك هنا…"
                    value={note.text || ''}
                    onInput={e => onUpdateNote?.(bookPage, note.id, { text: e.currentTarget.value })}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TranslationPopover({ state, onClose, onQuery, onAddToNote, onPlaceOnPage }) {
  const [input, setInput] = useState(state?.text || '');
  useEffect(() => { setInput(state?.text || ''); }, [state?.text, state?.manual]);
  if (!state) return null;

  const { text, loading, data, error, anchor, manual } = state;
  const popW = 340;
  const left = Math.max(12, Math.min((window.innerWidth || 1000) - popW - 12, (anchor?.x || 200) - popW / 2));
  const preferTop = (anchor?.bottom || 200) + 210 > (window.innerHeight || 700);
  const top = preferTop
    ? Math.max(64, (anchor?.y || 240) - 200)
    : Math.min((window.innerHeight || 700) - 210, (anchor?.bottom || 120) + 10);

  const speak = txt => {
    try {
      window.speechSynthesis?.cancel();
      const u = new SpeechSynthesisUtterance(txt);
      u.lang = 'en-US';
      window.speechSynthesis?.speak(u);
    } catch { /* unsupported */ }
  };

  const copyTxt = async (txt, msg) => {
    try {
      await navigator.clipboard?.writeText(txt);
      toast('📋', msg);
    } catch { /* ignore */ }
  };

  return (
    <div
      class="v-trans-pop card"
      dir="rtl"
      style={{ left: left + 'px', top: top + 'px', width: popW + 'px' }}
      onPointerDown={e => e.stopPropagation()}
      role="dialog"
      aria-label="الترجمة الفورية"
    >
      <div class="v-trans-head">
        {manual ? (
          <form
            class="v-trans-form"
            onSubmit={e => { e.preventDefault(); if (input.trim()) onQuery(input.trim(), anchor, true); }}
          >
            <input
              dir="auto"
              autoFocus
              placeholder="اكتب كلمة أو جملة بالإنجليزي…"
              value={input}
              onInput={e => setInput(e.currentTarget.value)}
            />
            <button type="submit" class="btn seal sm">ترجم</button>
          </form>
        ) : (
          <b class="v-trans-src" dir="ltr">{text}</b>
        )}
        {!manual && text && (
          <>
            <button type="button" class="btn ghost icon sm" onClick={() => speak(text)} title="اسمع النطق">
              <Icon name="volume" size={15} />
            </button>
            <button type="button" class="btn ghost icon sm" onClick={() => copyTxt(text, 'اتنسخ النص الإنجليزي')} title="نسخ النص">
              <Icon name="copy" size={14} />
            </button>
          </>
        )}
        <button type="button" class="btn ghost icon sm" onClick={onClose} aria-label="اقفل">
          <Icon name="close" size={14} />
        </button>
      </div>

      <div class="v-trans-body">
        {loading && <p class="faint" style={{ margin: 0 }}>بيترجم…</p>}
        {error && <p class="chat-err" style={{ margin: 0 }}>{error}</p>}
        {!loading && !error && data && (
          <>
            <div class="v-trans-res">{data.translation}</div>
            {Array.isArray(data.dict) && data.dict.length > 0 && (
              <div class="v-trans-dict">
                {data.dict.map((d, di) => (
                  <div key={di} class="v-trans-row">
                    {d.pos && <span class="chip">{d.pos}</span>}
                    {d.terms.map((term, ti) => (
                      <button
                        key={ti}
                        type="button"
                        class="v-term-chip"
                        title="دوس عشان تحط المعنى ده جنب الكلمة في الصفحة"
                        onClick={() => onPlaceOnPage?.(term)}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            <div class="v-trans-foot">
              {onPlaceOnPage && (
                <button type="button" class="btn seal sm" onClick={() => onPlaceOnPage(data.translation)}>
                  <span>📌 حطها جنب الكلمة</span>
                </button>
              )}
              <button type="button" class="btn ghost sm" onClick={() => copyTxt(data.translation, 'اتنسخت الترجمة')}>
                <Icon name="copy" size={13} />
                <span>نسخ</span>
              </button>
              {onAddToNote && (
                <button
                  type="button"
                  class="btn ghost sm"
                  onClick={() => {
                    onAddToNote(`- **${data.text}**: ${data.translation}`);
                    toast('📝', 'اتضافت للنوتس');
                  }}
                >
                  <Icon name="notes" size={13} />
                  <span>للنوتس</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Viewer({ pdf, pages, page, onPage, onLastPage, onText, onCrop, onAddToNote, done }) {
  const [toolsOpen, setToolsOpen] = useState(true);
  const state = useStore();
  const stage = useRef(null);
  const jumpWrap = useRef(null);
  const pageRefs = useRef(new Map());
  const redoMap = useRef({});
  const clearedMap = useRef({});
  const programmaticScrollUntil = useRef(0);
  const penAutoEnabled = useRef(false);
  const transSeq = useRef(0);

  const [doc, setDoc] = useState(null);
  const [err, setErr] = useState(null);
  const [crop, setCrop] = useState(false);
  const [stageW, setStageW] = useState(0);
  const [pageRatio, setPageRatio] = useState(1.294);
  const [zen, setZen] = useState(false);
  const [jumperOpen, setJumperOpen] = useState(false);
  const [jumperTab, setJumperTab] = useState('all');
  const [penDetected, setPenDetected] = useState(false);
  const [transState, setTransState] = useState(null);
  const [hoverPill, setHoverPill] = useState(null);
  const [selBar, setSelBar] = useState(null);
  const hoverTimer = useRef(0);
  const [visibleSet, setVisibleSet] = useState(() => new Set([0, 1, 2]));

  const n = pages.length;
  const idx = n ? Math.max(0, Math.min(page || 0, n - 1)) : 0;

  const mode = state.settings?.pdfMode || ui.pdfMode || 'single';
  const zoom = state.settings?.pdfZoom || ui.pdfZoom || 1;
  const filter = state.settings?.pdfFilter || ui.pdfFilter || 'none';
  const tool = crop ? 'crop' : (ui.pdfTool || 'pan');
  const lastInk = ui.pdfLastInk || 'pen';
  const pencilOnly = Boolean(ui.pdfPencilOnly);
  const quickTranslate = ui.pdfQuickTranslate !== false;
  const guide = Boolean(ui.pdfGuide);
  const stampKind = ui.pdfStamp || 'important';
  const color = ui.pdfColor || 'gold';
  const size = ui.pdfSize || 'md';
  const straight = Boolean(ui.pdfStraight);

  const leftIdx = mode === 'spread' ? (idx % 2 === 0 ? idx : idx - 1) : idx;
  const rightIdx = mode === 'spread' && leftIdx + 1 < n ? leftIdx + 1 : null;
  const activeBookPage = pages[idx];

  const getPageAnn = bp => (bp != null && state.annotations?.[pageKey(pdf, bp)]) || EMPTY_ANN;
  const curAnn = getPageAnn(activeBookPage);
  const curKey = activeBookPage != null ? pageKey(pdf, activeBookPage) : '';

  const setMode = m => {
    setUi({ pdfMode: m });
    update(st => { st.settings.pdfMode = m; touch(st.settings); });
  };

  const setZoom = fnOrVal => {
    const next = typeof fnOrVal === 'function' ? fnOrVal(zoom) : fnOrVal;
    const clamped = Math.round(Math.max(0.6, Math.min(2.6, next)) * 100) / 100;
    setUi({ pdfZoom: clamped });
    update(st => { st.settings.pdfZoom = clamped; touch(st.settings); });
  };

  const cycleFilter = () => {
    const order = ['none', 'warm', 'night'];
    const next = order[(order.indexOf(filter) + 1) % order.length];
    setUi({ pdfFilter: next });
    update(st => { st.settings.pdfFilter = next; touch(st.settings); });
  };

  const selectTool = t => {
    if (crop) setCrop(false);
    if (INK_TOOLS.has(t)) setUi({ pdfTool: t, pdfLastInk: t });
    else setUi({ pdfTool: t });
  };

  const onPenDetected = () => {
    if (!penDetected) setPenDetected(true);
    if (!ui.pdfPencilOnly && !penAutoEnabled.current) {
      penAutoEnabled.current = true;
      setUi({ pdfPencilOnly: true, ...(ui.pdfLastInk ? {} : { pdfLastInk: 'pen' }) });
      toast('✏️', 'تم تفعيل وضع قلم آبل', 'اكتب بالقلم وقلّب بصباعك!');
    }
  };

  const lookupText = async (rawText, anchor, manual = false) => {
    const q = String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!q && !manual) return;
    if (manual && !q) {
      setTransState({ text: '', loading: false, data: null, error: null, anchor, manual: true });
      return;
    }
    const seq = ++transSeq.current;
    setTransState({ text: q, loading: true, data: null, error: null, anchor, manual });
    try {
      const r = await fetch(`/api/translate?q=${encodeURIComponent(q)}&sl=en&tl=ar`);
      const j = await r.json();
      if (seq !== transSeq.current) return;
      if (!r.ok || j.error) throw new Error(j.error || 'تعذرت الترجمة');
      setTransState({ text: q, loading: false, data: j, error: null, anchor, manual });
    } catch (e) {
      if (seq !== transSeq.current) return;
      setTransState({ text: q, loading: false, data: null, error: e.message || 'تعذرت الترجمة', anchor, manual });
    }
  };

  const mutateAnn = (bp, fn) => {
    if (bp == null) return;
    update(st => {
      st.annotations ||= {};
      const k = pageKey(pdf, bp);
      const cur = st.annotations[k] ||= { strokes: [], notes: [], stamps: [], texts: [], bookmarked: false, u: 0 };
      cur.strokes ||= [];
      cur.notes ||= [];
      cur.stamps ||= [];
      cur.texts ||= [];
      fn(cur);
      touch(cur);
    });
  };

  const commitStroke = (bp, stroke) => {
    const k = pageKey(pdf, bp);
    redoMap.current[k] = [];
    clearedMap.current[k] = null;
    mutateAnn(bp, cur => { cur.strokes = [...cur.strokes, stroke]; });
  };

  const eraseAt = (bp, pt) => {
    const ann = getPageAnn(bp);
    const hasStrokeHit = (ann.strokes || []).some(s => hitStroke(s, pt, s.type === 'highlight' ? 0.026 : 0.018));
    const hasStampHit = (ann.stamps || []).some(st => Math.hypot(pt[0] - st.x, pt[1] - st.y) < 0.035);
    const hasTextHit = (ann.texts || []).some(tb => Math.abs(pt[0] - tb.x) < 0.06 && Math.abs(pt[1] - tb.y) < 0.04);
    if (!hasStrokeHit && !hasStampHit && !hasTextHit) return;
    mutateAnn(bp, cur => {
      if (hasStrokeHit) {
        cur.strokes = cur.strokes.filter(s => !hitStroke(s, pt, s.type === 'highlight' ? 0.026 : 0.018));
      }
      if (hasStampHit) {
        cur.stamps = cur.stamps.filter(st => Math.hypot(pt[0] - st.x, pt[1] - st.y) >= 0.035);
      }
      if (hasTextHit) {
        cur.texts = cur.texts.filter(tb => !(Math.abs(pt[0] - tb.x) < 0.06 && Math.abs(pt[1] - tb.y) < 0.04));
      }
    });
  };

  const undoPage = bp => {
    if (bp == null) return;
    const k = pageKey(pdf, bp);
    const ann = getPageAnn(bp);
    if (ann.strokes?.length) {
      const last = ann.strokes[ann.strokes.length - 1];
      redoMap.current[k] = [...(redoMap.current[k] || []), last];
      mutateAnn(bp, cur => { cur.strokes = cur.strokes.slice(0, -1); });
      return;
    }
    const cleared = clearedMap.current[k];
    if (cleared && (cleared.strokes?.length || cleared.stamps?.length || cleared.texts?.length)) {
      clearedMap.current[k] = null;
      mutateAnn(bp, cur => {
        cur.strokes = [...(cleared.strokes || [])];
        cur.stamps = [...(cleared.stamps || [])];
        cur.texts = [...(cleared.texts || [])];
      });
    }
  };

  const redoPage = bp => {
    if (bp == null) return;
    const k = pageKey(pdf, bp);
    const stack = redoMap.current[k];
    if (!stack?.length) return;
    const last = stack[stack.length - 1];
    redoMap.current[k] = stack.slice(0, -1);
    mutateAnn(bp, cur => { cur.strokes = [...cur.strokes, last]; });
  };

  const clearPage = bp => {
    if (bp == null) return;
    const k = pageKey(pdf, bp);
    const ann = getPageAnn(bp);
    if (!ann.strokes?.length && !ann.stamps?.length && !ann.texts?.length) return;
    clearedMap.current[k] = {
      strokes: [...(ann.strokes || [])],
      stamps: [...(ann.stamps || [])],
      texts: [...(ann.texts || [])],
    };
    redoMap.current[k] = [];
    mutateAnn(bp, cur => { cur.strokes = []; cur.stamps = []; cur.texts = []; });
    toast('🧹', 'اتمسحت شخبطة الصفحة', 'تقدر تدوس تراجع لو مسحتها بالغلط');
  };

  const toggleBookmark = bp => {
    if (bp == null) return;
    mutateAnn(bp, cur => { cur.bookmarked = !cur.bookmarked; });
  };

  const addNote = (bp, note) => mutateAnn(bp, cur => { cur.notes = [...cur.notes, note]; });
  const updateNote = (bp, id, patch) => mutateAnn(bp, cur => {
    cur.notes = cur.notes.map(nt => (nt.id === id ? { ...nt, ...patch } : nt));
  });
  const deleteNote = (bp, id) => mutateAnn(bp, cur => {
    cur.notes = cur.notes.filter(nt => nt.id !== id);
  });

  const addStamp = (bp, st) => mutateAnn(bp, cur => { cur.stamps = [...cur.stamps, st]; });
  const deleteStamp = (bp, id) => mutateAnn(bp, cur => {
    cur.stamps = cur.stamps.filter(st => st.id !== id);
  });

  const addTextBox = (bp, tb) => mutateAnn(bp, cur => { cur.texts = [...cur.texts, tb]; });
  const updateTextBox = (bp, id, patch) => mutateAnn(bp, cur => {
    cur.texts = cur.texts.map(tb => (tb.id === id ? { ...tb, ...patch } : tb));
  });
  const deleteTextBox = (bp, id) => mutateAnn(bp, cur => {
    cur.texts = cur.texts.filter(tb => tb.id !== id);
  });

  useEffect(() => {
    setErr(null);
    setDoc(null);
    getDoc(fileUrl(pdf)).then(
      setDoc,
      () => setErr('مقدرتش أفتح المجلد. شغّل: python3 tools/study-pdf/build.py vol1_cpp')
    );
  }, [pdf]);

  useEffect(() => {
    if (!doc || !n || !onText) return;
    let cancelled = false;
    (async () => {
      try {
        const targets = mode === 'spread'
          ? [pages[leftIdx], rightIdx !== null ? pages[rightIdx] : null].filter(Boolean)
          : [pages[idx]];
        const parts = [];
        for (const bp of targets) {
          const p = await doc.getPage(bp);
          if (cancelled) return;
          const tc = await p.getTextContent();
          parts.push(tc.items.map(i => i.str).join(' '));
        }
        if (!cancelled) onText(parts.join('\n').replace(/\s+/g, ' ').slice(0, 12000));
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, [doc, idx, mode, leftIdx, rightIdx, pages.join(',')]);

  useEffect(() => {
    let t = null;
    const measure = () => setStageW(stage.current?.clientWidth || 0);
    measure();
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(measure, 120);
    });
    if (stage.current) ro.observe(stage.current);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [zen]);

  const scrollToPage = (targetIdx, behavior = 'smooth') => {
    const clamped = Math.max(0, Math.min(n - 1, targetIdx));
    onPage(clamped);
    const el = pageRefs.current.get(clamped);
    if (el) {
      programmaticScrollUntil.current = Date.now() + (behavior === 'smooth' ? 550 : 120);
      el.scrollIntoView({ behavior, block: 'start' });
    }
  };

  useEffect(() => {
    if (mode !== 'scroll' || !n) return;
    const id = requestAnimationFrame(() => {
      const el = pageRefs.current.get(idx);
      if (el) {
        programmaticScrollUntil.current = Date.now() + 200;
        el.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [mode, pages.join(',')]);

  useEffect(() => {
    setVisibleSet(new Set([Math.max(0, idx - 1), idx, idx + 1, idx + 2].filter(i => i >= 0 && i < n)));
  }, [pages.join(',')]);

  useEffect(() => {
    if (!jumperOpen) return;
    const onDown = e => { if (!jumpWrap.current?.contains(e.target)) setJumperOpen(false); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [jumperOpen]);

  useEffect(() => {
    if (mode !== 'scroll' || !stage.current) return;
    const io = new IntersectionObserver(
      entries => {
        setVisibleSet(prev => {
          const next = new Set(prev);
          let changed = false;
          for (const ent of entries) {
            const pIdx = Number(ent.target.dataset.pageIdx);
            if (!Number.isFinite(pIdx)) continue;
            if (ent.isIntersecting && !next.has(pIdx)) { next.add(pIdx); changed = true; }
          }
          return changed ? next : prev;
        });
      },
      { root: stage.current, rootMargin: '900px 0px', threshold: 0.01 }
    );
    for (const el of pageRefs.current.values()) {
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [mode, n, doc, pages.join(',')]);

  const scrollRaf = useRef(0);
  const handleScroll = () => {
    setHoverPill(null);
    setSelBar(null);
    if (mode !== 'scroll' || Date.now() < programmaticScrollUntil.current) return;
    if (scrollRaf.current) return;
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = 0;
      const stEl = stage.current;
      if (!stEl) return;
      const topLine = stEl.getBoundingClientRect().top + stEl.clientHeight * 0.28;
      let bestIdx = idx;
      let bestDist = Infinity;
      for (const [pIdx, el] of pageRefs.current.entries()) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const dist = r.top <= topLine && r.bottom >= topLine
          ? 0
          : Math.min(Math.abs(r.top - topLine), Math.abs(r.bottom - topLine));
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = pIdx;
        }
      }
      if (bestIdx !== idx) onPage(bestIdx);
    });
  };

  function go(delta) {
    if (!n) return;
    if (mode === 'scroll') {
      scrollToPage(idx + delta);
      return;
    }
    const step = mode === 'spread' ? delta * 2 : delta;
    const next = Math.max(0, Math.min(n - 1, idx + step));
    if (next !== idx) {
      onPage(next);
      stage.current?.scrollTo({ top: 0 });
    }
  }

  function jumpTo(targetIdx) {
    setJumperOpen(false);
    if (mode === 'scroll') scrollToPage(targetIdx);
    else {
      onPage(targetIdx);
      stage.current?.scrollTo({ top: 0 });
    }
  }

  useEffect(() => {
    const key = e => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.closest?.('.cm-editor')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoPage(activeBookPage);
        else undoPage(activeBookPage);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoPage(activeBookPage);
        return;
      }
      if (e.key === 'Escape') {
        if (selBar) setSelBar(null);
        else if (hoverPill) setHoverPill(null);
        else if (transState) setTransState(null);
        else if (jumperOpen) setJumperOpen(false);
        else if (crop) setCrop(false);
        else if (zen) setZen(false);
        else if (tool !== 'pan') selectTool('pan');
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { go(1); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(-1); e.preventDefault(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const toolMap = {
        '1': 'pan', v: 'pan',
        '2': 'highlight', h: 'highlight',
        '3': 'pen', p: 'pen',
        '4': 'underline', u: 'underline',
        '5': 'rect', r: 'rect',
        '6': 'arrow', a: 'arrow',
        t: 'textbox',
        '7': 'stamp', s: 'stamp',
        '8': 'note', n: 'note',
        '9': 'laser', l: 'laser',
        '0': 'eraser', e: 'eraser',
      };
      if (toolMap[k]) { selectTool(toolMap[k]); e.preventDefault(); return; }
      if (k === 'b') { toggleBookmark(activeBookPage); e.preventDefault(); return; }
      if (k === 'g') { setUi({ pdfGuide: !guide }); e.preventDefault(); return; }
      if (k === 'f') { setZen(z => !z); e.preventDefault(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [idx, n, mode, activeBookPage, zen, jumperOpen, crop, tool, guide, transState, selBar, hoverPill]);

  const registerRef = (pIdx, el) => {
    if (el) pageRefs.current.set(pIdx, el);
    else pageRefs.current.delete(pIdx);
  };

  const clearedItem = clearedMap.current[curKey];
  const canUndo = Boolean(curAnn.strokes?.length || clearedItem?.strokes?.length || clearedItem?.stamps?.length || clearedItem?.texts?.length);
  const canRedo = Boolean(redoMap.current[curKey]?.length);
  const hasInkOrNotes = Boolean(curAnn.strokes?.length || curAnn.notes?.length || curAnn.stamps?.length || curAnn.texts?.length);
  const activeInkTool = (pencilOnly && tool === 'pan') ? lastInk : tool;
  const showColorSize = INK_TOOLS.has(activeInkTool) || tool === 'textbox';
  const showStraight = ['highlight', 'pen', 'underline'].includes(activeInkTool);
  const showFloatOpts = (tool !== 'pan' && tool !== 'crop') && (showColorSize || showStraight || tool === 'stamp');
  const pencilInkLabel = ({ pen: 'قلم', highlight: 'هايلايت', underline: 'تسطير', rect: 'مستطيل', arrow: 'سهم' })[lastInk] || 'قلم';
  const atLastPage = n > 0 && (idx === n - 1 || (mode === 'spread' && rightIdx === n - 1));

  const pageMeta = pages.map((bp, i) => {
    const a = getPageAnn(bp);
    return {
      i, bp,
      bookmarked: Boolean(a.bookmarked),
      strokes: a.strokes?.length || 0,
      texts: a.texts?.length || 0,
      stamps: a.stamps?.length || 0,
      notes: a.notes?.length || 0,
    };
  });
  const jumperItems = jumperTab === 'marked'
    ? pageMeta.filter(m => m.bookmarked || m.strokes > 0 || m.texts > 0 || m.stamps > 0 || m.notes > 0)
    : pageMeta;

  const surfaceProps = {
    doc, total: n, mode, zoom, stageW, tool, lastInk, pencilOnly, quickTranslate, guide,
    color, size, straight, stampKind, pageRatio,
    onRatio: setPageRatio,
    onPenDetected,
    onLookupText: (txt, anchor) => { setHoverPill(null); setSelBar(null); lookupText(txt, anchor, false); },
    onHoverWord: hit => {
      clearTimeout(hoverTimer.current);
      if (hit) {
        if (!selBar && !transState) setHoverPill(hit);
      } else {
        hoverTimer.current = setTimeout(() => setHoverPill(null), 180);
      }
    },
    onHoverLeave: () => {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = setTimeout(() => setHoverPill(null), 180);
    },
    onSelectText: (txt, anchor, boxes) => {
      setHoverPill(null);
      setTransState(null);
      setSelBar({ text: txt, anchor, boxes });
    },
    onClearLookup: () => {
      setSelBar(null);
      setTransState(prev => (prev?.manual ? prev : null));
    },
    onCrop,
    onCropDone: () => setCrop(false),
    onCommitStroke: commitStroke,
    onEraseAt: eraseAt,
    onAddNote: addNote,
    onUpdateNote: updateNote,
    onDeleteNote: deleteNote,
    onAddStamp: addStamp,
    onDeleteStamp: deleteStamp,
    onAddTextBox: addTextBox,
    onUpdateTextBox: updateTextBox,
    onDeleteTextBox: deleteTextBox,
    onToggleBookmark: toggleBookmark,
  };

  return (
    <div class={'viewer' + (zen ? ' zen' : '')}>
      <div class="v-bar">
        <div class="v-group">
          <button class="btn ghost icon" onClick={() => go(-1)} disabled={mode === 'spread' ? leftIdx === 0 : idx === 0} aria-label="الصفحة اللي قبل"><Icon name="back" size={18} /></button>
          <div class="v-jump-wrap" ref={jumpWrap}>
            <button
              class={'btn ghost sm v-count-btn' + (jumperOpen ? ' on' : '')}
              onClick={() => setJumperOpen(o => !o)}
              title="الانتقال السريع بين الصفحات والعلامات"
            >
              <span class="v-count num">
                {mode === 'spread' && rightIdx !== null
                  ? `PDF ${AR(leftIdx + 1)}–${AR(rightIdx + 1)}`
                  : `PDF ${AR(idx + 1)}`}
                {' '}
                <span class="faint">من {AR(n)}</span>
              </span>
              {curAnn.bookmarked && <span class="v-bm-dot" aria-label="معلمة">★</span>}
            </button>
            {jumperOpen && (
              <div class="v-jumper card" role="dialog" aria-label="فهرس الصفحات">
                <div class="v-jumper-head">
                  <div class="seg">
                    <button class={jumperTab === 'all' ? 'on' : ''} onClick={() => setJumperTab('all')}>الكل ({AR(n)})</button>
                    <button class={jumperTab === 'marked' ? 'on' : ''} onClick={() => setJumperTab('marked')}>المعلمة</button>
                  </div>
                  <button class="btn ghost icon sm" onClick={() => setJumperOpen(false)} aria-label="اقفل"><Icon name="close" size={14} /></button>
                </div>
                <div class="v-jumper-list">
                  {jumperItems.length ? jumperItems.map(m => (
                    <button
                      key={m.bp}
                      class={'v-jump-item' + (m.i === idx ? ' on' : '')}
                      onClick={() => jumpTo(m.i)}
                    >
                      <span class="num">PDF {AR(m.i + 1)}</span>
                      <small class="faint num">الكتاب ص {AR(m.bp)}</small>
                      <span class="spacer" />
                      {m.bookmarked && <span title="علامة مرجعية">⭐</span>}
                      {m.strokes > 0 && <span class="num" title="تحديدات">{AR(m.strokes)} ✎</span>}
                      {m.texts > 0 && <span class="num" title="نصوص">{AR(m.texts)} T</span>}
                      {m.stamps > 0 && <span class="num" title="أختام">{AR(m.stamps)} 🔖</span>}
                      {m.notes > 0 && <span class="num" title="ملصقات">{AR(m.notes)} 📌</span>}
                    </button>
                  )) : <p class="faint v-jump-empty">مفيش صفحات معلمة لسه — علّم أي صفحة بـ ⭐ أو الهايلايت.</p>}
                </div>
              </div>
            )}
          </div>
          <button class="btn ghost icon" onClick={() => go(1)} disabled={mode === 'spread' ? (rightIdx ?? leftIdx) >= n - 1 : idx >= n - 1} aria-label="الصفحة اللي بعد"><Icon name="chevron" size={18} /></button>
        </div>

        <span class="spacer" />

        <div class="v-group v-actions">
          <span class="v-wide">
          <button
            class={'btn sm ' + (transState?.manual ? 'filter-on' : 'ghost')}
            onClick={e => {
              if (transState?.manual) { setTransState(null); return; }
              const r = e.currentTarget.getBoundingClientRect();
              lookupText('', {
                x: r.left + r.width / 2,
                y: r.top,
                bottom: r.bottom,
                bookPage: activeBookPage,
                pagePt: [0.35, 0.12],
              }, true);
            }}
            title="ترجمة فورية لأي كلمة أو جملة (أو المس أي كلمة بالصفحة)"
            aria-label="ترجمة"
          >
            <Icon name="translate" size={15} />
            <span class="v-lbl">ترجمة</span>
          </button>
          <button
            class={'btn sm ' + (curAnn.bookmarked ? 'bm-on' : 'ghost')}
            onClick={() => toggleBookmark(activeBookPage)}
            title="علّم الصفحة دي (B)"
            aria-label="علامة مرجعية"
          >
            <Icon name="bookmark" size={15} />
          </button>
          </span>
          <ViewMenu>
          <button
            class={'vm-narrow btn sm vm-item ' + (transState?.manual ? 'filter-on' : 'ghost')}
            onClick={e => {
              if (transState?.manual) { setTransState(null); return; }
              const r = e.currentTarget.getBoundingClientRect();
              lookupText('', {
                x: r.left + r.width / 2,
                y: r.top,
                bottom: r.bottom,
                bookPage: activeBookPage,
                pagePt: [0.35, 0.12],
              }, true);
            }}
            title="ترجمة فورية لأي كلمة أو جملة (أو المس أي كلمة بالصفحة)"
            aria-label="ترجمة"
          >
            <Icon name="translate" size={15} />
            <span class="vm-t">ترجمة</span>
          </button>
          <button
            class={'vm-narrow btn sm vm-item ' + (curAnn.bookmarked ? 'bm-on' : 'ghost')}
            onClick={() => toggleBookmark(activeBookPage)}
            title="علّم الصفحة دي (B)"
            aria-label="علامة مرجعية"
          >
            <Icon name="bookmark" size={15} /><span class="vm-t">علامة مرجعية</span>
          </button>
            <div class="vm-zoom vm-narrow">
          <button class="btn ghost icon" onClick={() => setZoom(z => z - 0.15)} disabled={zoom <= 0.6} aria-label="تصغير">−</button>
          <button class="btn ghost sm num" onClick={() => setZoom(1)} title="ملاءمة عرض الصفحة">ملاءمة العرض · {AR(Math.round(zoom * 100))}%</button>
          <button class="btn ghost icon" onClick={() => setZoom(z => z + 0.15)} disabled={zoom >= 2.6} aria-label="تكبير">+</button>
            </div>
            <div class="vm-label">طريقة العرض</div>
            <div class="seg v-modes" role="group" aria-label="طريقة العرض">
              {MODES.map(([id, label, icon]) => (
                <button key={id} class={mode === id ? 'on' : ''} onClick={() => setMode(id)} title={`عرض: ${label}`}>
                  <Icon name={icon} size={15} /><span>{label}</span>
                </button>
              ))}
            </div>
          <button
            class={'btn sm vm-item ' + (filter !== 'none' ? 'filter-on' : 'ghost')}
            onClick={cycleFilter}
            title={FILTERS[filter].title}
          >
            <Icon name="sun" size={15} />
            <span class="vm-t">{FILTERS[filter].label}</span>
          </button>
          <button
            class={'btn sm vm-item ' + (guide ? 'filter-on' : 'ghost')}
            onClick={() => setUi({ pdfGuide: !guide })}
            title="مسطرة القراءة لتتبع السطور (G)"
            aria-label="مسطرة القراءة"
          >
            <Icon name="eyeLine" size={15} /><span class="vm-t">مسطرة القراءة</span>
          </button>
          <button
            class={'btn sm vm-item ' + (pencilOnly ? 'pencil-on' : 'ghost')}
            onClick={() => setUi({ pdfPencilOnly: !pencilOnly })}
            title="وضع قلم آبل: القلم يرسم والصباع يقلّب الصفحة براحته"
            aria-label="وضع قلم آبل"
          >
            <Icon name="stylus" size={15} />
            <span class="vm-t">{pencilOnly ? `قلم آبل · ${pencilInkLabel}` : 'قلم آبل'}</span>
          </button>
          {onCrop && (
            <button
              class={'btn sm vm-item ' + (crop ? 'seal' : 'ghost')}
              onClick={() => setCrop(c => !c)}
              title="اسحب على جزء من الصفحة عشان يتحط في النوتس"
            >
              <Icon name="crop" size={15} />
              <span class="vm-t">{crop ? 'اسحب…' : 'قص للنوتس'}</span>
            </button>
          )}
          <button
            class={'btn ghost vm-item' + (zen ? ' on' : '')}
            onClick={() => setZen(z => !z)}
            title={zen ? 'اطلع من ملء الشاشة (Esc)' : 'ملء الشاشة (F)'}
            aria-label="ملء الشاشة"
          >
            <Icon name={zen ? 'close' : 'expand'} size={15} /><span class="vm-t">{zen ? 'اطلع من ملء الشاشة' : 'ملء الشاشة'}</span>
          </button>
          </ViewMenu>
          <span class="v-wide">
          <button class="btn ghost icon v-zoom" onClick={() => setZoom(z => z - 0.15)} disabled={zoom <= 0.6} aria-label="تصغير">−</button>
          <button class="btn ghost sm v-zoom num v-zoom-pct" onClick={() => setZoom(1)} title="ملاءمة عرض الصفحة">{AR(Math.round(zoom * 100))}%</button>
          <button class="btn ghost icon v-zoom" onClick={() => setZoom(z => z + 0.15)} disabled={zoom >= 2.6} aria-label="تكبير">+</button>
          </span>
          {done
            ? <button class="btn ghost sm v-finish" onClick={e => onLastPage(e.currentTarget)} title="إلغاء تسجيل القراءة"><Icon name="close" size={15} /><span class="v-lbl">إلغاء تسجيل القراءة</span></button>
            : <button class="btn ghost sm v-finish" onClick={e => onLastPage(e.currentTarget)} title="علّم قراءة النهارده خلصانة"><Icon name="check" size={15} /><span class="v-lbl">خلصت</span></button>}
        </div>
      </div>

      <div class={'v-tools-bar' + (toolsOpen ? '' : ' collapsed')}>
        <button type="button" class="v-tools-toggle" onClick={() => setToolsOpen(o => !o)} aria-expanded={toolsOpen} aria-label="أدوات التعليم"><Icon name={toolsOpen ? 'close' : 'pen'} size={18} /></button>
        <div class="seg v-tools" role="group" aria-label="أدوات القراءة الأساسية">
          {TOOLS.filter(([id]) => CORE_TOOLS.has(id)).map(([id, label, icon, keyHint]) => (
            <button
              type="button"
              key={id}
              class={tool === id ? 'on' : ''}
              onClick={() => selectTool(id)}
              title={`${label} (${keyHint})`}
              aria-label={label}
              aria-pressed={tool === id}
            >
              <Icon name={icon} size={15} />
              <span class="v-tool-lbl">{label}</span>
            </button>
          ))}
        </div>
        <AdvancedToolsMenu tool={tool} onSelect={selectTool} />
        <span class="spacer" />
        <div class="v-group v-history">
          <button class="btn ghost icon sm" disabled={!canUndo} onClick={() => undoPage(activeBookPage)} title="تراجع (Ctrl+Z)" aria-label="تراجع">
            <Icon name="undo" size={15} />
          </button>
          <button class="btn ghost icon sm" disabled={!canRedo} onClick={() => redoPage(activeBookPage)} title="إعادة (Ctrl+Shift+Z)" aria-label="إعادة">
            <Icon name="redoStroke" size={15} />
          </button>
          <button
            class="btn ghost icon sm v-clear"
            disabled={!curAnn.strokes?.length && !curAnn.stamps?.length && !curAnn.texts?.length}
            onClick={() => clearPage(activeBookPage)}
            title="امسح رسومات وتحديدات الصفحة دي"
            aria-label="مسح الصفحة"
          >
            <Icon name="trash" size={15} />
          </button>
        </div>
      </div>

      <div class="v-prog"><i style={{ width: `${n ? ((idx + 1) / n) * 100 : 0}%` }} /></div>

      <div class="v-stage-wrap">
        {showFloatOpts && (
          <div class="v-float-opts card" role="toolbar" aria-label="خيارات الأداة">
            {showColorSize && (
              <>
                <div class="v-colors" role="group" aria-label="الألوان">
                  {Object.values(COLORS).map(c => (
                    <button
                      key={c.id}
                      class={'v-swatch' + (color === c.id ? ' on' : '')}
                      style={{ background: activeInkTool === 'highlight' ? c.hi : c.pen }}
                      onClick={() => setUi({ pdfColor: c.id })}
                      title={c.label}
                      aria-label={c.label}
                    />
                  ))}
                </div>
                <div class="seg v-sizes" role="group" aria-label="السُمك">
                  {Object.values(SIZES).map(s => (
                    <button
                      key={s.id}
                      class={size === s.id ? 'on' : ''}
                      onClick={() => setUi({ pdfSize: s.id })}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {showStraight && (
              <button
                class={'btn sm ' + (straight ? 'seal' : 'ghost')}
                onClick={() => setUi({ pdfStraight: !straight })}
                title="خط مستقيم — أو اثبت بسن القلم ثانية في نهاية الخط"
              >
                <Icon name="ruler" size={14} />
                <span>مستقيم</span>
              </button>
            )}
            {INK_TOOLS.has(activeInkTool) && (
              <button
                class={'btn sm ' + (quickTranslate ? 'filter-on' : 'ghost')}
                onClick={() => setUi({ pdfQuickTranslate: !quickTranslate })}
                title="ضغطة سريعة على أي كلمة تترجمها فوراً"
              >
                <Icon name="translate" size={14} />
                <span>ترجمة باللمس</span>
              </button>
            )}
            {tool === 'stamp' && (
              <div class="seg v-stamps" role="group" aria-label="أختام المذاكرة">
                {Object.values(STAMPS).map(st => (
                  <button
                    key={st.id}
                    class={stampKind === st.id ? 'on' : ''}
                    onClick={() => setUi({ pdfStamp: st.id })}
                  >
                    <span>{st.emoji}</span>
                    <span>{st.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div
          class={'v-stage mode-' + mode + ' filter-' + filter + (crop ? ' cropping' : '')}
          ref={stage}
          onScroll={handleScroll}
        >
        {doc && n > 0 && mode === 'single' && (
          <PageSurface
            {...surfaceProps}
            bookPage={pages[idx]}
            pageIdx={idx}
            active
            spreadCols={1}
            ann={getPageAnn(pages[idx])}
            visible
            onActivate={onPage}
          />
        )}

        {doc && n > 0 && mode === 'scroll' && (
          <div class="v-scroll-list">
            {pages.map((bp, i) => (
              <PageSurface
                key={bp}
                {...surfaceProps}
                bookPage={bp}
                pageIdx={i}
                active={i === idx}
                spreadCols={1}
                ann={getPageAnn(bp)}
                visible={visibleSet.has(i) || Math.abs(i - idx) <= 2}
                onActivate={pIdx => { if (pIdx !== idx) onPage(pIdx); }}
                registerRef={registerRef}
              />
            ))}
          </div>
        )}

        {doc && n > 0 && mode === 'spread' && (
          <div class="v-spread" dir="ltr">
            <PageSurface
              key={pages[leftIdx]}
              {...surfaceProps}
              bookPage={pages[leftIdx]}
              pageIdx={leftIdx}
              active={idx === leftIdx}
              spreadCols={rightIdx !== null ? 2 : 1}
              ann={getPageAnn(pages[leftIdx])}
              visible
              onActivate={pIdx => { if (pIdx !== idx) onPage(pIdx); }}
            />
            {rightIdx !== null && (
              <PageSurface
                key={pages[rightIdx]}
                {...surfaceProps}
                bookPage={pages[rightIdx]}
                pageIdx={rightIdx}
                active={idx === rightIdx}
                spreadCols={2}
                ann={getPageAnn(pages[rightIdx])}
                visible
                onActivate={pIdx => { if (pIdx !== idx) onPage(pIdx); }}
              />
            )}
          </div>
        )}

        {!doc && !err && <div class="v-msg">بيفتح المجلد…</div>}
        {err && <div class="v-msg">{err}</div>}
        </div>
      </div>

      {atLastPage && (
        <div class="v-end">
          {done
            ? <><span>✓ القراءة متسجلة</span><button class="btn ghost sm" onClick={e => onLastPage(e.currentTarget)}>إلغاء تسجيل القراءة</button></>
            : <><span>آخر صفحة النهارده 👏</span><button class="btn seal sm" onClick={e => onLastPage(e.currentTarget)}>خلصت القراءة</button></>}
        </div>
      )}

      {hoverPill && !selBar && !transState && (
        <button
          type="button"
          class="v-hover-pill"
          dir="ltr"
          style={{
            left: Math.max(10, Math.min((window.innerWidth || 1000) - 160, hoverPill.anchor.x - 20)) + 'px',
            top: Math.max(58, hoverPill.anchor.y - 30) + 'px',
          }}
          onPointerEnter={() => clearTimeout(hoverTimer.current)}
          onPointerLeave={() => { hoverTimer.current = setTimeout(() => setHoverPill(null), 180); }}
          onPointerDown={e => e.stopPropagation()}
          onClick={() => {
            const cur = hoverPill;
            setHoverPill(null);
            lookupText(cur.word, cur.anchor, false);
          }}
          title={`ترجمة "${hoverPill.word}"`}
        >
          <Icon name="translate" size={13} />
          <span>{hoverPill.word}</span>
        </button>
      )}

      {selBar && !transState && (
        <div
          class="v-sel-bar card"
          dir="rtl"
          style={{
            left: Math.max(10, Math.min((window.innerWidth || 1000) - 340, selBar.anchor.x - 155)) + 'px',
            top: Math.max(58, selBar.anchor.y - 44) + 'px',
          }}
          onPointerDown={e => e.stopPropagation()}
        >
          <button
            type="button"
            class="btn seal sm"
            onClick={() => {
              const cur = selBar;
              setSelBar(null);
              lookupText(cur.text, cur.anchor, false);
            }}
          >
            <Icon name="translate" size={14} />
            <span>ترجم</span>
          </button>
          <button
            type="button"
            class="btn ghost sm"
            onClick={async () => {
              try {
                await navigator.clipboard?.writeText(selBar.text);
                toast('📋', 'اتنسخ النص المحدد');
              } catch { /* ignore */ }
              setSelBar(null);
            }}
          >
            <Icon name="copy" size={13} />
            <span>نسخ</span>
          </button>
          {selBar.boxes?.length > 0 && (
            <>
              <span class="v-sel-sep" aria-hidden="true" />
              <div class="v-sel-colors" role="group" aria-label="هايلايت بلون">
                {Object.values(COLORS).map(c => (
                  <button
                    key={c.id}
                    type="button"
                    class={'v-swatch sm' + (color === c.id ? ' on' : '')}
                    style={{ background: c.hi }}
                    title={`هايلايت ${c.label}`}
                    aria-label={`هايلايت ${c.label}`}
                    onClick={() => {
                      commitStroke(selBar.anchor.bookPage, {
                        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
                        type: 'highlight',
                        color: c.id,
                        size: SIZES[size]?.k || 1.15,
                        boxes: selBar.boxes,
                      });
                      setUi({ pdfColor: c.id });
                      window.getSelection()?.removeAllRanges();
                      setSelBar(null);
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                class="btn ghost icon sm"
                title="تسطير النص المحدد"
                aria-label="تسطير"
                onClick={() => {
                  commitStroke(selBar.anchor.bookPage, {
                    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
                    type: 'underline',
                    color,
                    size: SIZES[size]?.k || 1.15,
                    boxes: selBar.boxes,
                  });
                  window.getSelection()?.removeAllRanges();
                  setSelBar(null);
                }}
              >
                <Icon name="underline" size={14} />
              </button>
            </>
          )}
        </div>
      )}

      <TranslationPopover
        state={transState}
        onClose={() => setTransState(null)}
        onQuery={lookupText}
        onAddToNote={onAddToNote}
        onPlaceOnPage={txt => {
          const targetPage = transState?.anchor?.bookPage ?? activeBookPage;
          const [nx, ny] = transState?.anchor?.pagePt || [0.35, 0.12];
          const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
          addTextBox(targetPage, {
            id,
            x: nx,
            y: ny,
            text: txt,
            color: color || 'seal',
            size: 'sm',
            boxed: true,
          });
          setTransState(null);
          toast('📌', 'اتحطت الترجمة جنب الكلمة', 'تقدر تسحبها أو تعدلها في أي وقت');
        }}
      />
    </div>
  );
}

/** Text of several volume pages (for the quiz), trimmed to ~12k chars spread evenly across pages. */
export async function pagesText(pdf, pages, budget = 12000) {
  const doc = await getDoc(fileUrl(pdf));
  const per = Math.floor(budget / Math.max(1, pages.length));
  const out = [];
  for (const n of pages) {
    const tc = await (await doc.getPage(n)).getTextContent();
    out.push(tc.items.map(i => i.str).join(' ').replace(/\s+/g, ' ').slice(0, per));
  }
  return out.join('\n');
}
