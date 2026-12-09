// Structural, immutable trace snapshots (reachable heap only).
import { chr } from './values.js';

export function typeStr(t) {
  if (!t) return '?';
  switch (t.n) {
    case 'ptr': return typeStr(t.a[0]) + '*';
    case 'user': return t.cls;
    case 'array': return typeStr(t.a[0]) + '[]';
    case 'priority_queue': return 'priority_queue<' + typeStr(t.a[0]) + '>';
    case 'auto': return 'auto';
    default: return t.a && t.a.length ? t.n + '<' + t.a.filter((x) => x.n !== 'cmpfn').map(typeStr).join(', ') + '>' : t.n;
  }
}
const MAXITEMS = 1000;

function primRef(v) {
  switch (v.ty) {
    case 'bool': return { t: 'prim', v: !!v.v, type: 'bool' };
    case 'char': return { t: 'prim', v: chr(v.v), type: 'char' };
    default: {
      let x = v.v;
      if (typeof x === 'bigint') x = x >= -9007199254740991n && x <= 9007199254740991n ? Number(x) : x.toString();
      else if (typeof x === 'number' && !Number.isFinite(x)) x = String(x);
      return { t: 'prim', v: x, type: v.ty };
    }
  }
}

export function takeSnapshot(I, event, line, ret, error) {
  const heap = {}, queue = [];
  const R = (v) => {
    if (v === undefined || v === null) return { t: 'null' };
    if (v.ty !== undefined) return primRef(v);
    switch (v.k) {
      case 'str': return { t: 'prim', v: v.s, type: 'string' };
      case 'ptr': {
        if (!v.t) return { t: 'null' };
        if (v.t.k === 'obj') return R(v.t);
        let cur;
        try { cur = v.t.get(); } catch (_) { cur = undefined; }
        return { t: 'prim', v: '→ ' + (cur && cur.ty !== undefined ? String(primRef(cur).v) : cur && cur.k === 'str' ? cur.s : '?'), type: 'pointer' };
      }
      case 'obj':
        if (!(v.id in heap)) { heap[v.id] = null; queue.push(v); }
        return { t: 'ref', id: v.id };
      case 'fn': return { t: 'prim', v: '<function>', type: 'function' };
      case 'it': return { t: 'prim', v: 'iterator #' + (v.c ? I.itIdx(v) : v.i), type: 'iterator' };
      default: return { t: 'null' };
    }
  };
  const stack = I.frames.map((f) => {
    const scopes = [];
    for (let s = f.scope; s; s = s.parent) { scopes.push(s); if (s.root) break; }
    const locals = {};
    for (let i = scopes.length - 1; i >= 0; i--) {
      for (const [name, lv] of scopes[i].vars) {
        if (name.startsWith('$')) continue;
        let val;
        try { val = lv.get(); } catch (_) { continue; }
        locals[name] = R(val);
      }
    }
    if (f.thisObj) locals.this = R(f.thisObj);
    return { fn: f.fn, line: f.line, locals };
  });
  while (queue.length) {
    const o = queue.pop();
    const items = (arr) => arr.slice(0, MAXITEMS).map(R);
    const h = { kind: o.kind, type: typeStr(o.T) };
    switch (o.kind) {
      case 'vector': case 'array': case 'deque': case 'stack': case 'queue': case 'pq':
        h.items = items(o.items); if (o.items.length > MAXITEMS) h.n = o.items.length; break;
      case 'set': h.entries = o.items.slice(0, MAXITEMS).map((x) => [R(x), null]); break;
      case 'map': h.entries = o.items.slice(0, MAXITEMS).map((p) => [R(p.f.first), R(p.f.second)]); break;
      case 'pair': h.kind = 'struct'; h.cls = 'pair'; h.fields = { first: R(o.f.first), second: R(o.f.second) }; break;
      case 'struct': h.kind = o.isClass ? 'object' : 'struct'; h.cls = o.cls; h.fields = {}; for (const k in o.f) h.fields[k] = R(o.f[k]); break;
      case 'cell': h.kind = 'struct'; h.cls = typeStr(o.T); h.fields = { value: R(o.v) }; break;
      default: break;
    }
    heap[o.id] = h;
  }
  const step = { line, event, stack, heap, stdout: I.out };
  if (ret !== undefined) step.ret = R(ret);
  if (error) step.error = error;
  return step;
}
