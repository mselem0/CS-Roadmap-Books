// STL containers, builtins, iostream/printf, iterators. Installed onto Interp.prototype.
import * as V from './values.js';
import { Var, FLv, PT, parseNumber } from './interp.js';

const { mkInt, mkBool, mkStr, mkSize, VOID, cast, AR } = V;

const mkIt = (c, i, rev) => ({ k: 'it', c, i, rev: !!rev });
const num = (v) => Number(v.v);
const ll = (n) => ({ ty: 'long long', v: BigInt(n) });
const dbl = (x) => ({ ty: 'double', v: x });

export function installLib(Interp) {
  const P = Interp.prototype;

  // ===================== calls =====================
  P.evalCall = function (n, hint) {
    const callee = n.c[0];
    const args = n.c[1] ? n.c[1].c : [];
    switch (callee.t) {
      case 'FieldExpression': return this.evalMethodCall(callee, args, n, hint);
      case 'Identifier': return this.callByName(callee.x, args, n, hint);
      case 'ScopedIdentifier': case 'ScopedNamespaceIdentifier': return this.callScoped(callee, args, n, hint);
      case 'TemplateFunction': return this.callTemplate(callee, args, n, hint);
      case 'PrimitiveType': case 'SizedTypeSpecifier': case 'TemplateType': case 'TypeIdentifier':
        return this.construct(this.typeFromNode(callee), args.map((a) => this.ev(a)));
      default: {
        const fv = this.ev(callee);
        return this.callValue(fv, args.map((a) => this.ev(a)));
      }
    }
  };
  P.callScoped = function (callee, args, n, hint) {
    const last = callee.c[callee.c.length - 1].x;
    const first = callee.c[0];
    if (first.t === 'TemplateType') {
      // numeric_limits<int>::max()
      const nm = first.c[0].x;
      if (nm === 'numeric_limits') {
        const t = this.typeFromNode(first.c[1].c[0]);
        return this.numLimit(t, last);
      }
    }
    if (first.t === 'NamespaceIdentifier' && this.classes.has(first.x)) {
      const cls = this.classes.get(first.x);
      if (cls.methods.has(last)) return this.callUser(cls.methods.get(last), args, this.frame.thisObj);
    }
    if (last === 'sync_with_stdio' || last === 'tie') return VOID;
    return this.callByName(last, args, n, hint);
  };
  P.numLimit = function (t, what) {
    const nm = t.n;
    const big = nm === 'long long' || nm === 'unsigned long long';
    const mk = (v) => ({ ty: nm, v });
    if (nm === 'double' || nm === 'float') return what === 'max' ? mk(Number.MAX_VALUE) : what === 'infinity' ? mk(Infinity) : what === 'epsilon' ? mk(Number.EPSILON) : mk(what === 'lowest' ? -Number.MAX_VALUE : 2.2250738585072014e-308);
    const bits = nm === 'char' ? 8 : big ? 64 : 32;
    const signed = nm !== 'unsigned' && nm !== 'unsigned long long';
    const maxB = signed ? (1n << BigInt(bits - 1)) - 1n : (1n << BigInt(bits)) - 1n;
    const minB = signed ? -(1n << BigInt(bits - 1)) : 0n;
    const v = what === 'max' ? maxB : minB;
    return mk(big ? v : Number(v));
  };
  P.callTemplate = function (callee, args, n, hint) {
    const name = callee.c[0].x;
    const targs = callee.c[1].c;
    if (['static_cast', 'const_cast', 'reinterpret_cast', 'dynamic_cast'].includes(name)) {
      const t = this.typeFromNode(targs[0]);
      return this.castTo(this.ev(args[0]), t);
    }
    if (name === 'get') {
      const v = this.ev(args[0]);
      const i = Number(parseNumber(targs[0].x).v);
      return v.f[i === 0 ? 'first' : 'second'];
    }
    if (['greater', 'less', 'greater_equal', 'less_equal', 'equal_to', 'plus', 'minus', 'multiplies'].includes(name)) return { k: 'fn', cmp: name };
    if (this.fns.has(name)) return this.callUser(this.fns.get(name), args, null);
    if (SPECIAL[name] || PURE[name] || ['max', 'min', 'make_pair', 'swap', 'sort', 'abs', 'accumulate'].includes(name)) return this.callByName(name, args, n, hint);
    const t = this.typeFromNode({ t: 'TemplateType', c: [callee.c[0], callee.c[1]], line: callee.line, x: callee.x });
    return this.construct(t, args.map((a) => this.ev(a)));
  };
  P.templFnValue = function (n) {
    const name = n.c[0].x;
    if (this.fns.has(name)) return { k: 'fn', def: this.fns.get(name) };
    if (name === 'greater' || name === 'less') return { k: 'fn', cmp: name };
    this.unsupported('القالب ' + n.x, 'template ' + n.x);
  };
  P.callByName = function (name, args, n, hint) {
    const lv = this.lookupLv(name);
    if (lv) {
      const v = lv.get();
      if (v.k === 'fn' || v.k === 'clsfn' || (v.k === 'obj' && v.kind === 'struct')) return this.callValue(v, args.map((a) => this.ev(a)));
    }
    const th = this.frame.thisObj;
    const clsName = (this.frame.def && this.frame.def.cls) || (th && th.cls);
    if (clsName) {
      const cls = this.classes.get(clsName);
      if (cls && cls.methods.has(name)) return this.callUser(cls.methods.get(name), args, th);
    }
    if (this.fns.has(name)) return this.callUser(this.fns.get(name), args, null);
    if (SPECIAL[name]) return SPECIAL[name].call(this, args, n, hint);
    if (PURE[name]) return PURE[name].apply(this, args.map((a) => this.ev(a)));
    if (this.classes.has(name)) return this.constructClass(this.classes.get(name), args.map((a) => this.ev(a)));
    if (this.typedefs.has(name) || name === 'string' || ['vector', 'pair', 'map', 'set', 'stack', 'queue', 'deque'].includes(name)) {
      return this.construct(this.typeByName(name, n), args.map((a) => this.ev(a)));
    }
    this.fail('unsupported', 'Unsupported function ' + name, `الدالة ${name} غير معرّفة أو غير مدعومة`, n.line);
  };
  P.evalMethodCall = function (callee, args, n, hint) {
    const baseNode = callee.c[0];
    const name = callee.c[1].x;
    let lv = this.tryLv(baseNode);
    let rv = lv ? lv.get() : this.ev(baseNode);
    if (!lv) lv = new Var(rv);
    if (rv.k === 'ptr') {
      if (!rv.t) this.fail('runtime', 'Null pointer dereference', AR.nullp, n.line);
      rv = rv.t;
      lv = new Var(rv);
    } else if (rv.k === 'it') { rv = this.itDeref(rv); lv = new Var(rv); }
    if (rv.k === 'stream') return this.streamMethod(rv, name, args);
    if (rv.k === 'str') return this.strMethod(lv, rv, name, args, n);
    if (rv.k === 'obj') {
      switch (rv.kind) {
        case 'struct': {
          const defs = this.classes.get(rv.cls).methods.get(name);
          if (!defs) this.fail('runtime', `No member function '${name}'`, `لا توجد دالة عضو باسم ${name} في ${rv.cls}`, n.line);
          return this.callUser(defs, args, rv);
        }
        case 'vector': case 'deque': case 'array': return this.vecMethod(rv, name, args, n);
        case 'stack': case 'queue': return this.stackMethod(rv, name, args, n);
        case 'pq': return this.pqMethod(rv, name, args, n);
        case 'set': return this.setMethod(rv, name, args, n);
        case 'map': return this.mapMethod(rv, name, args, n);
        default: break;
      }
    }
    if (rv.k === 'fn' && name === 'operator()') return this.callValue(rv, args.map((a) => this.ev(a)));
    this.unsupported(`الدالة .${name}() على هذا النوع`, `method ${name}`);
  };
  P.callLv = function (n) {
    const c = n.c[0];
    if (c.t === 'FieldExpression') {
      const name = c.c[1].x;
      if (['back', 'front', 'at', 'top'].includes(name)) {
        const bl = this.tryLv(c.c[0]);
        let b = bl ? bl.get() : this.ev(c.c[0]);
        if (b.k === 'ptr' && b.t) b = b.t;
        const args = n.c[1].c;
        if (b.k === 'str') {
          const s = b.s;
          const i = name === 'front' ? 0 : name === 'at' ? num(this.ev(args[0])) : s.length - 1;
          if (i < 0 || i >= s.length) this.fail('runtime', 'string index out of range', AR.oob(i, s.length));
          return { get: () => ({ ty: 'char', v: bl.get().s.charCodeAt(i) & 255 }), set: (x) => { const t = bl.get().s; bl.set(mkStr(t.slice(0, i) + V.chr(x.v) + t.slice(i + 1))); } };
        }
        if (b.k === 'obj' && b.items && b.kind !== 'set' && b.kind !== 'map' && b.kind !== 'pq') {
          const len = b.items.length;
          let i;
          if (name === 'front') i = 0; else if (name === 'at') i = num(this.ev(args[0])); else i = len - 1;
          if (i < 0 || i >= len) this.fail('runtime', `${name}() on empty or out of range`, name === 'at' ? AR.oob(i, len) : `استدعاء ${name}() على حاوية فارغة`, n.line);
          return new FLv(b.items, i);
        }
        if (b.k === 'obj' && b.kind === 'map' && name === 'at') {
          const it = this.mapGet(b, this.ev(args[0]));
          if (!it) this.fail('runtime', 'map::at key not found', 'المفتاح غير موجود في map (at)');
          return new FLv(it.f, 'second');
        }
        if (b.k === 'obj' && b.kind === 'pq' && name === 'top') return new Var(b.items[0]);
      }
    }
    return new Var(this.ev(n));
  };

  // ===================== iterators =====================
  P.itIdx = function (it) { return it.item ? it.c.items.indexOf(it.item) : it.i; };
  P.itDeref = function (it) {
    if (it.sl) { const s = it.sl.get().s; return { ty: 'char', v: it.i < s.length ? s.charCodeAt(it.i) & 255 : 0 }; }
    if (!it.c) this.fail('runtime', 'Invalid iterator', 'مؤشر تكرار (iterator) غير صالح');
    if (it.item) return it.item;
    const items = it.c.items;
    if (it.i < 0 || it.i >= items.length) this.fail('runtime', 'Dereferencing end iterator', 'محاولة قراءة قيمة من iterator في نهاية الحاوية (end)');
    return items[it.i];
  };
  P.itLv = function (it) {
    if (it.sl) return new Var(this.itDeref(it));
    if (it.item) return new Var(it.item);
    this.itDeref(it);
    return new FLv(it.c.items, it.i);
  };
  P.itEq = function (a, b) { return a.c === b.c && this.itIdx(a) === this.itIdx(b) && !!a.rev === !!b.rev; };
  P.itBin = function (op, a, b) {
    if (a.k === 'it' && b.k === 'it') {
      switch (op) {
        case '==': return mkBool(this.itEq(a, b));
        case '!=': return mkBool(!this.itEq(a, b));
        case '-': return ll(a.rev ? this.itIdx(b) - this.itIdx(a) : this.itIdx(a) - this.itIdx(b));
        case '<': return mkBool(this.itIdx(a) < this.itIdx(b));
        case '>': return mkBool(this.itIdx(a) > this.itIdx(b));
        case '<=': return mkBool(this.itIdx(a) <= this.itIdx(b));
        case '>=': return mkBool(this.itIdx(a) >= this.itIdx(b));
      }
    }
    if (a.k === 'it' && b.ty !== undefined && (op === '+' || op === '-')) {
      const d = (op === '+' ? 1 : -1) * num(b) * (a.rev ? -1 : 1);
      return { ...a, i: this.itIdx(a) + d, item: undefined };
    }
    if (b.k === 'it' && a.ty !== undefined && op === '+') return { ...b, i: this.itIdx(b) + num(a) * (b.rev ? -1 : 1), item: undefined };
    this.unsupported('العملية ' + op + ' على iterator', 'iterator op ' + op);
  };
  P.itRange = function (a, b) {
    if (a.sl) { const s = a.sl.get().s; return Array.from(s.slice(a.i, b.i), (c) => ({ ty: 'char', v: c.charCodeAt(0) & 255 })); }
    const items = a.c.items;
    if (a.rev) return items.slice(b.i + 1, a.i + 1).reverse();
    return items.slice(this.itIdx(a), this.itIdx(b));
  };

  // ===================== ordered / hashed containers =====================
  P.okey = function (o, it) { return o.kind === 'map' ? it.f.first : it; };
  P.lessK = function (o, a, b) { return o.cmp ? this.truthy(this.callQuiet(o.cmp, [a, b])) : this.lessThan(a, b); };
  P.lowerIdx = function (o, key) {
    let lo = 0, hi = o.items.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.lessK(o, this.okey(o, o.items[m]), key)) lo = m + 1; else hi = m; }
    return lo;
  };
  P.upperIdx = function (o, key) {
    let lo = 0, hi = o.items.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (!this.lessK(o, key, this.okey(o, o.items[m]))) lo = m + 1; else hi = m; }
    return lo;
  };
  P.setGet = function (o, key) {
    if (!o.ord) return o.idx.get(this.keyStr(key));
    const i = this.lowerIdx(o, key);
    if (i < o.items.length && !this.lessK(o, key, this.okey(o, o.items[i]))) return o.items[i];
    return undefined;
  };
  P.mapGet = P.setGet;
  P.findIdx = function (o, key) {
    const it = this.setGet(o, key);
    if (!it) return -1;
    return o.ord ? this.lowerIdx(o, key) : o.items.indexOf(it);
  };
  P.addItem = function (o, key, item) {
    if (o.ord) o.items.splice(this.lowerIdx(o, key), 0, item);
    else { o.items.push(item); o.idx.set(this.keyStr(key), item); }
  };
  P.setInsert = function (o, key) {
    const ex = this.setGet(o, key);
    if (ex) return { item: ex, added: false };
    this.addItem(o, key, key);
    return { item: key, added: true };
  };
  P.mapPut = function (o, key, val, keepExisting) {
    const ex = this.setGet(o, key);
    if (ex) { if (!keepExisting) ex.f.second = val; return { item: ex, added: false }; }
    const p = this.mkPair(key, val, { n: 'pair', a: [o.T.a[0] || PT.auto, o.T.a[1] || PT.auto] });
    this.addItem(o, key, p);
    return { item: p, added: true };
  };
  P.eraseKey = function (o, key) {
    const ex = this.setGet(o, key);
    if (!ex) return 0;
    const i = o.ord ? this.lowerIdx(o, key) : o.items.indexOf(ex);
    o.items.splice(i, 1);
    if (!o.ord) o.idx.delete(this.keyStr(key));
    return 1;
  };
  P.mapIndexLv = function (o, key) {
    let it = this.setGet(o, key);
    if (!it) {
      const vt = o.T.a[1] || PT.int;
      it = this.mapPut(o, this.copyVal(key), this.defaultValue(vt)).item;
    }
    return new FLv(it.f, 'second');
  };
  P.pqLess = function (o, a, b) { return o.cmp ? this.truthy(this.callQuiet(o.cmp, [a, b])) : this.lessThan(a, b); };
  P.pqPush = function (o, v) {
    const a = o.items;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.pqLess(o, a[p], a[i])) { [a[p], a[i]] = [a[i], a[p]]; i = p; } else break;
    }
  };
  P.pqPop = function (o) {
    const a = o.items;
    const last = a.pop();
    if (!a.length) return;
    a[0] = last;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < a.length && this.pqLess(o, a[m], a[l])) m = l;
      if (r < a.length && this.pqLess(o, a[m], a[r])) m = r;
      if (m === i) break;
      [a[m], a[i]] = [a[i], a[m]]; i = m;
    }
  };
  P.constructContainer = function (t, args) {
    const o = this.newObj(t);
    const et = t.a[0] || PT.auto;
    const cv = (v) => this.conv(this.copyVal(v), et);
    const a0 = args[0];
    switch (o.kind) {
      case 'vector': case 'deque':
        if (!args.length) return o;
        if (a0.ty !== undefined) {
          const n = num(a0);
          if (n < 0) this.fail('runtime', 'vector length error', 'حجم المتجه سالب');
          for (let i = 0; i < n; i++) o.items.push(args.length > 1 ? cv(args[1]) : this.defaultValue(et));
          return o;
        }
        if (a0.k === 'obj' && a0.items) { o.items = a0.items.map(cv); return o; }
        if (a0.k === 'it') { o.items = this.itRange(a0, args[1]).map(cv); return o; }
        break;
      case 'stack': case 'queue':
        if (a0 && a0.k === 'obj' && a0.items) o.items = a0.items.map(cv);
        return o;
      case 'pq':
        for (const a of args) {
          if (a.k === 'fn' || a.k === 'clsfn' || a.k === 'obj' && a.kind === 'struct') o.cmp = a;
          else if (a.k === 'obj' && a.items) a.items.forEach((x) => this.pqPush(o, cv(x)));
          else if (a.k === 'it') this.itRange(a, args[1]).forEach((x) => this.pqPush(o, cv(x)));
        }
        return o;
      case 'set':
        for (const a of args) {
          if (a.k === 'fn' || a.k === 'clsfn') o.cmp = a;
          else if (a.k === 'obj' && a.items) a.items.forEach((x) => this.setInsert(o, cv(x)));
          else if (a.k === 'it') this.itRange(a, args[1]).forEach((x) => this.setInsert(o, cv(x)));
        }
        return o;
      case 'map':
        for (const a of args) {
          if (a.k === 'fn' || a.k === 'clsfn') o.cmp = a;
          else if (a.k === 'obj' && a.items) a.items.forEach((p) => this.mapPut(o, this.copyVal(p.f.first), this.copyVal(p.f.second)));
        }
        return o;
      case 'array': return this.defaultValue(t);
      default: break;
    }
    this.unsupported('إنشاء هذا النوع بهذه المعاملات', 'constructor args for ' + t.n);
  };

  // ===================== method tables =====================
  P.elemConv = function (o, v) { const et = o.T.a && o.T.a[0]; return et && et.n !== 'auto' ? this.conv(this.copyVal(v), et) : this.copyVal(v); };
  P.emplaceVal = function (o, vals) {
    const et = o.T.a && o.T.a[0];
    if (et && et.n !== 'auto' && (vals.length !== 1 || et.n === 'pair' || et.n === 'user')) return this.construct(et, vals);
    return this.elemConv(o, vals[0]);
  };
  P.emptyErr = function (what, n) { this.fail('runtime', `${what} on empty container`, `استدعاء ${what} على حاوية فارغة`, n && n.line); };

  P.vecMethod = function (o, name, args, n) {
    const A = (i, h) => this.ev(args[i], h);
    const et = o.T.a && o.T.a[0];
    const items = o.items;
    switch (name) {
      case 'size': return mkSize(items.length);
      case 'empty': return mkBool(!items.length);
      case 'push_back': items.push(this.elemConv(o, A(0, et))); return VOID;
      case 'emplace_back': items.push(this.emplaceVal(o, args.map((a) => this.ev(a)))); return VOID;
      case 'push_front': items.unshift(this.elemConv(o, A(0, et))); return VOID;
      case 'emplace_front': items.unshift(this.emplaceVal(o, args.map((a) => this.ev(a)))); return VOID;
      case 'pop_back': if (!items.length) this.emptyErr('pop_back', n); items.pop(); return VOID;
      case 'pop_front': if (!items.length) this.emptyErr('pop_front', n); items.shift(); return VOID;
      case 'back': if (!items.length) this.emptyErr('back()', n); return items[items.length - 1];
      case 'front': if (!items.length) this.emptyErr('front()', n); return items[0];
      case 'at': { const i = num(A(0)); if (i < 0 || i >= items.length) this.fail('runtime', 'vector::at out of range', AR.oob(i, items.length), n.line); return items[i]; }
      case 'clear': o.items = []; return VOID;
      case 'resize': {
        const m = num(A(0));
        const fill = args.length > 1 ? A(1) : null;
        if (m < items.length) items.length = m;
        else while (items.length < m) items.push(fill ? this.elemConv(o, fill) : this.defaultValue(et));
        return VOID;
      }
      case 'assign': {
        const a0 = A(0);
        if (a0.k === 'it') o.items = this.itRange(a0, A(1)).map((x) => this.elemConv(o, x));
        else { const m = num(a0); const v = A(1); o.items = []; for (let i = 0; i < m; i++) o.items.push(this.elemConv(o, v)); }
        return VOID;
      }
      case 'begin': case 'cbegin': return mkIt(o, 0);
      case 'end': case 'cend': return mkIt(o, items.length);
      case 'rbegin': case 'crbegin': return mkIt(o, items.length - 1, true);
      case 'rend': case 'crend': return mkIt(o, -1, true);
      case 'insert': case 'emplace': {
        const pos = A(0);
        const idx = this.itIdx(pos);
        if (args.length === 2) { items.splice(idx, 0, name === 'emplace' ? this.emplaceVal(o, [A(1, et)]) : this.elemConv(o, A(1, et))); return mkIt(o, idx); }
        const a1 = A(1), a2 = A(2);
        if (a1.k === 'it') items.splice(idx, 0, ...this.itRange(a1, a2).map((x) => this.elemConv(o, x)));
        else { const m = num(a1); const arr = []; for (let i = 0; i < m; i++) arr.push(this.elemConv(o, a2)); items.splice(idx, 0, ...arr); }
        return mkIt(o, idx);
      }
      case 'erase': {
        const a = A(0);
        const i = this.itIdx(a);
        if (args.length === 2) { const j = this.itIdx(A(1)); items.splice(i, j - i); return mkIt(o, i); }
        if (i < 0 || i >= items.length) this.fail('runtime', 'erase out of range', AR.oob(i, items.length), n.line);
        items.splice(i, 1);
        return mkIt(o, i);
      }
      case 'swap': { const b = A(0); const t = o.items; o.items = b.items; b.items = t; return VOID; }
      case 'reserve': case 'shrink_to_fit': return VOID;
      case 'capacity': return mkSize(items.length);
      case 'data': return { k: 'ptr', t: o };
      case 'max_size': return mkSize(2305843009213693951n);
      default: this.unsupported(`vector::${name}`, `vector::${name}`);
    }
  };
  P.stackMethod = function (o, name, args, n) {
    const items = o.items;
    const et = o.T.a && o.T.a[0];
    const isStack = o.kind === 'stack';
    switch (name) {
      case 'push': items.push(this.elemConv(o, this.ev(args[0], et))); return VOID;
      case 'emplace': items.push(this.emplaceVal(o, args.map((a) => this.ev(a)))); return VOID;
      case 'pop': if (!items.length) this.emptyErr('pop()', n); if (isStack) items.pop(); else items.shift(); return VOID;
      case 'top': if (!isStack) break; if (!items.length) this.emptyErr('top()', n); return items[items.length - 1];
      case 'front': if (isStack) break; if (!items.length) this.emptyErr('front()', n); return items[0];
      case 'back': if (isStack) break; if (!items.length) this.emptyErr('back()', n); return items[items.length - 1];
      case 'size': return mkSize(items.length);
      case 'empty': return mkBool(!items.length);
      case 'swap': { const b = this.ev(args[0]); const t = o.items; o.items = b.items; b.items = t; return VOID; }
      default: break;
    }
    this.unsupported(`${o.kind}::${name}`, `${o.kind}::${name}`);
  };
  P.pqMethod = function (o, name, args, n) {
    switch (name) {
      case 'push': this.pqPush(o, this.elemConv(o, this.ev(args[0], o.T.a[0]))); return VOID;
      case 'emplace': this.pqPush(o, this.emplaceVal(o, args.map((a) => this.ev(a)))); return VOID;
      case 'pop': if (!o.items.length) this.emptyErr('pop()', n); this.pqPop(o); return VOID;
      case 'top': if (!o.items.length) this.emptyErr('top()', n); return o.items[0];
      case 'size': return mkSize(o.items.length);
      case 'empty': return mkBool(!o.items.length);
      default: this.unsupported('priority_queue::' + name, 'priority_queue::' + name);
    }
  };
  P.setMethod = function (o, name, args, n) {
    const A = (i, h) => this.ev(args[i], h);
    const kt = o.T.a[0];
    const itOf = (i) => mkIt(o, i);
    switch (name) {
      case 'insert': case 'emplace': {
        const a0 = A(0, kt);
        if (a0.k === 'it') { this.itRange(a0, A(1)).forEach((x) => this.setInsert(o, this.elemConv(o, x))); return VOID; }
        if (a0.k === 'obj' && a0.T && a0.T.a && a0.T.a[0] && a0.T.a[0].n === 'auto' && kt && kt.n !== 'vector') { a0.items.forEach((x) => this.setInsert(o, this.elemConv(o, x))); return VOID; }
        const r = this.setInsert(o, this.elemConv(o, a0));
        const idx = o.ord ? this.lowerIdx(o, r.item) : o.items.indexOf(r.item);
        return this.mkPair(itOf(idx), mkBool(r.added));
      }
      case 'count': return mkSize(this.setGet(o, A(0)) ? 1 : 0);
      case 'contains': return mkBool(!!this.setGet(o, A(0)));
      case 'find': { const k = A(0); const i = this.findIdx(o, k); return i < 0 ? itOf(o.items.length) : { k: 'it', c: o, i, rev: false }; }
      case 'erase': {
        const a = A(0);
        if (a.k === 'it') {
          const i = this.itIdx(a);
          if (args.length === 2) { const j = this.itIdx(A(1)); for (const x of o.items.slice(i, j)) this.eraseKey(o, this.okey(o, x)); return itOf(i); }
          const x = o.items[i];
          if (x === undefined) this.fail('runtime', 'erase end()', 'محاولة حذف عنصر عند end()');
          this.eraseKey(o, this.okey(o, x));
          return itOf(i);
        }
        return mkSize(this.eraseKey(o, a));
      }
      case 'lower_bound': return itOf(this.lowerIdx(o, A(0)));
      case 'upper_bound': return itOf(this.upperIdx(o, A(0)));
      case 'size': return mkSize(o.items.length);
      case 'empty': return mkBool(!o.items.length);
      case 'clear': o.items = []; if (o.idx) o.idx = new Map(); return VOID;
      case 'begin': case 'cbegin': return itOf(0);
      case 'end': case 'cend': return itOf(o.items.length);
      case 'rbegin': return mkIt(o, o.items.length - 1, true);
      case 'rend': return mkIt(o, -1, true);
      case 'swap': { const b = A(0); [o.items, b.items] = [b.items, o.items]; [o.idx, b.idx] = [b.idx, o.idx]; return VOID; }
      default: this.unsupported('set::' + name, 'set::' + name);
    }
  };
  P.mapMethod = function (o, name, args, n) {
    const A = (i, h) => this.ev(args[i], h);
    const kt = o.T.a[0], vt = o.T.a[1];
    const itOf = (i) => mkIt(o, i);
    const pt = { n: 'pair', a: [kt || PT.auto, vt || PT.auto] };
    switch (name) {
      case 'at': { const it = this.setGet(o, A(0)); if (!it) this.fail('runtime', 'map::at key not found', 'المفتاح غير موجود في map (at)', n.line); return it.f.second; }
      case 'count': return mkSize(this.setGet(o, A(0)) ? 1 : 0);
      case 'contains': return mkBool(!!this.setGet(o, A(0)));
      case 'find': { const i = this.findIdx(o, A(0)); return i < 0 ? itOf(o.items.length) : { k: 'it', c: o, i, rev: false }; }
      case 'erase': {
        const a = A(0);
        if (a.k === 'it') {
          const i = this.itIdx(a);
          if (args.length === 2) { const j = this.itIdx(A(1)); for (const x of o.items.slice(i, j)) this.eraseKey(o, x.f.first); return itOf(i); }
          const x = o.items[i];
          if (x === undefined) this.fail('runtime', 'erase end()', 'محاولة حذف عنصر عند end()');
          this.eraseKey(o, x.f.first);
          return itOf(i);
        }
        return mkSize(this.eraseKey(o, a));
      }
      case 'insert': {
        const a0 = A(0, pt);
        if (a0.kind === 'pair') { const r = this.mapPut(o, this.conv(this.copyVal(a0.f.first), kt), this.conv(this.copyVal(a0.f.second), vt), true); return this.mkPair(itOf(o.items.indexOf(r.item)), mkBool(r.added)); }
        if (a0.items) { a0.items.forEach((p) => this.mapPut(o, this.copyVal(p.f.first), this.copyVal(p.f.second), true)); return VOID; }
        break;
      }
      case 'emplace': case 'try_emplace': {
        const r = this.mapPut(o, this.conv(this.copyVal(A(0)), kt), this.conv(this.copyVal(A(1)), vt), true);
        return this.mkPair(itOf(o.items.indexOf(r.item)), mkBool(r.added));
      }
      case 'lower_bound': return itOf(this.lowerIdx(o, A(0)));
      case 'upper_bound': return itOf(this.upperIdx(o, A(0)));
      case 'size': return mkSize(o.items.length);
      case 'empty': return mkBool(!o.items.length);
      case 'clear': o.items = []; if (o.idx) o.idx = new Map(); return VOID;
      case 'begin': case 'cbegin': return itOf(0);
      case 'end': case 'cend': return itOf(o.items.length);
      case 'rbegin': return mkIt(o, o.items.length - 1, true);
      case 'rend': return mkIt(o, -1, true);
      default: break;
    }
    this.unsupported('map::' + name, 'map::' + name);
  };
  P.strMethod = function (lv, sv, name, args, n) {
    const s = sv.s;
    const A = (i) => this.ev(args[i]);
    const str = (v) => (v.k === 'str' ? v.s : V.chr(v.v));
    const set = (x) => { lv.set(mkStr(x)); return VOID; };
    switch (name) {
      case 'size': case 'length': return mkSize(s.length);
      case 'empty': return mkBool(!s.length);
      case 'c_str': case 'data': return sv;
      case 'push_back': return set(s + V.chr(A(0).v));
      case 'pop_back': if (!s.length) this.emptyErr('pop_back', n); return set(s.slice(0, -1));
      case 'back': if (!s.length) this.emptyErr('back()', n); return { ty: 'char', v: s.charCodeAt(s.length - 1) & 255 };
      case 'front': if (!s.length) this.emptyErr('front()', n); return { ty: 'char', v: s.charCodeAt(0) & 255 };
      case 'at': { const i = num(A(0)); if (i < 0 || i >= s.length) this.fail('runtime', 'string::at out of range', AR.oob(i, s.length), n.line); return { ty: 'char', v: s.charCodeAt(i) & 255 }; }
      case 'clear': return set('');
      case 'substr': {
        const pos = args.length ? Number(A(0).v) : 0;
        if (pos > s.length) this.fail('runtime', 'substr out of range', `الموضع ${pos} خارج حدود النص (الطول ${s.length})`, n.line);
        const len = args.length > 1 ? Number(A(1).v) : s.length;
        return mkStr(s.substr(pos, len > 1e15 ? undefined : len));
      }
      case 'find': case 'rfind': {
        const x = str(A(0));
        let r;
        if (name === 'find') r = s.indexOf(x, args.length > 1 ? num(A(1)) : 0);
        else r = s.lastIndexOf(x, args.length > 1 ? num(A(1)) : Infinity);
        return { ty: 'unsigned long long', v: r < 0 ? V.NPOS : BigInt(r) };
      }
      case 'find_first_of': case 'find_first_not_of': {
        const set0 = str(A(0));
        for (let i = args.length > 1 ? num(A(1)) : 0; i < s.length; i++) if ((set0.includes(s[i])) === (name === 'find_first_of')) return mkSize(i);
        return { ty: 'unsigned long long', v: V.NPOS };
      }
      case 'compare': { const x = str(A(0)); return mkInt(s < x ? -1 : s > x ? 1 : 0); }
      case 'append': {
        const a0 = A(0);
        if (a0.ty !== undefined && args.length > 1) return set(s + V.chr(A(1).v).repeat(num(a0)));
        return set(s + str(a0));
      }
      case 'insert': { const p = num(A(0)); const x = A(1); return set(s.slice(0, p) + (x.ty !== undefined && args.length > 2 ? V.chr(A(2).v).repeat(num(x)) : str(x)) + s.slice(p)); }
      case 'erase': {
        if (!args.length) return set('');
        const a0 = A(0);
        if (a0.k === 'it') return set(s.slice(0, a0.i) + s.slice(a0.i + 1));
        const p = num(a0); const l = args.length > 1 ? num(A(1)) : s.length;
        return set(s.slice(0, p) + s.slice(p + l));
      }
      case 'replace': { const p = num(A(0)), l = num(A(1)); return set(s.slice(0, p) + str(A(2)) + s.slice(p + l)); }
      case 'resize': { const m = num(A(0)); return set(m <= s.length ? s.slice(0, m) : s + (args.length > 1 ? V.chr(A(1).v) : '\0').repeat(m - s.length)); }
      case 'assign': return set(str(A(0)));
      case 'swap': { const o = this.tryLv(args[0]); const t = lv.get(); lv.set(o.get()); o.set(t); return VOID; }
      case 'begin': return { k: 'it', sl: lv, i: 0, c: null };
      case 'end': return { k: 'it', sl: lv, i: s.length, c: null };
      case 'starts_with': return mkBool(s.startsWith(str(A(0))));
      case 'ends_with': return mkBool(s.endsWith(str(A(0))));
      default: this.unsupported(`string::${name}`, `string::${name}`);
    }
  };

  // ===================== streams =====================
  P.showVal = function (v) {
    if (v.ty !== undefined) return V.showPrim(v, this.fmt);
    if (v.k === 'str') return v.s;
    if (v.k === 'ptr') return v.t ? '0x' + (0x600000000000 + (parseInt((v.t.id || 'h1').slice(1), 10) || 1) * 16).toString(16) : '0';
    this.unsupported('طباعة هذا النوع مباشرة بـ cout', 'cout of this type');
  };
  P.streamOut = function (stream, rn) {
    const v = this.ev(rn);
    if (stream.name === 'cerr') return stream;
    if (v.k === 'manip') {
      const f = this.fmt;
      switch (v.name) {
        case 'endl': this.write('\n'); break;
        case 'fixed': f.fixed = true; f.sci = false; break;
        case 'scientific': f.sci = true; f.fixed = false; break;
        case 'defaultfloat': f.fixed = false; f.sci = false; break;
        case 'boolalpha': f.boolalpha = true; break;
        case 'noboolalpha': f.boolalpha = false; break;
        case 'left': f.left = true; break;
        case 'right': f.left = false; break;
        case 'setprecision': f.prec = v.n; break;
        case 'setw': f.width = v.n; break;
        case 'setfill': f.fill = v.ch; break;
        default: break;
      }
      return stream;
    }
    this.write(this.showVal(v));
    return stream;
  };
  P.readTok = function () {
    const s = this.stdin;
    while (this.inPos < s.length && /\s/.test(s[this.inPos])) this.inPos++;
    if (this.inPos >= s.length) return null;
    const st = this.inPos;
    while (this.inPos < s.length && !/\s/.test(s[this.inPos])) this.inPos++;
    return s.slice(st, this.inPos);
  };
  P.streamIn = function (stream, rn) {
    if (stream.name !== 'cin') this.unsupported('>> على cout', '>> on output stream');
    const lv = this.evalLv(rn);
    const cur = lv.get();
    if (!stream.ok) return stream;
    if (cur.ty === 'char') {
      const s = this.stdin;
      while (this.inPos < s.length && /\s/.test(s[this.inPos])) this.inPos++;
      if (this.inPos >= s.length) { stream.ok = false; return stream; }
      lv.set({ ty: 'char', v: s.charCodeAt(this.inPos++) & 255 });
      return stream;
    }
    const tok = this.readTok();
    if (tok === null) { stream.ok = false; return stream; }
    if (cur.k === 'str') { lv.set(mkStr(tok)); return stream; }
    if (cur.ty === 'double' || cur.ty === 'float') {
      const x = parseFloat(tok);
      if (Number.isNaN(x)) { stream.ok = false; lv.set(cast(dbl(0), cur.ty)); } else lv.set(cast(dbl(x), cur.ty));
      return stream;
    }
    if (cur.ty !== undefined) {
      if (!/^[+-]?\d+/.test(tok)) { stream.ok = false; lv.set(cast(mkInt(0), cur.ty)); return stream; }
      const m = /^[+-]?\d+/.exec(tok)[0];
      lv.set(cast({ ty: 'long long', v: BigInt(m) }, cur.ty));
      return stream;
    }
    this.unsupported('قراءة هذا النوع بـ cin', 'cin of this type');
  };
  P.streamMethod = function (st, name, args) {
    switch (name) {
      case 'ignore': { const n = args.length ? num(this.ev(args[0])) : 1; this.inPos = Math.min(this.stdin.length, this.inPos + n); return st; }
      case 'get': { if (this.inPos >= this.stdin.length) { st.ok = false; return mkInt(-1); } return { ty: 'int', v: this.stdin.charCodeAt(this.inPos++) }; }
      case 'peek': return mkInt(this.inPos < this.stdin.length ? this.stdin.charCodeAt(this.inPos) : -1);
      case 'eof': return mkBool(this.inPos >= this.stdin.length);
      case 'fail': return mkBool(!st.ok);
      case 'good': return mkBool(st.ok);
      case 'clear': st.ok = true; return VOID;
      case 'flush': case 'tie': case 'sync_with_stdio': return VOID;
      case 'precision': this.fmt.prec = num(this.ev(args[0])); return VOID;
      case 'put': this.write(V.chr(this.ev(args[0]).v)); return st;
      default: this.unsupported('stream::' + name, 'stream::' + name);
    }
  };

  P.cformat = function (fmt, vals) {
    let ai = 0, out = '';
    const next = () => { if (ai >= vals.length) this.fail('runtime', 'printf: missing argument', 'printf: عدد المعاملات أقل من المطلوب'); return vals[ai++]; };
    for (let i = 0; i < fmt.length; i++) {
      const c = fmt[i];
      if (c !== '%') { out += c; continue; }
      const m = /^%([-+ 0#]*)(\*|\d+)?(?:\.(\d+))?(hh|h|ll|l|z|j|t|L)?([diuoxXcsfFeEgGp%])/.exec(fmt.slice(i));
      if (!m) { out += c; continue; }
      i += m[0].length - 1;
      const [, flags, wd, pr, , cv] = m;
      if (cv === '%') { out += '%'; continue; }
      let width = wd === '*' ? num(next()) : wd ? parseInt(wd, 10) : 0;
      const prec = pr !== undefined ? parseInt(pr, 10) : undefined;
      let s;
      const a = next();
      switch (cv) {
        case 'd': case 'i': { let v = BigInt(a.v.toString().split('.')[0]); s = v.toString(); if (flags.includes('+') && v >= 0n) s = '+' + s; else if (flags.includes(' ') && v >= 0n) s = ' ' + s; break; }
        case 'u': s = BigInt.asUintN(m[4] === 'l' || m[4] === 'll' || m[4] === 'z' ? 64 : 32, BigInt(a.v)).toString(); break;
        case 'x': s = BigInt.asUintN(m[4] === 'l' || m[4] === 'll' ? 64 : 32, BigInt(a.v)).toString(16); break;
        case 'X': s = BigInt.asUintN(m[4] === 'l' || m[4] === 'll' ? 64 : 32, BigInt(a.v)).toString(16).toUpperCase(); break;
        case 'o': s = BigInt.asUintN(32, BigInt(a.v)).toString(8); break;
        case 'c': s = V.chr(a.v); break;
        case 's': s = a.k === 'str' ? a.s : String(a.v); if (prec !== undefined) s = s.slice(0, prec); break;
        case 'f': case 'F': s = V.fmtFixed(Number(a.v), prec === undefined ? 6 : prec); if (flags.includes('+') && Number(a.v) >= 0) s = '+' + s; break;
        case 'e': case 'E': s = V.fmtSci(Number(a.v), prec === undefined ? 6 : prec); break;
        case 'g': case 'G': s = V.fmtG(Number(a.v), prec === undefined ? 6 : prec); break;
        default: s = String(a.v);
      }
      if (width < 0) { width = -width; }
      if (s.length < width) {
        if (flags.includes('-')) s = s + ' '.repeat(width - s.length);
        else if (flags.includes('0') && 'diufFeEgGxX'.includes(cv)) { const neg = /^[+-]/.test(s) ? s[0] : ''; s = neg + '0'.repeat(width - s.length) + s.slice(neg.length); } else s = ' '.repeat(width - s.length) + s;
      }
      out += s;
    }
    return out;
  };

  // ===================== algorithm helpers =====================
  P.makeLess = function (cmp) {
    if (!cmp) return (a, b) => this.lessThan(a, b);
    return (a, b) => this.truthy(this.callQuiet(cmp, [a, b]));
  };
  P.sortRange = function (it1, it2, cmp) {
    const less = this.makeLess(cmp);
    const sorter = (a, b) => (less(a, b) ? -1 : less(b, a) ? 1 : 0);
    if (it1.sl) {
      const s = it1.sl.get().s;
      const mid = Array.from(s.slice(it1.i, it2.i), (c) => ({ ty: 'char', v: c.charCodeAt(0) & 255 })).sort(sorter).map((x) => V.chr(x.v)).join('');
      it1.sl.set(mkStr(s.slice(0, it1.i) + mid + s.slice(it2.i)));
      return;
    }
    const items = it1.c.items;
    let lo, hi, srt = sorter;
    if (it1.rev) { lo = it2.i + 1; hi = it1.i + 1; srt = (a, b) => sorter(b, a); } else { lo = this.itIdx(it1); hi = this.itIdx(it2); }
    const slice = items.slice(lo, hi).sort(srt);
    items.splice(lo, hi - lo, ...slice);
  };
  P.swapLv = function (l1, l2) {
    const a = l1.get(), b = l2.get();
    if (a.k === 'obj' && b.k === 'obj' && a.kind === b.kind && a.kind !== 'cell') {
      const t = { f: a.f, items: a.items, idx: a.idx, T: a.T, cmp: a.cmp };
      a.f = b.f; a.items = b.items; a.idx = b.idx; a.T = b.T; a.cmp = b.cmp;
      b.f = t.f; b.items = t.items; b.idx = t.idx; b.T = t.T; b.cmp = t.cmp;
      return;
    }
    l1.set(b); l2.set(a);
  };
  P.rangeOf = function (a, b) { return this.itRange(a, b); };
  P.itAt = function (c, i) { return mkIt(c, i); };
  P.fillObj = function (o, byte) {
    if (o.k === 'ptr') o = o.t;
    for (let i = 0; i < o.items.length; i++) {
      const e = o.items[i];
      if (e.k === 'obj') this.fillObj(e, byte);
      else {
        let v;
        switch (e.ty) {
          case 'int': v = (byte * 0x01010101) | 0; break;
          case 'unsigned': v = (byte * 0x01010101) >>> 0; break;
          case 'long long': v = BigInt.asIntN(64, BigInt(byte) * 0x0101010101010101n); break;
          case 'unsigned long long': v = BigInt.asUintN(64, BigInt(byte) * 0x0101010101010101n); break;
          case 'char': v = (byte << 24) >> 24; break;
          case 'bool': v = byte ? 1 : 0; break;
          default: v = 0;
        }
        o.items[i] = { ty: e.ty, v };
      }
    }
  };
  P.nextPerm = function (it1, it2, prev) {
    const items = it1.c.items;
    const lo = this.itIdx(it1), hi = this.itIdx(it2);
    const arr = items.slice(lo, hi);
    const lt = (a, b) => (prev ? this.lessThan(b, a) : this.lessThan(a, b));
    let i = arr.length - 2;
    while (i >= 0 && !lt(arr[i], arr[i + 1])) i--;
    if (i < 0) { arr.reverse(); items.splice(lo, hi - lo, ...arr); return mkBool(false); }
    let j = arr.length - 1;
    while (!lt(arr[i], arr[j])) j--;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    const tail = arr.splice(i + 1).reverse();
    items.splice(lo, hi - lo, ...arr, ...tail);
    return mkBool(true);
  };
}

// ===================== builtin function tables =====================
const m1 = (f) => function (a) { return dbl(f(Number(a.v))); };
const cls = (re) => function (c) { return mkInt(re.test(V.chr(c.v)) ? 1 : 0); };
function strictInt(I, s, big) {
  const m = /^\s*[+-]?\d+/.exec(s.s);
  if (!m) I.fail('runtime', 'stoi: no conversion', 'stoi: النص لا يحتوي على رقم صالح: "' + s.s + '"');
  const v = BigInt(m[0].trim());
  return big ? { ty: 'long long', v: BigInt.asIntN(64, v) } : (v > 2147483647n || v < -2147483648n ? I.fail('runtime', 'stoi: out of range', 'stoi: الرقم خارج النطاق') : mkInt(Number(v)));
}
function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; }
function popc(b) { let c = 0; while (b) { c += Number(b & 1n); b >>= 1n; } return c; }

export const PURE = {
  abs(a) { if (a.ty === 'double' || a.ty === 'float') return { ty: a.ty, v: Math.abs(a.v) }; const t = a.ty === 'char' || a.ty === 'bool' ? 'int' : a.ty; const x = cast(a, t); return V.binop('<', x, mkInt(0), () => 0).v ? V.negate(x) : x; },
  fabs: m1(Math.abs), sqrt: m1(Math.sqrt), floor: m1(Math.floor), ceil: m1(Math.ceil), trunc: m1(Math.trunc),
  round: m1((x) => (x < 0 ? -Math.round(-x) : Math.round(x))), log: m1(Math.log), log2: m1(Math.log2), log10: m1(Math.log10), exp: m1(Math.exp),
  sin: m1(Math.sin), cos: m1(Math.cos), tan: m1(Math.tan), atan: m1(Math.atan), asin: m1(Math.asin), acos: m1(Math.acos), cbrt: m1(Math.cbrt),
  pow(a, b) { return dbl(Math.pow(Number(a.v), Number(b.v))); },
  atan2(a, b) { return dbl(Math.atan2(Number(a.v), Number(b.v))); },
  fmod(a, b) { return dbl(Number(a.v) % Number(b.v)); },
  hypot(a, b) { return dbl(Math.hypot(Number(a.v), Number(b.v))); },
  max(...v) {
    if (v.length === 1 && v[0].items) v = v[0].items;
    let r = v[0];
    for (let i = 1; i < v.length; i++) if (this.lessThan(r, v[i])) r = v[i];
    return r;
  },
  min(...v) {
    if (v.length === 1 && v[0].items) v = v[0].items;
    let r = v[0];
    for (let i = 1; i < v.length; i++) if (this.lessThan(v[i], r)) r = v[i];
    return r;
  },
  gcd(a, b) { const t = V.commonType(a, b); return cast({ ty: 'long long', v: gcd(BigInt(a.v), BigInt(b.v)) }, t); },
  lcm(a, b) { const t = V.commonType(a, b); const x = BigInt(a.v), y = BigInt(b.v); return cast({ ty: 'long long', v: x === 0n || y === 0n ? 0n : (x / gcd(x, y)) * y }, t); },
  __gcd(a, b) { return PURE.gcd.call(this, a, b); },
  __builtin_popcount(a) { return mkInt(popc(BigInt(cast(a, 'unsigned').v))); },
  __builtin_popcountll(a) { return mkInt(popc(BigInt.asUintN(64, BigInt(a.v)))); },
  __builtin_clz(a) { return mkInt(Math.clz32(Number(cast(a, 'unsigned').v))); },
  __builtin_ctz(a) { const x = cast(a, 'unsigned').v; return mkInt(x === 0 ? 32 : 31 - Math.clz32(x & -x)); },
  __builtin_clzll(a) { const x = BigInt.asUintN(64, BigInt(a.v)); return mkInt(64 - x.toString(2).length + (x === 0n ? 1 : 0)); },
  __builtin_ctzll(a) { let x = BigInt.asUintN(64, BigInt(a.v)); if (x === 0n) return mkInt(64); let c = 0; while (!(x & 1n)) { x >>= 1n; c++; } return mkInt(c); },
  to_string(a) {
    if (a.ty === 'double' || a.ty === 'float') return mkStr(V.fmtFixed(a.v, 6));
    return mkStr(cast(a, a.ty === 'char' || a.ty === 'bool' ? 'int' : a.ty).v.toString());
  },
  stoi(s) { return strictInt(this, s, false); }, stol(s) { return strictInt(this, s, true); }, stoll(s) { return strictInt(this, s, true); },
  stoul(s) { return cast(strictInt(this, s, true), 'unsigned long long'); }, stoull(s) { return cast(strictInt(this, s, true), 'unsigned long long'); },
  atoi(s) { const m = /^\s*[+-]?\d+/.exec(s.s); return mkInt(m ? Number(BigInt.asIntN(32, BigInt(m[0].trim()))) : 0); },
  stod(s) { const x = parseFloat(s.s); if (Number.isNaN(x)) this.fail('runtime', 'stod: no conversion', 'stod: النص ليس رقما'); return dbl(x); },
  stof(s) { return PURE.stod.call(this, s); }, atof(s) { return dbl(parseFloat(s.s) || 0); },
  strlen(s) { return mkSize(s.s.length); },
  strcmp(a, b) { return mkInt(a.s < b.s ? -1 : a.s > b.s ? 1 : 0); },
  isdigit: cls(/[0-9]/), isalpha: cls(/[A-Za-z]/), isalnum: cls(/[A-Za-z0-9]/), isupper: cls(/[A-Z]/), islower: cls(/[a-z]/), isspace: cls(/\s/), ispunct: cls(/[!-/:-@[-`{-~]/),
  toupper(c) { const s = V.chr(c.v).toUpperCase(); return mkInt(s.length === 1 ? s.charCodeAt(0) : Number(c.v)); },
  tolower(c) { const s = V.chr(c.v).toLowerCase(); return mkInt(s.length === 1 ? s.charCodeAt(0) : Number(c.v)); },
  __bp(...v) { if (v.length === 2) return this.mkPair(this.copyVal(v[0]), this.copyVal(v[1])); return { k: 'obj', kind: 'vector', id: this.nid(), T: { n: 'vector', a: [PT.auto] }, items: v.map((x) => this.copyVal(x)) }; },
  make_pair(a, b) { return this.mkPair(this.copyVal(a), this.copyVal(b)); },
  move(a) { return a; }, forward(a) { return a; }, ref(a) { return a; }, cref(a) { return a; },
  setprecision(n) { return { k: 'manip', name: 'setprecision', n: num(n) }; },
  setw(n) { return { k: 'manip', name: 'setw', n: num(n) }; },
  setfill(c) { return { k: 'manip', name: 'setfill', ch: V.chr(c.v) }; },
  begin(o) { return mkIt(o, 0); }, end(o) { return mkIt(o, o.items.length); },
  size(o) { return mkSize(o.items ? o.items.length : o.s.length); },
  distance(a, b) { return ll(this.itIdx(b) - this.itIdx(a)); },
  next(it, n) { return this.itBin('+', it, n || mkInt(1)); },
  prev(it, n) { return this.itBin('-', it, n || mkInt(1)); },
  accumulate(a, b, init, op) {
    let acc = init;
    for (const x of this.itRange(a, b)) {
      acc = op ? this.callQuiet(op, [acc, x]) : this.binValues('+', acc, x);
      if (init.ty !== undefined && acc.ty !== undefined) acc = cast(acc, init.ty);
    }
    return acc;
  },
  max_element(a, b, cmp) {
    const less = this.makeLess(cmp);
    const lo = this.itIdx(a), hi = this.itIdx(b);
    if (lo >= hi) return b;
    let best = lo;
    for (let i = lo + 1; i < hi; i++) if (less(a.c.items[best], a.c.items[i])) best = i;
    return mkIt(a.c, best);
  },
  min_element(a, b, cmp) {
    const less = this.makeLess(cmp);
    const lo = this.itIdx(a), hi = this.itIdx(b);
    if (lo >= hi) return b;
    let best = lo;
    for (let i = lo + 1; i < hi; i++) if (less(a.c.items[i], a.c.items[best])) best = i;
    return mkIt(a.c, best);
  },
  count(a, b, v) { return ll(this.itRange(a, b).filter((x) => this.eqVals(x, v)).length); },
  count_if(a, b, f) { return ll(this.itRange(a, b).filter((x) => this.truthy(this.callQuiet(f, [x]))).length); },
  find(a, b, v) { const lo = this.itIdx(a), hi = this.itIdx(b); for (let i = lo; i < hi; i++) if (this.eqVals(a.c.items[i], v)) return mkIt(a.c, i); return b; },
  find_if(a, b, f) { const lo = this.itIdx(a), hi = this.itIdx(b); for (let i = lo; i < hi; i++) if (this.truthy(this.callQuiet(f, [a.c.items[i]]))) return mkIt(a.c, i); return b; },
  any_of(a, b, f) { return mkBool(this.itRange(a, b).some((x) => this.truthy(this.callQuiet(f, [x])))); },
  all_of(a, b, f) { return mkBool(this.itRange(a, b).every((x) => this.truthy(this.callQuiet(f, [x])))); },
  none_of(a, b, f) { return mkBool(!this.itRange(a, b).some((x) => this.truthy(this.callQuiet(f, [x])))); },
  for_each(a, b, f) { for (const x of this.itRange(a, b)) this.callQuiet(f, [x]); return f; },
  fill(a, b, v) { const lo = this.itIdx(a), hi = this.itIdx(b); for (let i = lo; i < hi; i++) { const e = a.c.items[i]; a.c.items[i] = e.ty !== undefined && v.ty !== undefined ? cast(v, e.ty) : this.copyVal(v); } return VOID; },
  iota(a, b, v) { const lo = this.itIdx(a), hi = this.itIdx(b); let cur = v; for (let i = lo; i < hi; i++) { const e = a.c.items[i]; a.c.items[i] = cast(cur, e.ty); cur = V.binop('+', cur, mkInt(1), () => 0); } return VOID; },
  unique(a, b) {
    const lo = this.itIdx(a), hi = this.itIdx(b);
    const items = a.c.items, out = [];
    for (let i = lo; i < hi; i++) if (!out.length || !this.eqVals(out[out.length - 1], items[i])) out.push(items[i]);
    items.splice(lo, hi - lo, ...out, ...Array(hi - lo - out.length).fill(null).map(() => this.defaultValue(a.c.T.a[0])));
    return mkIt(a.c, lo + out.length);
  },
  remove(a, b, v) {
    const lo = this.itIdx(a), hi = this.itIdx(b);
    const items = a.c.items;
    const keep = items.slice(lo, hi).filter((x) => !this.eqVals(x, v));
    const rest = hi - lo - keep.length;
    items.splice(lo, hi - lo, ...keep, ...Array(rest).fill(null).map(() => this.defaultValue(a.c.T.a[0])));
    return mkIt(a.c, lo + keep.length);
  },
  remove_if(a, b, f) {
    const lo = this.itIdx(a), hi = this.itIdx(b);
    const items = a.c.items;
    const keep = items.slice(lo, hi).filter((x) => !this.truthy(this.callQuiet(f, [x])));
    const rest = hi - lo - keep.length;
    items.splice(lo, hi - lo, ...keep, ...Array(rest).fill(null).map(() => this.defaultValue(a.c.T.a[0])));
    return mkIt(a.c, lo + keep.length);
  },
  lower_bound(a, b, v, cmp) {
    const less = this.makeLess(cmp);
    let lo = this.itIdx(a), hi = this.itIdx(b);
    while (lo < hi) { const m = (lo + hi) >> 1; if (less(a.c.items[m], v)) lo = m + 1; else hi = m; }
    return mkIt(a.c, lo);
  },
  upper_bound(a, b, v, cmp) {
    const less = this.makeLess(cmp);
    let lo = this.itIdx(a), hi = this.itIdx(b);
    while (lo < hi) { const m = (lo + hi) >> 1; if (!less(v, a.c.items[m])) lo = m + 1; else hi = m; }
    return mkIt(a.c, lo);
  },
  binary_search(a, b, v, cmp) {
    const less = this.makeLess(cmp);
    const it = PURE.lower_bound.call(this, a, b, v, cmp);
    return mkBool(this.itIdx(it) < this.itIdx(b) && !less(v, a.c.items[this.itIdx(it)]));
  },
  next_permutation(a, b) { return this.nextPerm(a, b, false); },
  prev_permutation(a, b) { return this.nextPerm(a, b, true); },
  rand() { this.rng = (Math.imul(this.rng, 1103515245) + 12345) & 0x7fffffff; return mkInt(this.rng); },
  srand(s) { this.rng = num(s) | 0; return VOID; },
  time() { return ll(1700000000); },
  clock() { return ll(0); },
  puts(s) { this.write(s.s + '\n'); return mkInt(0); },
  putchar(c) { this.write(V.chr(c.v)); return c; },
  exit() { const e = new V.CppError('exit', 'exit', 'exit', 0); e.exit = true; throw e; },
  assert(c) { if (!this.truthy(c)) this.fail('runtime', 'Assertion failed', 'فشل التأكيد (assert)'); return VOID; },
};

export const SPECIAL = {
  swap(args) { this.swapLv(this.evalLv(args[0]), this.evalLv(args[1])); return VOID; },
  sort(args) { const a = this.ev(args[0]), b = this.ev(args[1]); this.sortRange(a, b, args[2] ? this.ev(args[2]) : null); return VOID; },
  stable_sort(args) { return SPECIAL.sort.call(this, args); },
  reverse(args) {
    const a = this.ev(args[0]), b = this.ev(args[1]);
    if (a.sl) { const s = a.sl.get().s; a.sl.set(mkStr(s.slice(0, a.i) + Array.from(s.slice(a.i, b.i)).reverse().join('') + s.slice(b.i))); return VOID; }
    const lo = this.itIdx(a), hi = this.itIdx(b);
    a.c.items.splice(lo, hi - lo, ...a.c.items.slice(lo, hi).reverse());
    return VOID;
  },
  getline(args) {
    const lv = this.evalLv(args[1]);
    const s = this.stdin;
    if (this.inPos >= s.length) { this.cin.ok = false; return this.cin; }
    let e = s.indexOf('\n', this.inPos);
    if (e < 0) e = s.length;
    lv.set(mkStr(s.slice(this.inPos, e).replace(/\r$/, '')));
    this.inPos = Math.min(s.length, e + 1);
    return this.cin;
  },
  printf(args) {
    const vals = args.map((a) => this.ev(a));
    this.write(this.cformat(vals[0].s, vals.slice(1)));
    return mkInt(0);
  },
  scanf(args) {
    const f = this.ev(args[0]).s;
    let cnt = 0, ai = 1;
    const re = /%(l{0,2}|h?)([dicsfFeEg])/g;
    let m;
    while ((m = re.exec(f))) {
      const p = this.ev(args[ai++]);
      const target = p.t;
      const conv = m[2];
      let tok;
      if (conv === 'c') { while (this.inPos < this.stdin.length && /\s/.test(this.stdin[this.inPos])) this.inPos++; tok = this.stdin[this.inPos++]; } else tok = this.readTok();
      if (tok === undefined || tok === null) return mkInt(cnt || -1);
      const cur = target.get();
      if (conv === 'c') target.set({ ty: 'char', v: tok.charCodeAt(0) & 255 });
      else if (conv === 's') target.set(mkStr(tok));
      else if ('fFeEg'.includes(conv)) target.set(cast(dbl(parseFloat(tok)), cur.ty));
      else target.set(cast({ ty: 'long long', v: BigInt(/^[+-]?\d+/.exec(tok)?.[0] || '0') }, cur.ty));
      cnt++;
    }
    return mkInt(cnt);
  },
  memset(args) {
    const o = this.ev(args[0]);
    const byte = num(this.ev(args[1])) & 255;
    this.fillObj(o, byte);
    return VOID;
  },
  sizeof_(args) { return VOID; },
  exchange(args) { const lv = this.evalLv(args[0]); const old = lv.get(); this.assign(lv, this.ev(args[1])); return old; },
};
