// Normalized (0..1) PDF page annotations: colors, sizes, geometry helpers, hit testing, and 2D canvas rendering.

export const COLORS = {
  gold: { id: 'gold', label: 'أصفر', pen: '#c98a14', hi: '#facc15' },
  moss: { id: 'moss', label: 'أخضر', pen: '#3f7d4c', hi: '#4ade80' },
  seal: { id: 'seal', label: 'أحمر', pen: '#c83e2b', hi: '#fb7185' },
  sky: { id: 'sky', label: 'أزرق', pen: '#2563eb', hi: '#38bdf8' },
  ink: { id: 'ink', label: 'حبر', pen: '#22201d', hi: '#a8a29e' },
};

export const SIZES = {
  sm: { id: 'sm', label: 'رفيع', k: 0.75 },
  md: { id: 'md', label: 'متوسط', k: 1.15 },
  lg: { id: 'lg', label: 'عريض', k: 1.75 },
};

export const STAMPS = {
  important: { id: 'important', emoji: '🔥', label: 'مهم جداً', color: '#c83e2b' },
  question: { id: 'question', emoji: '❓', label: 'سؤال', color: '#c98a14' },
  idea: { id: 'idea', emoji: '💡', label: 'فكرة', color: '#2563eb' },
  trap: { id: 'trap', emoji: '⚠️', label: 'فخ', color: '#b0452c' },
  done: { id: 'done', emoji: '✅', label: 'مفهوم', color: '#3f7d4c' },
};

export const pageKey = (pdf, bookPage) => `${pdf || 'vol'}:${bookPage}`;

const clamp01 = v => Math.max(0, Math.min(1, Number(v) || 0));

export function roundPt(pt) {
  const x = Math.round(clamp01(pt[0]) * 10000) / 10000;
  const y = Math.round(clamp01(pt[1]) * 10000) / 10000;
  if (pt.length > 2 && pt[2] != null && Number.isFinite(Number(pt[2]))) {
    return [x, y, Math.round(clamp01(pt[2]) * 100) / 100];
  }
  return [x, y];
}

export function simplifyPoints(pts, minDist = 0.0025) {
  if (!Array.isArray(pts) || pts.length <= 2) return pts ? pts.map(roundPt) : [];
  const out = [roundPt(pts[0])];
  let prev = out[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = roundPt(pts[i]);
    if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= minDist) {
      out.push(p);
      prev = p;
    }
  }
  out.push(roundPt(pts[pts.length - 1]));
  return out;
}

export function snapLine(start, end) {
  const [x0, y0] = start;
  const [x1, y1, p] = end;
  const out = Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? [x1, y0] : [x0, y1];
  if (p != null) out.push(p);
  return out;
}

export function detectHoldShape(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return { type: null, pts: pts || [] };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let pathLen = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (i > 0) pathLen += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
  }
  const w = maxX - minX, h = maxY - minY;
  const diag = Math.hypot(w, h);
  const first = pts[0], last = pts[pts.length - 1];
  const closeDist = Math.hypot(last[0] - first[0], last[1] - first[1]);
  if (closeDist < Math.max(0.06, 0.28 * diag) && w > 0.035 && h > 0.025 && pathLen > 1.5 * diag) {
    return { type: 'rect', pts: [roundPt([minX, minY]), roundPt([maxX, maxY])] };
  }
  return { type: 'line', pts: [roundPt(first), roundPt(last)] };
}

export function extractWordAt(str, offset) {
  if (typeof str !== 'string' || !str.length) return null;
  const idx = Math.max(0, Math.min(str.length - 1, Math.floor(offset || 0)));
  const isWordChar = ch => /[A-Za-z0-9_'-]/.test(ch);
  let start = idx;
  if (!isWordChar(str[start]) && start > 0 && isWordChar(str[start - 1])) start -= 1;
  if (!isWordChar(str[start])) return null;
  let end = start + 1;
  while (start > 0 && isWordChar(str[start - 1])) start--;
  while (end < str.length && isWordChar(str[end])) end++;
  while (start < end && (str[start] === "'" || str[start] === '-')) start++;
  while (end > start && (str[end - 1] === "'" || str[end - 1] === '-')) end--;
  const word = str.slice(start, end);
  if (!/[A-Za-z]/.test(word)) return null;
  return { word, start, end };
}

export function distToSeg(p, a, b) {
  const [px, py] = p, [ax, ay] = a, [bx, by] = b;
  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function hitStroke(stroke, pt, radius = 0.018) {
  if (Array.isArray(stroke?.boxes) && stroke.boxes.length) {
    if (stroke.type === 'underline') {
      return stroke.boxes.some(([bx, by, bw, bh]) => distToSeg(pt, [bx, by + bh], [bx + bw, by + bh]) <= radius);
    }
    return stroke.boxes.some(([bx, by, bw, bh]) => (
      pt[0] >= bx - radius && pt[0] <= bx + bw + radius
      && pt[1] >= by - radius && pt[1] <= by + bh + radius
    ));
  }
  const pts = stroke?.pts;
  if (!pts || !pts.length) return false;
  if (stroke.type === 'rect') {
    const a = pts[0], b = pts[pts.length - 1];
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
    const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const edges = [
      [[x0, y0], [x1, y0]],
      [[x1, y0], [x1, y1]],
      [[x1, y1], [x0, y1]],
      [[x0, y1], [x0, y0]],
    ];
    return edges.some(([ea, eb]) => distToSeg(pt, ea, eb) <= radius);
  }
  if (pts.length === 1) return Math.hypot(pt[0] - pts[0][0], pt[1] - pts[0][1]) <= radius;
  for (let i = 0; i < pts.length - 1; i++) {
    if (distToSeg(pt, pts[i], pts[i + 1]) <= radius) return true;
  }
  return false;
}

function resolveColor(stroke) {
  const c = COLORS[stroke?.color];
  if (stroke?.type === 'highlight') return c?.hi || stroke?.color || COLORS.gold.hi;
  return c?.pen || stroke?.color || COLORS.ink.pen;
}

function resolveSize(stroke) {
  if (typeof stroke?.size === 'number' && Number.isFinite(stroke.size)) return stroke.size;
  return SIZES[stroke?.size]?.k || 1.15;
}

export function drawStroke(ctx, stroke, w, h) {
  const pts = stroke?.pts;
  const boxes = stroke?.boxes;
  if (!ctx || !w || !h || ((!pts || !pts.length) && (!boxes || !boxes.length))) return;
  const color = resolveColor(stroke);
  const sizeK = resolveSize(stroke);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  if (stroke.type === 'highlight') {
    if (Array.isArray(boxes) && boxes.length) {
      ctx.globalAlpha = 0.35;
      for (const [bx, by, bw, bh] of boxes) {
        const padY = Math.max(1, bh * h * 0.06);
        ctx.fillRect(bx * w, by * h - padY, bw * w, bh * h + padY * 2);
      }
      ctx.restore();
      return;
    }
    const lw = Math.max(10, 0.022 * sizeK * w);
    ctx.globalAlpha = 0.35;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw;
    if (pts.length === 1) {
      const [x, y] = [pts[0][0] * w, pts[0][1] * h];
      ctx.fillRect(x - lw / 2, y - lw / 2, lw, lw);
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (stroke.type === 'rect') {
    const a = pts[0], b = pts[pts.length - 1];
    const x = Math.min(a[0], b[0]) * w;
    const y = Math.min(a[1], b[1]) * h;
    const rw = Math.abs(b[0] - a[0]) * w;
    const rh = Math.abs(b[1] - a[1]) * h;
    ctx.globalAlpha = 0.08;
    ctx.fillRect(x, y, rw, rh);
    ctx.globalAlpha = 0.9;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.5, 0.0034 * sizeK * w);
    ctx.strokeRect(x, y, rw, rh);
    ctx.restore();
    return;
  }

  if (stroke.type === 'arrow') {
    const a = pts[0], b = pts[pts.length - 1];
    const x0 = a[0] * w, y0 = a[1] * h, x1 = b[0] * w, y1 = b[1] * h;
    const lw = Math.max(1.8, 0.0038 * sizeK * w);
    ctx.globalAlpha = 0.92;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len > 2) {
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const head = Math.max(10, lw * 4.2);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(ang - Math.PI / 6), y1 - head * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(x1 - head * Math.cos(ang + Math.PI / 6), y1 - head * Math.sin(ang + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (stroke.type === 'underline') {
    ctx.globalAlpha = 0.92;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, 0.0032 * sizeK * w);
    if (Array.isArray(boxes) && boxes.length) {
      ctx.beginPath();
      for (const [bx, by, bw, bh] of boxes) {
        const y = (by + bh) * h;
        ctx.moveTo(bx * w, y);
        ctx.lineTo((bx + bw) * w, y);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }
    const a = pts[0], b = pts[pts.length - 1];
    ctx.beginPath();
    ctx.moveTo(a[0] * w, a[1] * h);
    ctx.lineTo(b[0] * w, b[1] * h);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Default: pen (supports optional per-point pressure [x, y, p] from Apple Pencil)
  const lw = Math.max(1.5, 0.0038 * sizeK * w);
  ctx.globalAlpha = 0.94;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;

  let minP = 1, maxP = 0, hasP = false;
  for (const pt of pts) {
    if (pt.length > 2 && pt[2] != null) {
      hasP = true;
      if (pt[2] < minP) minP = pt[2];
      if (pt[2] > maxP) maxP = pt[2];
    }
  }

  if (pts.length === 1) {
    const p = pts[0][2] != null ? (0.55 + 0.9 * pts[0][2]) : 1;
    ctx.beginPath();
    ctx.arc(pts[0][0] * w, pts[0][1] * h, (lw * p) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (hasP && (maxP - minP > 0.03 || stroke.pressure)) {
    let prevMidX = pts[0][0] * w;
    let prevMidY = pts[0][1] * h;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i][2] != null ? pts[i][2] : 0.5;
      ctx.lineWidth = Math.max(1, lw * (0.55 + 0.9 * p));
      ctx.beginPath();
      ctx.moveTo(prevMidX, prevMidY);
      if (i < pts.length - 1) {
        const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
        const my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
        ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
        prevMidX = mx;
        prevMidY = my;
      } else {
        ctx.lineTo(pts[i][0] * w, pts[i][1] * h);
      }
      ctx.stroke();
    }
  } else if (pts.length === 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
    ctx.lineTo(pts[1][0] * w, pts[1][1] * h);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
      const my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
      ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0] * w, last[1] * h);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLaserTrail(ctx, trail, w, h, now = performance.now()) {
  if (!ctx || !Array.isArray(trail) || trail.length < 2 || !w || !h) return;
  const TTL = 1100;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1], b = trail[i];
    const age = now - b.t;
    if (age >= TTL || age < 0) continue;
    const alpha = Math.max(0, 1 - age / TTL);
    ctx.strokeStyle = '#ef4444';
    ctx.globalAlpha = alpha * 0.72;
    ctx.lineWidth = Math.max(4, 0.0085 * w * alpha);
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * 0.92;
    ctx.lineWidth = Math.max(1.4, 0.003 * w * alpha);
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAllStrokes(ctx, strokes, activeStroke, w, h, laserTrail) {
  if (!ctx || !w || !h) return;
  ctx.clearRect(0, 0, w, h);
  if (Array.isArray(strokes)) {
    for (const s of strokes) drawStroke(ctx, s, w, h);
  }
  if (activeStroke) drawStroke(ctx, activeStroke, w, h);
  if (laserTrail?.length) drawLaserTrail(ctx, laserTrail, w, h);
}
