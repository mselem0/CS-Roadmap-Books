// Public API: runCpp(source, { stdin, trace, maxSteps, entry })
import { Interp } from './interp.js';
import { CppError, AR } from './values.js';

const isNodeLike = (cls) => cls && cls.fields.some((f) => f.name === 'next' || f.name === 'left' || f.name === 'right');

function fromJS(I, v, t) {
  switch (t.n) {
    case 'int': case 'unsigned': case 'long long': case 'unsigned long long': case 'char': case 'double': case 'float': case 'bool': {
      if (typeof v === 'string') return I.castTo({ ty: 'int', v: v.charCodeAt(0) }, t);
      if (typeof v === 'boolean') return I.castTo({ ty: 'int', v: v ? 1 : 0 }, t);
      if (typeof v === 'bigint') return I.castTo({ ty: 'long long', v }, t);
      return I.castTo({ ty: Number.isInteger(v) ? 'int' : 'double', v }, t);
    }
    case 'string': return { k: 'str', s: String(v) };
    case 'vector': case 'deque': case 'array': case 'stack': case 'queue': {
      const o = I.newObj(t.n === 'array' ? { n: 'vector', a: t.a } : t);
      const et = t.a[0];
      for (const x of v) o.items.push(fromJS(I, x, et));
      return o;
    }
    case 'set': { const o = I.newObj(t); for (const x of v) I.setInsert(o, fromJS(I, x, t.a[0])); return o; }
    case 'map': { const o = I.newObj(t); for (const [k, x] of Array.isArray(v) ? v : Object.entries(v)) I.mapPut(o, fromJS(I, k, t.a[0]), fromJS(I, x, t.a[1])); return o; }
    case 'pair': return I.mkPair(fromJS(I, v[0], t.a[0]), fromJS(I, v[1], t.a[1]), t);
    case 'ptr': {
      const target = t.a[0];
      if (v === null || v === undefined) return { k: 'ptr', t: null };
      if (target.n === 'user') {
        const cls = I.classes.get(target.cls);
        if (cls.fields.some((f) => f.name === 'next')) {
          let head = null, tail = null;
          for (const x of v) {
            const node = I.rawObj(cls);
            node.f.val = fromJS(I, x, cls.fields.find((f) => f.name === 'val').ty);
            if (tail) tail.f.next = { k: 'ptr', t: node }; else head = node;
            tail = node;
          }
          return head ? { k: 'ptr', t: head } : { k: 'ptr', t: null };
        }
        if (cls.fields.some((f) => f.name === 'left')) {
          if (!v.length || v[0] === null) return { k: 'ptr', t: null };
          const mk = (x) => { const n = I.rawObj(cls); n.f.val = fromJS(I, x, cls.fields.find((f) => f.name === 'val').ty); return n; };
          const root = mk(v[0]);
          const q = [root];
          let i = 1;
          while (q.length && i < v.length) {
            const cur = q.shift();
            if (i < v.length && v[i] !== null) { const l = mk(v[i]); cur.f.left = { k: 'ptr', t: l }; q.push(l); }
            i++;
            if (i < v.length && v[i] !== null) { const r = mk(v[i]); cur.f.right = { k: 'ptr', t: r }; q.push(r); }
            i++;
          }
          return { k: 'ptr', t: root };
        }
      }
      I.unsupported('تحويل المعامل إلى مؤشر', 'pointer argument');
      break;
    }
    default: I.unsupported('نوع المعامل ' + t.n, 'argument type ' + t.n);
  }
  return null;
}

export function toJS(I, v) {
  if (v === undefined || v.k === 'void') return null;
  if (v.ty !== undefined) {
    if (v.ty === 'bool') return !!v.v;
    if (v.ty === 'char') return String.fromCharCode(Number(v.v) & 255);
    if (typeof v.v === 'bigint') return v.v >= -9007199254740991n && v.v <= 9007199254740991n ? Number(v.v) : v.v.toString();
    return v.v;
  }
  if (v.k === 'str') return v.s;
  if (v.k === 'ptr') {
    if (!v.t) return null;
    const o = v.t;
    if (o.k === 'obj' && o.kind === 'struct') {
      const cls = I.classes.get(o.cls);
      if (cls.fields.some((f) => f.name === 'next')) {
        const out = [];
        const seen = new Set();
        for (let p = o; p && !seen.has(p); p = p.f.next.t) { seen.add(p); out.push(toJS(I, p.f.val)); if (!p.f.next.t) break; }
        return out;
      }
      if (cls.fields.some((f) => f.name === 'left')) {
        const out = [];
        const q = [o];
        while (q.length) {
          const n = q.shift();
          if (n === null) { out.push(null); continue; }
          out.push(toJS(I, n.f.val));
          q.push(n.f.left.t || null, n.f.right.t || null);
        }
        while (out.length && out[out.length - 1] === null) out.pop();
        return out;
      }
    }
    return toJS(I, o.get ? o.get() : o);
  }
  if (v.k === 'obj') {
    if (v.kind === 'pair') return [toJS(I, v.f.first), toJS(I, v.f.second)];
    if (v.kind === 'map') return v.items.map((p) => [toJS(I, p.f.first), toJS(I, p.f.second)]);
    if (v.kind === 'struct') { const out = {}; for (const k in v.f) out[k] = toJS(I, v.f[k]); return out; }
    if (v.items) return v.items.map((x) => toJS(I, x));
  }
  return null;
}

export function runCpp(source, opts = {}) {
  const { stdin = '', trace = false, maxSteps = 20000, entry = null } = opts;
  const I = new Interp(source, { stdin, trace, maxSteps });
  const res = { ok: true, stdout: '', error: null, truncated: false, stepCount: 0 };
  if (trace) res.steps = I.steps;
  try {
    I.load();
    if (entry) {
      let defs, thisObj = null;
      if (entry.className || I.classes.has('Solution')) {
        const cls = I.classes.get(entry.className || 'Solution');
        if (cls && cls.methods.has(entry.fn)) { defs = cls.methods.get(entry.fn); thisObj = I.constructClass(cls, []); }
      }
      if (!defs) defs = I.fns.get(entry.fn);
      if (!defs) I.fail('runtime', 'Function not found: ' + entry.fn, 'الدالة ' + entry.fn + ' غير موجودة');
      const cands = defs.filter((d) => d.params.length === (entry.args || []).length);
      const def = cands[0] || defs[0];
      const args = (entry.args || []).map((a, i) => (def.params[i].ref ? new (I.constructor.Var || Object)() : null) || null);
      void args;
      const vals = (entry.args || []).map((a, i) => {
        const p = def.params[i];
        const val = fromJS(I, a, p.ty);
        return p.ref ? { get: () => val, set: () => {}, __v: val } : val;
      });
      const r = I.callFunction(def, vals.map((x) => (x && x.__v ? makeVar(x.__v) : x)), thisObj, null);
      res.result = toJS(I, r);
      if (res.result === null && def.ret && def.ret.n === 'ptr' && def.ret.a[0].n === 'user' && isNodeLike(I.classes.get(def.ret.a[0].cls))) res.result = [];
      res.argsAfter = vals.map((x) => (x && x.__v ? toJS(I, x.__v) : null));
      void res.argsAfter;
    } else I.runMain();
  } catch (e) {
    res.ok = false;
    if (e instanceof CppError) {
      if (e.exit) res.ok = true;
      else res.error = { message_ar: e.message_ar, message_en: e.message_en, line: e.line, kind: e.kind };
    } else if (e instanceof RangeError && /call stack/i.test(e.message)) {
      res.error = { message_ar: AR.stack, message_en: 'Stack overflow (recursion too deep)', line: I.curLine, kind: 'runtime' };
    } else {
      res.error = { message_ar: 'خطأ داخلي في المفسّر: ' + e.message, message_en: 'Internal interpreter error: ' + e.message, line: I.curLine, kind: 'runtime' };
    }
  }
  res.stdout = I.out;
  res.truncated = I.truncated;
  res.stepCount = I.stepCount;
  return res;
}

function makeVar(v) { return { v, get() { return this.v; }, set(x) { this.v = x; } }; }
