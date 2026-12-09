// Tree-walking C++ interpreter (DS/Algo subset) over the AST from parse.js.
import { parseCpp } from './parse.js';
import * as V from './values.js';
import { takeSnapshot } from './snapshot.js';
import { installLib } from './lib.js';

const { CppError, isPrim, mkInt, mkBool, mkStr, NULLP, VOID, cast, binop, negate, bitnot, truthy, AR } = V;

export const MAX_DEPTH = 3000; // C++ call-depth cap (Arabic stack-overflow error beyond it)
export class Var { constructor(v) { this.v = v; } get() { return this.v; } set(x) { this.v = x; } }
export class FLv { constructor(o, k) { this.o = o; this.k = k; } get() { return this.o[this.k]; } set(x) { this.o[this.k] = x; } }
class Scope { constructor(parent, root) { this.vars = new Map(); this.parent = parent || null; this.root = !!root; this.isGlobal = false; } }
const BREAK = { c: 'b' }, CONT = { c: 'c' };
export const isLv = (x) => x !== undefined && x !== null && typeof x.get === 'function';

const PRIMS = new Set(['int', 'unsigned', 'long long', 'unsigned long long', 'double', 'float', 'bool', 'char']);
const PT = {};
for (const n of PRIMS) PT[n] = { n };
PT.void = { n: 'void' }; PT.string = { n: 'string' }; PT.auto = { n: 'auto' };
const NAME_PRIM = {
  int: 'int', char: 'char', bool: 'bool', double: 'double', float: 'float', void: 'void', size_t: 'unsigned long long', ssize_t: 'long long',
  int64_t: 'long long', uint64_t: 'unsigned long long', int32_t: 'int', uint32_t: 'unsigned', int8_t: 'char', int16_t: 'int', uint8_t: 'int', uint16_t: 'int',
  short: 'int', long: 'long long', wchar_t: 'int', ptrdiff_t: 'long long', intptr_t: 'long long', uintptr_t: 'unsigned long long',
};
const QUAL = new Set(['const', 'static', 'constexpr', 'volatile', 'inline', 'mutable', 'extern', 'explicit', 'StorageClassSpecifier', 'TypeQualifier', 'register', 'virtual', 'final', 'override']);
const DECL_KINDS = new Set(['Identifier', 'InitDeclarator', 'PointerDeclarator', 'ReferenceDeclarator', 'ArrayDeclarator', 'FunctionDeclarator', 'StructuredBindingDeclarator', 'FieldIdentifier', 'ParenthesizedDeclarator']);
const CONTAINERS = { vector: 'vector', deque: 'deque', list: 'deque', array: 'array', stack: 'stack', queue: 'queue', priority_queue: 'pq', set: 'set', unordered_set: 'set', map: 'map', unordered_map: 'map', pair: 'pair' };
const TEMPLATE_NAMES = new Set([...Object.keys(CONTAINERS), 'function', 'greater', 'less', 'tuple', 'multiset', 'multimap', 'unordered_multiset', 'unordered_multimap', 'optional', 'bitset', 'unique_ptr', 'shared_ptr', 'reverse_iterator', 'initializer_list']);

function parseNumber(x) {
  let s = x.replace(/'/g, '');
  const isHex = /^0[xX]/.test(s), isBin = /^0[bB]/.test(s);
  if (!isHex && !isBin && /[.]|[eE][+-]?\d|^\d+[eE]\d/.test(s) || (!isHex && /^[\d.]+[fF]$/.test(s))) {
    const f = /[fF]$/.test(s);
    const v = parseFloat(s);
    return f ? { ty: 'float', v: Math.fround(v) } : { ty: 'double', v };
  }
  const m = /^(.*?)([uUlL]*)$/.exec(s);
  const body = m[1], suf = m[2].toLowerCase();
  let big;
  if (isHex || isBin) big = BigInt(body);
  else if (/^0\d+$/.test(body)) big = BigInt('0o' + body.slice(1));
  else big = BigInt(body);
  const u = suf.includes('u'), l = suf.replace(/u/g, '').length;
  if (l === 0 && !u) {
    if (big <= 2147483647n) return { ty: 'int', v: Number(big) };
    if (isHex && big <= 4294967295n) return { ty: 'unsigned', v: Number(big) };
    return big <= 9223372036854775807n ? { ty: 'long long', v: big } : { ty: 'unsigned long long', v: big };
  }
  if (l === 0 && u) return big <= 4294967295n ? { ty: 'unsigned', v: Number(big) } : { ty: 'unsigned long long', v: big };
  if (u) return { ty: 'unsigned long long', v: BigInt.asUintN(64, big) };
  return { ty: 'long long', v: BigInt.asIntN(64, big) };
}
function unescape(body) {
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c !== '\\') { out += c; continue; }
    const d = body[++i];
    switch (d) {
      case 'n': out += '\n'; break; case 't': out += '\t'; break; case 'r': out += '\r'; break;
      case '0': out += '\0'; break; case 'a': out += '\x07'; break; case 'b': out += '\b'; break;
      case 'f': out += '\f'; break; case 'v': out += '\v'; break;
      case 'x': { let h = ''; while (/[0-9a-fA-F]/.test(body[i + 1] || '')) h += body[++i]; out += String.fromCharCode(parseInt(h, 16)); break; }
      default: out += d;
    }
  }
  return out;
}

export class Interp {
  constructor(src, opts = {}) {
    this.src = src;
    this.maxDepth = opts.maxDepth || MAX_DEPTH;
    this.stdin = opts.stdin || '';
    this.inPos = 0;
    this.trace = !!opts.trace;
    this.maxSteps = opts.maxSteps || 20000;
    this.steps = [];
    this.stepCount = 0;
    this.truncated = false;
    this.out = '';
    this.fmt = { prec: 6, fixed: false, sci: false, boolalpha: false, width: 0, fill: ' ', left: false };
    this.classes = new Map();
    this.fns = new Map();
    this.typedefs = new Map();
    this.macros = new Map();
    this.statics = new Map();
    this.global = new Scope(null, true);
    this.global.isGlobal = true;
    this.gframe = { fn: '', scope: this.global, thisObj: null, line: 0, def: null };
    this.frame = this.gframe;
    this.frames = [];
    this._id = 0;
    this.quiet = 0;
    this.curLine = 0;
    this.excDone = false;
    this.errCb = (c) => this.rtErr(c);
    this.cin = { k: 'stream', name: 'cin', ok: true };
    this.cout = { k: 'stream', name: 'cout', ok: true };
    this.cerr = { k: 'stream', name: 'cerr', ok: true };
    this.rng = 12345;
  }

  nid() { return 'h' + (++this._id); }

  // ---------- errors ----------
  fail(kind, en, ar, line) {
    const e = new CppError(kind, en, ar, line || this.curLine);
    if (this.trace && !this.excDone && kind === 'runtime') {
      this.excDone = true;
      try { this.emit('exception', e.line, undefined, { message_en: en, message_ar: ar }); } catch (_) { /* ignore */ }
    }
    throw e;
  }
  unsupported(ar, en) { this.fail('unsupported', 'Unsupported feature: ' + (en || ar), 'ميزة غير مدعومة: ' + ar); }
  rtErr(code, extra) {
    switch (code) {
      case 'div0': this.fail('runtime', 'Division by zero', AR.div0); break;
      case 'shift': this.fail('runtime', 'Invalid shift count', 'مقدار الإزاحة غير صالح'); break;
      default: this.unsupported('العملية ' + String(code).replace('badop:', '') + (extra || ''), 'operator ' + String(code).replace('badop:', ''));
    }
  }

  // ---------- trace ----------
  emit(event, line, ret, error) {
    if (!this.trace || this.quiet) return;
    this.steps.push(takeSnapshot(this, event, line, ret, error));
  }
  step(n) {
    this.curLine = n.line;
    if (++this.stepCount > this.maxSteps) { this.truncated = true; this.fail('limit', 'Step limit exceeded (possible infinite loop)', AR.limit, n.line); }
    this.frame.line = n.line;
    if (this.trace && !this.quiet) this.steps.push(takeSnapshot(this, 'line', n.line));
  }

  write(s) {
    if (this.fmt.width > 0 && s.length < this.fmt.width) {
      const pad = this.fmt.fill.repeat(this.fmt.width - s.length);
      s = this.fmt.left ? s + pad : pad + s;
    }
    this.fmt.width = 0;
    this.out += s;
    if (this.out.length > 2000000) this.fail('limit', 'Output too large', 'المخرجات كبيرة جدا (أكثر من 2000000 حرف)');
  }

  // ---------- load ----------
  load() {
    const parsed = parseCpp(this.src);
    if (parsed.syntaxErr) {
      const l = parsed.syntaxErr;
      throw new CppError('syntax', `Syntax error near line ${l}`, `خطأ في كتابة الكود (syntax error) عند السطر ${l}`, l);
    }
    if (parsed.unsup) throw new CppError('unsupported', 'Unsupported feature: ' + parsed.unsup.f[1], 'ميزة غير مدعومة: ' + parsed.unsup.f[0], parsed.unsup.line);
    this.ast = parsed.ast;
    this.hoist(this.ast);
    const decls = [];
    for (const n of this.ast.c) {
      switch (n.t) {
        case 'FunctionDefinition': this.regFunction(n); break;
        case 'Declaration': decls.push(n); break;
        case 'Define': this.regDefine(n); break;
        default: break;
      }
    }
    const savedTrace = this.trace; this.trace = false;
    const savedStep = this.maxSteps; this.maxSteps = Infinity;
    for (const n of decls) {
      if (n.c.some((k) => k.t === 'FunctionDeclarator' || k.t === 'ClassSpecifier' || k.t === 'StructSpecifier') && !n.c.some((k) => k.t === 'InitDeclarator' || k.t === 'Identifier')) continue;
      this.execDecl(n, true);
    }
    this.trace = savedTrace; this.maxSteps = savedStep;
  }

  hoist(n) {
    for (const k of n.c) {
      if (k.t === 'StructSpecifier' || k.t === 'ClassSpecifier') this.regClass(k);
      else if (k.t === 'TypeDefinition') {
        const alias = k.c[k.c.length - 1];
        const specs = k.c.slice(0, -1).filter((z) => !QUAL.has(z.t) && z.t !== 'typedef');
        if (alias.t === 'TypeIdentifier' && specs.length) this.typedefs.set(alias.x, this.typeFromSpecs(specs));
      } else if (k.t === 'AliasDeclaration') {
        const alias = k.c.find((z) => z.t === 'TypeIdentifier'), td = k.c.find((z) => z.t === 'TypeDescriptor');
        if (alias && td) this.typedefs.set(alias.x, this.typeFromNode(td));
      } else if (k.t === 'EnumSpecifier') this.regEnum(k);
      if (k.t !== 'CompoundStatement' || true) this.hoist(k);
    }
  }
  regEnum(n) {
    const name = n.c.find((z) => z.t === 'TypeIdentifier');
    if (name) this.typedefs.set(name.x, PT.int);
    const list = n.c.find((z) => z.t === 'EnumeratorList');
    if (!list) return;
    let next = 0;
    for (const e of list.c) {
      if (e.t !== 'Enumerator') continue;
      if (e.c[1]) next = Number(this.ev(e.c[1]).v);
      this.global.vars.set(e.c[0].x, new Var({ ty: 'int', v: next }));
      next++;
    }
  }
  regDefine(n) {
    const id = n.c.find((z) => z.t === 'Identifier'), arg = n.c.find((z) => z.t === 'PreprocArg');
    if (!id) return;
    const text = arg ? arg.x.trim() : '';
    if (!text) return;
    if (NAME_PRIM[id.x] !== undefined || /^(long|short|unsigned)$/.test(id.x)) this.unsupported('#define لاسم نوع أساسي (' + id.x + ')', '#define of a type keyword');
    const e = parseCpp(`int __m = ${text};`);
    if (!e.syntaxErr && e.ast.c[0] && e.ast.c[0].t === 'Declaration') {
      const init = e.ast.c[0].c[1].c[1];
      this.macros.set(id.x, init);
      return;
    }
    const t = parseCpp(`typedef ${text} __t;`);
    if (!t.syntaxErr) { this.typedefs.set(id.x, this.typeFromSpecs(t.ast.c[0].c.slice(1, -1))); return; }
    this.unsupported('الماكرو ' + id.x, 'macro ' + id.x);
  }

  // ---------- types ----------
  typeFromSpecs(specs) {
    const s = specs.filter((z) => !QUAL.has(z.t));
    if (s.some((z) => z.t === 'auto')) return PT.auto;
    if (!s.length) return PT.int;
    if (s[0].t === 'decltype') return PT.auto;
    return this.typeFromNode(s[0]);
  }
  primByName(name) { const p = NAME_PRIM[name]; return PT[p]; }
  typeByName(name, node) {
    if (this.typedefs.has(name)) return this.typedefs.get(name);
    if (this.classes.has(name)) return { n: 'user', cls: name };
    if (name === 'string' || name === 'wstring') return PT.string;
    if (NAME_PRIM[name]) return PT[NAME_PRIM[name]];
    if (name === 'auto') return PT.auto;
    if (TEMPLATE_NAMES.has(name)) return { n: name === 'list' ? 'deque' : (CONTAINERS[name] ? name : name), a: [] };
    this.fail('unsupported', 'Unknown type ' + name, 'نوع غير معروف أو غير مدعوم: ' + name, node && node.line);
  }
  typeFromNode(n) {
    switch (n.t) {
      case 'PrimitiveType': return this.primByName(n.x) || this.typeByName(n.x, n);
      case 'SizedTypeSpecifier': {
        const w = n.x.split(/\s+/);
        const uns = w.includes('unsigned');
        if (w.includes('double')) return PT.double;
        if (w.includes('char')) return PT.char;
        if (w.includes('long')) return uns ? PT['unsigned long long'] : PT['long long'];
        if (w.includes('short')) return PT.int;
        return uns ? PT.unsigned : PT.int;
      }
      case 'TypeIdentifier': return this.typeByName(n.x, n);
      case 'auto': return PT.auto;
      case 'ScopedTypeIdentifier': {
        if (n.c[0].t === 'TemplateType') return { n: 'iterator' };
        const last = n.c[n.c.length - 1].x;
        if (last === 'iterator' || last === 'const_iterator' || last === 'reverse_iterator') return { n: 'iterator' };
        return this.typeByName(last, n);
      }
      case 'TemplateType': {
        let nameNode = n.c[0];
        if (nameNode.t === 'ScopedTypeIdentifier') nameNode = nameNode.c[nameNode.c.length - 1];
        const name = nameNode.x;
        const args = [];
        let len = null;
        for (const a of n.c[1].c) {
          if (a.t === 'TypeDescriptor') args.push(a.c[0] && a.c[0].t === 'AbstractFunctionDeclarator' ? PT.auto : this.typeFromNode(a));
          else if (a.t === 'Number') len = Number(parseNumber(a.x).v);
          else args.push({ n: 'cmpfn' });
        }
        if (name === 'tuple' || name.includes('multi')) this.unsupported(name, name);
        if (!TEMPLATE_NAMES.has(name)) {
          if (this.typedefs.has(name)) return this.typedefs.get(name);
          this.unsupported('النوع ' + name, 'type ' + name);
        }
        if (name === 'function') return { n: 'function', a: args };
        if (name === 'greater' || name === 'less') return { n: name };
        const t = { n: name === 'list' ? 'deque' : name, a: args };
        if (name === 'array') t.len = len;
        if (name === 'optional' || name === 'bitset' || name === 'unique_ptr' || name === 'shared_ptr') this.unsupported(name, name);
        return t;
      }
      case 'TypeDescriptor': {
        const parts = n.c.filter((z) => !QUAL.has(z.t));
        let t = this.typeFromNode(parts[0]);
        for (const p of parts.slice(1)) if (p.t === 'AbstractPointerDeclarator') t = { n: 'ptr', a: [t] };
        return t;
      }
      case 'StructSpecifier': case 'ClassSpecifier': {
        const id = n.c.find((z) => z.t === 'TypeIdentifier');
        return this.typeByName(id.x, n);
      }
      case 'Identifier': return this.typeByName(n.x, n);
      case 'DependentType': return PT.auto;
      default: this.unsupported('نوع غير معروف: ' + n.t, 'type ' + n.t);
    }
  }
  declInfo(d, base) {
    switch (d.t) {
      case 'Identifier': case 'FieldIdentifier': return { name: d.x, ty: base };
      case 'PointerDeclarator': return this.declInfo(d.c[d.c.length - 1], { n: 'ptr', a: [base] });
      case 'ReferenceDeclarator': { const r = this.declInfo(d.c[d.c.length - 1], base); r.ref = true; return r; }
      case 'ParenthesizedDeclarator': return this.declInfo(d.c[0], base);
      case 'StructuredBindingDeclarator': return { bind: d.c.map((z) => z.x), ty: base };
      case 'ArrayDeclarator': {
        const dims = [];
        let cur = d;
        while (cur.t === 'ArrayDeclarator') { dims.unshift(cur.c[1] || null); cur = cur.c[0]; }
        let t = base;
        for (let i = dims.length - 1; i >= 0; i--) t = { n: 'array', a: [t], lenNode: dims[i] };
        return this.declInfo(cur, t);
      }
      default: this.unsupported('تعريف غير مدعوم: ' + d.t, 'declarator ' + d.t);
    }
  }
  parseParam(p) {
    const idx = p.c.findIndex((z) => DECL_KINDS.has(z.t) || z.t === 'AbstractReferenceDeclarator' || z.t === 'AbstractPointerDeclarator');
    const specs = idx < 0 ? p.c.filter((z) => z.t !== 'DefaultInit' && !(p.t === 'OptionalParameterDeclaration' && z === p.c[p.c.length - 1] && p.c.length > 1 && !QUAL.has(z.t) && z.t !== 'TemplateType' && z.t !== 'TypeIdentifier' && z.t !== 'PrimitiveType' && z.t !== 'SizedTypeSpecifier')) : p.c.slice(0, idx);
    let base = this.typeFromSpecs(specs);
    let name = '', ty = base, ref = false;
    if (idx >= 0) {
      const d = p.c[idx];
      if (d.t === 'AbstractReferenceDeclarator') ref = true;
      else if (d.t === 'AbstractPointerDeclarator') ty = { n: 'ptr', a: [base] };
      else {
        const info = this.declInfo(d, base);
        name = info.name; ty = info.ty; ref = !!info.ref;
      }
    }
    let def = null;
    if (p.t === 'OptionalParameterDeclaration') def = p.c[p.c.length - 1];
    if (ty.n === 'array') ty = { n: 'ptr', a: [ty.a[0]] };
    return { name, ty, ref, def };
  }
  mkDef(n, declarator, retSpecs, cls) {
    const plist = declarator.c.find((z) => z.t === 'ParameterList');
    const params = [];
    if (plist) for (const p of plist.c) {
      if (p.t === 'ParameterDeclaration' || p.t === 'OptionalParameterDeclaration') {
        if (p.c.length === 1 && p.c[0].t === 'PrimitiveType' && p.c[0].x === 'void') continue;
        params.push(this.parseParam(p));
      } else if (p.t === 'VariadicParameter') this.unsupported('الدوال متعددة المعاملات (variadic)', 'variadic functions');
    }
    const body = n.c.find((z) => z.t === 'CompoundStatement');
    return {
      params, required: params.filter((p) => !p.def).length, body, node: n,
      ret: retSpecs ? this.typeFromSpecs(retSpecs) : null, cls: cls || null,
      inits: [],
    };
  }
  // `Node* f(...)` / `int& f(...)`: the FunctionDeclarator sits under Pointer/ReferenceDeclarator
  fnDecl(n) {
    for (let i = 0; i < n.c.length; i++) {
      let z = n.c[i], wrap = [];
      while (z && (z.t === 'PointerDeclarator' || z.t === 'ReferenceDeclarator')) { wrap.push(z.t); z = z.c[z.c.length - 1]; }
      if (z && z.t === 'FunctionDeclarator') return { di: i, decl: z, wrap };
    }
    return null;
  }
  wrapRet(def, wrap) {
    if (!def.ret) return;
    for (const w of wrap) if (w === 'PointerDeclarator') def.ret = { n: 'ptr', a: [def.ret] };
  }
  regFunction(n) {
    const fd = this.fnDecl(n);
    if (!fd) return;
    const di = fd.di;
    const decl = fd.decl;
    let nameNode = decl.c[0];
    if (!n.c.some((z) => z.t === 'CompoundStatement')) return;
    let clsName = null, name;
    if (nameNode.t === 'ScopedIdentifier') { clsName = nameNode.c[0].x; name = nameNode.c[nameNode.c.length - 1].x; } else name = nameNode.x;
    if (nameNode.t === 'OperatorName') name = nameNode.x.replace(/\s+/g, '');
    const retSpecs = n.c.slice(0, di).filter((z) => !QUAL.has(z.t));
    const def = this.mkDef(n, decl, retSpecs.length ? retSpecs : null, clsName);
    this.wrapRet(def, fd.wrap);
    def.name = name;
    if (clsName) {
      const cls = this.classes.get(clsName);
      if (!cls) this.unsupported('تعريف دالة للصنف ' + clsName, 'method of unknown class');
      this.addMethod(cls, def, n);
      return;
    }
    if (!this.fns.has(name)) this.fns.set(name, []);
    this.fns.get(name).push(def);
  }
  addMethod(cls, def, n) {
    const fi = n.c.find((z) => z.t === 'FieldInitializerList');
    if (fi) def.inits = fi.c.filter((z) => z.t === 'FieldInitializer').map((z) => ({ name: z.c[0].x, args: z.c[1].c }));
    if (def.name === cls.name) { def.isCtor = true; def.ret = null; cls.ctors.push(def); return; }
    if (def.name.startsWith('~')) return;
    if (def.name.startsWith('operator')) {
      const op = def.name.slice(8);
      if (!['<', '>', '==', '!=', '<=', '>=', '()', '+', '-', '*', '/', '%', '[]'].includes(op)) this.unsupported('تحميل العوامل الزائد operator' + op, 'operator overloading ' + op);
    }
    def.cls = cls.name;
    if (!cls.methods.has(def.name)) cls.methods.set(def.name, []);
    cls.methods.get(def.name).push(def);
  }
  regClass(n) {
    const idn = n.c.find((z) => z.t === 'TypeIdentifier');
    const body = n.c.find((z) => z.t === 'FieldDeclarationList');
    if (!idn || !body) return;
    if (this.classes.has(idn.x) && this.classes.get(idn.x).node === n) return;
    const cls = { name: idn.x, isClass: n.t === 'ClassSpecifier', fields: [], methods: new Map(), ctors: [], node: n };
    this.classes.set(cls.name, cls);
    for (const m of body.c) {
      if (m.t === 'FieldDeclaration') {
        if (m.c.some((z) => z.t === 'StorageClassSpecifier' && z.x === 'static' || z.t === 'static')) this.unsupported('الأعضاء الثابتة (static members)', 'static data members');
        const di = m.c.findIndex((z) => DECL_KINDS.has(z.t));
        if (di < 0) continue;
        if (m.c.some((z) => z.t === 'FunctionDeclarator')) continue;
        const base = this.typeFromSpecs(m.c.slice(0, di));
        let last = null;
        for (const z of m.c.slice(di)) {
          if (DECL_KINDS.has(z.t)) {
            const info = this.declInfo(z, base);
            last = { name: info.name, ty: info.ty, init: null };
            cls.fields.push(last);
          } else if (last) last.init = z;
        }
      } else if (m.t === 'FunctionDefinition') {
        const fd = this.fnDecl(m);
        if (!fd || !m.c.some((z) => z.t === 'CompoundStatement')) continue;
        const di = fd.di, decl = fd.decl;
        const nameNode = decl.c[0];
        const name = nameNode.t === 'OperatorName' ? nameNode.x.replace(/\s+/g, '') : nameNode.x;
        const retSpecs = m.c.slice(0, di).filter((z) => !QUAL.has(z.t));
        const def = this.mkDef(m, decl, retSpecs.length ? retSpecs : null, cls.name);
        this.wrapRet(def, fd.wrap);
        def.name = name;
        this.addMethod(cls, def, m);
      }
    }
  }

  evalLen(t) {
    if (t.len !== undefined && t.len !== null) return t.len;
    if (t.lenNode) return Number(this.ev(t.lenNode).v);
    return 0;
  }
  typeOf(v) {
    if (!v) return null;
    if (v.ty !== undefined) return PT[v.ty];
    if (v.k === 'str') return PT.string;
    if (v.k === 'obj') return v.T;
    if (v.k === 'ptr') return { n: 'ptr', a: [PT.auto] };
    return null;
  }

  // ---------- values ----------
  newObj(T) {
    const kind = T.n === 'user' ? 'struct' : CONTAINERS[T.n];
    const o = { k: 'obj', kind, id: this.nid(), T };
    switch (kind) {
      case 'vector': case 'deque': case 'array': case 'stack': case 'queue': o.items = []; break;
      case 'pq': o.items = []; o.cmp = this.cmpFromType(T.a[2], T.a[1]); break;
      case 'set': o.items = []; o.ord = !T.n.startsWith('unordered'); o.idx = o.ord ? null : new Map(); o.cmp = this.cmpFromType(T.a[1]); break;
      case 'map': o.items = []; o.ord = !T.n.startsWith('unordered'); o.idx = o.ord ? null : new Map(); o.cmp = this.cmpFromType(T.a[2]); break;
      case 'pair': o.f = {}; break;
      case 'struct': o.f = {}; o.cls = T.cls; break;
    }
    return o;
  }
  cmpFromType(t) {
    if (!t) return null;
    if (t.n === 'greater') return { k: 'fn', cmp: 'greater' };
    if (t.n === 'less') return null;
    if (t.n === 'user') return { k: 'clsfn', cls: t.cls };
    return null;
  }
  mkPair(a, b, T) {
    const o = { k: 'obj', kind: 'pair', id: this.nid(), T: T || { n: 'pair', a: [this.typeOf(a) || PT.auto, this.typeOf(b) || PT.auto] }, f: { first: a, second: b } };
    return o;
  }
  defaultValue(t) {
    switch (t.n) {
      case 'int': case 'unsigned': case 'double': case 'float': case 'bool': case 'char': return { ty: t.n, v: 0 };
      case 'long long': case 'unsigned long long': return { ty: t.n, v: 0n };
      case 'string': return mkStr('');
      case 'ptr': return NULLP;
      case 'function': return { k: 'fn', def: null };
      case 'iterator': return { k: 'it', c: null, i: 0 };
      case 'array': {
        const o = this.newObj(t);
        const n = this.evalLen(t);
        for (let i = 0; i < n; i++) o.items.push(this.defaultValue(t.a[0]));
        return o;
      }
      case 'pair': { const o = this.newObj(t); o.f.first = this.defaultValue(t.a[0]); o.f.second = this.defaultValue(t.a[1]); return o; }
      case 'user': return this.constructClass(this.classes.get(t.cls), []);
      case 'vector': case 'deque': case 'stack': case 'queue': case 'priority_queue': case 'set': case 'map': case 'unordered_set': case 'unordered_map': return this.newObj(t);
      case 'auto': this.fail('runtime', 'auto without initializer', 'لا يمكن استنتاج النوع auto بدون قيمة ابتدائية');
      default: return VOID;
    }
  }
  copyVal(v) {
    if (v === undefined || v.k !== 'obj' || v.kind === 'cell') return v;
    const c = { k: 'obj', kind: v.kind, id: this.nid(), T: v.T };
    if (v.cls) c.cls = v.cls;
    if (v.f) { c.f = {}; for (const k in v.f) c.f[k] = this.copyVal(v.f[k]); }
    if (v.items) c.items = v.items.map((x) => this.copyVal(x));
    if (v.ord !== undefined) {
      c.ord = v.ord; c.cmp = v.cmp;
      if (!v.ord) { c.idx = new Map(); for (const it of c.items) c.idx.set(this.keyStr(v.kind === 'map' ? it.f.first : it), it); }
    } else if (v.cmp) c.cmp = v.cmp;
    return c;
  }
  assignInto(dst, src) {
    if (dst.kind !== src.kind) throw new CppError('runtime', 'Incompatible assignment', 'إسناد بين نوعين غير متوافقين', this.curLine);
    const c = this.copyVal(src);
    if (c.f) dst.f = c.f;
    if (c.items) { dst.items = c.items; if (c.idx) dst.idx = c.idx; }
    dst.T = c.T;
    if (c.cmp !== undefined) dst.cmp = c.cmp;
  }
  assign(lv, val) {
    const cur = lv.get();
    if (cur !== undefined && val !== undefined) {
      if (cur.k === 'obj' && val.k === 'obj') {
        if (cur !== val) { if (cur.kind === val.kind && cur.kind !== 'cell') this.assignInto(cur, val); else lv.set(this.copyVal(val)); }
        return;
      }
      if (cur.ty !== undefined && val.ty !== undefined) { lv.set(cast(val, cur.ty)); return; }
      if (cur.k === 'ptr' && val.ty !== undefined) { lv.set(NULLP); return; }
      if (cur.ty !== undefined && val.k === 'ptr') this.fail('runtime', 'Cannot assign pointer to number', 'لا يمكن إسناد مؤشر إلى رقم');
    }
    lv.set(val.k === 'obj' ? this.copyVal(val) : val);
  }
  conv(val, t) {
    if (!t || val === undefined) return val;
    switch (t.n) {
      case 'int': case 'unsigned': case 'double': case 'float': case 'bool': case 'char': case 'long long': case 'unsigned long long':
        if (val.ty !== undefined) return cast(val, t.n);
        if (val.k === 'ptr' && t.n === 'bool') return mkBool(val.t !== null);
        if (val === VOID) return val;
        this.fail('runtime', 'Cannot convert value to ' + t.n, 'لا يمكن تحويل القيمة إلى النوع ' + t.n);
        break;
      case 'ptr':
        if (val.ty !== undefined) return val.v === 0 || val.v === 0n ? NULLP : val;
        if (val.k === 'obj' && (val.kind === 'array' || val.kind === 'vector')) return { k: 'ptr', t: val };
        return val;
      case 'pair':
        if (val.k === 'obj' && val.kind === 'pair' && t.a.length === 2 && t.a[0].n !== 'auto') {
          val.f.first = this.conv(val.f.first, t.a[0]); val.f.second = this.conv(val.f.second, t.a[1]); val.T = t;
        }
        return val;
      default: return val;
    }
    return val;
  }
  keyStr(k) {
    if (k.ty !== undefined) return 'n' + k.v.toString();
    switch (k.k) {
      case 'str': return 's' + k.s;
      case 'ptr': return 'a' + (k.t && k.t.id ? k.t.id : '0');
      case 'obj':
        if (k.kind === 'pair') return 'p(' + this.keyStr(k.f.first) + ',' + this.keyStr(k.f.second) + ')';
        if (k.items) return 'v[' + k.items.map((x) => this.keyStr(x)).join(',') + ']';
        if (k.f) return 'o{' + Object.values(k.f).map((x) => this.keyStr(x)).join(',') + '}';
    }
    return '?';
  }

  // ---------- classes / calls ----------
  // object with default field values, no constructor run (used for entry-argument building)
  rawObj(cls) {
    const o = { k: 'obj', kind: 'struct', id: this.nid(), T: { n: 'user', cls: cls.name }, cls: cls.name, f: {}, isClass: cls.isClass };
    for (const fld of cls.fields) o.f[fld.name] = fld.init ? this.makeInit(fld.ty, fld.init) : this.defaultValue(fld.ty);
    return o;
  }
  constructClass(cls, args, nodes) {
    const o = { k: 'obj', kind: 'struct', id: this.nid(), T: { n: 'user', cls: cls.name }, cls: cls.name, f: {}, isClass: cls.isClass };
    for (const fld of cls.fields) o.f[fld.name] = fld.init ? this.makeInit(fld.ty, fld.init) : this.defaultValue(fld.ty);
    if (cls.ctors.length) {
      const cands = cls.ctors.filter((d) => args.length <= d.params.length && args.length >= d.required);
      if (!cands.length) this.fail('runtime', 'No matching constructor for ' + cls.name, 'لا يوجد مُنشئ (constructor) مناسب للصنف ' + cls.name);
      const def = cands.length === 1 ? cands[0] : this.pickOverload(cands, args);
      this.callFunction(def, args, o, null);
    } else if (args.length) {
      const flds = cls.fields;
      if (args.length === 1 && args[0].k === 'obj' && args[0].cls === cls.name) { this.assignInto(o, args[0]); return o; }
      args.forEach((a, i) => { if (flds[i]) o.f[flds[i].name] = this.conv(this.copyVal(a), flds[i].ty); });
    }
    return o;
  }
  pickOverload(cands, args) {
    let best = cands[0], bs = -1e9;
    for (const d of cands) {
      let s = 0;
      args.forEach((a0, i) => {
        const a = isLv(a0) ? a0.get() : a0;
        const p = d.params[i];
        if (!p) return;
        const t = p.ty.n;
        if (a.ty !== undefined) {
          if (PRIMS.has(t)) s += t === a.ty ? 3 : (t === 'bool' ? 0 : 1);
          else s -= 50;
        } else if (a.k === 'str') s += t === 'string' ? 3 : (t === 'ptr' ? 1 : -50);
        else if (a.k === 'obj') s += (t === 'user' ? (p.ty.cls === a.cls ? 3 : -50) : (CONTAINERS[t] === a.kind ? 3 : -50));
        else if (a.k === 'ptr') s += t === 'ptr' ? 3 : -50;
        else s += 0;
      });
      if (s > bs) { bs = s; best = d; }
    }
    return best;
  }
  // resolves the overload and evaluates args; result left in this._def / returned array (transient frame, not on the recursion path)
  prepCall(defs, argNodes) {
    const n = argNodes.length;
    let def = null, cnt = 0;
    for (let i = 0; i < defs.length; i++) { const d = defs[i]; if (n <= d.params.length && n >= d.required) { def = d; cnt++; } }
    if (cnt === 0) this.fail('runtime', 'Wrong number of arguments', 'عدد المعاملات غير صحيح عند استدعاء ' + defs[0].name);
    const args = new Array(n);
    if (cnt === 1) {
      for (let i = 0; i < n; i++) {
        const p = def.params[i];
        if (p.ref) args[i] = this.tryLv(argNodes[i]) || new Var(this.evalExpr(argNodes[i], p.ty));
        else args[i] = this.evalExpr(argNodes[i], p.ty);
      }
    } else {
      for (let i = 0; i < n; i++) args[i] = this.evalExpr(argNodes[i]);
      def = this.pickOverload(defs.filter((d) => n <= d.params.length && n >= d.required), args);
    }
    this._def = def;
    return args;
  }
  callUser(defs, argNodes, thisObj) {
    const args = this.prepCall(defs, argNodes);
    const def = this._def;
    const saved = this.frame;
    this.pushFrame(def, thisObj, null);
    this.bindParams(def, args, thisObj, this.frame.scope);
    const stmts = def.body.c;
    let r;
    for (let i = 0; i < stmts.length; i++) {
      const st = stmts[i];
      if (st.t === 'ReturnStatement') {
        // inlined (saves a JS frame per C++ call level)
        this.step(st);
        const ex = st.c[1];
        let v;
        if (ex) {
          const rt = def.ret;
          v = this.evalExpr(ex, rt && rt.n !== 'auto' ? rt : null);
          if (v.k === 'obj') v = this.copyVal(v);
        }
        r = { c: 'r', v, line: st.line };
        break;
      }
      r = this.execStmt(st);
      if (r) break;
    }
    const ret = this.finishCall(def, r);
    this.frames.pop();
    this.frame = saved;
    return ret;
  }
  pushFrame(def, thisObj, closure) {
    if (this.frames.length >= this.maxDepth) this.fail('runtime', 'Stack overflow (recursion too deep)', AR.stack);
    const scope = new Scope(closure || this.global, true);
    const f = { fn: def.cls ? def.cls + '::' + def.name : def.name, scope, thisObj: thisObj || null, line: def.node.line, def };
    this.frames.push(f);
    this.frame = f;
  }
  bindParams(def, args, thisObj, scope) {
    for (let i = 0; i < def.params.length; i++) {
      const p = def.params[i];
      let a = args[i];
      if (i >= args.length) {
        a = p.def.t === 'DefaultInit' ? this.defaultValue(p.ty) : this.ev(p.def, p.ty);
        scope.vars.set(p.name, new Var(this.conv(this.copyVal(a), p.ty)));
        continue;
      }
      if (p.ref) scope.vars.set(p.name, isLv(a) ? a : new Var(a));
      else {
        let v = isLv(a) ? a.get() : a;
        v = this.conv(this.copyVal(v), p.ty);
        scope.vars.set(p.name, new Var(v));
      }
    }
    if (def.inits.length) {
      const cls = this.classes.get(def.cls);
      for (const ini of def.inits) {
        const fld = cls.fields.find((z) => z.name === ini.name);
        if (!fld) this.unsupported('تهيئة غير مدعومة للعضو ' + ini.name, 'member init ' + ini.name);
        const vals = ini.args.map((a) => this.ev(a, fld.ty));
        thisObj.f[ini.name] = this.construct(fld.ty, vals);
      }
    }
    this.curLine = def.node.line;
    this.emit('call', def.node.line);
  }
  finishCall(def, r) {
    let ret = r && r.c === 'r' ? r.v : undefined;
    const retLine = r && r.c === 'r' ? r.line : def.body.endLine;
    if (ret !== undefined && def.ret && def.ret.n !== 'auto' && def.ret.n !== 'void' && ret !== VOID) ret = this.conv(ret, def.ret);
    if (this.trace && !this.quiet) this.steps.push(takeSnapshot(this, 'return', retLine, ret !== undefined && ret !== VOID ? ret : undefined));
    return ret === undefined ? VOID : ret;
  }
  // Frames are popped on normal return only: any CppError aborts the whole run, so no try/finally (smaller JS frames).
  callFunction(def, args, thisObj, closure) {
    const saved = this.frame;
    this.pushFrame(def, thisObj, closure);
    this.bindParams(def, args, thisObj, this.frame.scope);
    const stmts = def.body.c;
    let r;
    for (let i = 0; i < stmts.length; i++) {
      const st = stmts[i];
      if (st.t === 'ReturnStatement') {
        // inlined (saves a JS frame per C++ call level)
        this.step(st);
        const ex = st.c[1];
        let v;
        if (ex) {
          const rt = def.ret;
          v = this.evalExpr(ex, rt && rt.n !== 'auto' ? rt : null);
          if (v.k === 'obj') v = this.copyVal(v);
        }
        r = { c: 'r', v, line: st.line };
        break;
      }
      r = this.execStmt(st);
      if (r) break;
    }
    const ret = this.finishCall(def, r);
    this.frames.pop();
    this.frame = saved;
    return ret;
  }
  callValue(fv, args) {
    if (fv.k === 'fn') {
      if (fv.def) return this.callFunction(Array.isArray(fv.def) ? this.pickOverload(fv.def.filter((d) => args.length <= d.params.length && args.length >= d.required), args) : fv.def, args, fv.thisObj || null, null);
      if (fv.lam) return this.callFunction(fv.lam, args, fv.thisObj || null, fv.scope);
      if (fv.cmp) {
        const [a, b] = args;
        const c = fv.cmp;
        if (c === 'greater') return mkBool(this.lessThan(b, a));
        if (c === 'less') return mkBool(this.lessThan(a, b));
        if (c === 'greater_equal') return mkBool(!this.lessThan(a, b));
        if (c === 'less_equal') return mkBool(!this.lessThan(b, a));
        if (c === 'equal_to') return mkBool(this.eqVals(a, b));
        if (c === 'plus') return this.binValues('+', a, b); if (c === 'minus') return this.binValues('-', a, b);
        if (c === 'multiplies') return this.binValues('*', a, b);
      }
      this.fail('runtime', 'Calling an empty function object', 'استدعاء دالة فارغة (std::function غير مهيأ)');
    }
    if (fv.k === 'clsfn' || (fv.k === 'obj' && fv.kind === 'struct')) {
      const obj = fv.k === 'clsfn' ? this.constructClass(this.classes.get(fv.cls), []) : fv;
      const defs = this.classes.get(obj.cls).methods.get('operator()');
      if (!defs) this.fail('runtime', 'Object is not callable', 'الكائن غير قابل للاستدعاء');
      return this.callFunction(this.pickOverload(defs.filter((d) => args.length <= d.params.length), args), args, obj, null);
    }
    this.fail('runtime', 'Value is not callable', 'القيمة ليست دالة');
  }
  callQuiet(fv, args) { this.quiet++; try { return this.callValue(fv, args); } finally { this.quiet--; } }

  construct(t, args) {
    switch (t.n) {
      case 'int': case 'unsigned': case 'double': case 'float': case 'bool': case 'char': case 'long long': case 'unsigned long long':
        return args.length ? this.conv(args[0], t) : this.defaultValue(t);
      case 'string':
        if (!args.length) return mkStr('');
        if (args[0].k === 'str') return args.length >= 2 && args[1].ty !== undefined ? mkStr(args[0].s.substr(Number(args[1].v), args[2] ? Number(args[2].v) : undefined)) : args[0];
        if (args[0].ty !== undefined && args.length === 2) return mkStr(V.chr(args[1].v).repeat(Number(args[0].v)));
        if (args[0].k === 'it') return mkStr(this.itRange(args[0], args[1]).map((x) => V.chr(x.v)).join(''));
        return mkStr('');
      case 'user': return this.constructClass(this.classes.get(t.cls), args.map((a) => (a.k === 'obj' ? a : a)));
      case 'ptr': return args.length ? this.conv(args[0], t) : NULLP;
      case 'pair': {
        const o = this.newObj(t);
        if (args.length === 2) { o.f.first = this.conv(this.copyVal(args[0]), t.a[0]); o.f.second = this.conv(this.copyVal(args[1]), t.a[1]); }
        else if (args.length === 1 && args[0].kind === 'pair') { o.f.first = this.copyVal(args[0].f.first); o.f.second = this.copyVal(args[0].f.second); }
        else { o.f.first = this.defaultValue(t.a[0]); o.f.second = this.defaultValue(t.a[1]); }
        return o;
      }
      case 'function': return args.length && args[0].k === 'fn' ? args[0] : { k: 'fn', def: null };
      case 'iterator': return args[0] || { k: 'it', c: null, i: 0 };
      default: return this.constructContainer(t, args);
    }
  }
  makeInit(type, init) {
    if (!init) return this.defaultValue(type);
    if (init.t === 'ArgumentList') {
      const hint = type.n === 'user' ? null : null;
      void hint;
      return this.construct(type, init.c.map((a) => this.ev(a)));
    }
    if (init.t === 'InitializerList') return this.evalInit(init, type);
    if (init.t === 'DefaultInit') return this.defaultValue(type);
    const v = this.ev(init, type);
    if (type.n === 'user' && v.k === 'obj' && v.cls !== type.cls) return this.constructClass(this.classes.get(type.cls), [v]);
    return this.conv(this.copyVal(v), type);
  }
  evalInit(n, type) {
    const els = n.c;
    if (!type || type.n === 'auto') {
      const o = { k: 'obj', kind: 'vector', id: this.nid(), T: { n: 'vector', a: [PT.auto] }, items: els.map((e) => this.copyVal(this.ev(e))) };
      return o;
    }
    switch (type.n) {
      case 'int': case 'unsigned': case 'double': case 'float': case 'bool': case 'char': case 'long long': case 'unsigned long long':
        return els.length ? this.conv(this.ev(els[0]), type) : this.defaultValue(type);
      case 'string': return els.length ? mkStr(els.map((e) => { const x = this.ev(e); return x.k === 'str' ? x.s : V.chr(x.v); }).join('')) : mkStr('');
      case 'vector': case 'deque': case 'stack': case 'queue': case 'priority_queue': {
        const o = this.newObj(type);
        const et = type.a[0] || PT.auto;
        if (type.n === 'priority_queue') { for (const e of els) this.pqPush(o, this.conv(this.copyVal(this.ev(e, et)), et)); return o; }
        for (const e of els) o.items.push(this.conv(this.copyVal(this.ev(e, et)), et));
        return o;
      }
      case 'array': {
        const o = this.newObj(type);
        const et = type.a[0];
        const len = type.len != null ? type.len : type.lenNode ? this.evalLen(type) : els.length;
        for (let i = 0; i < len; i++) o.items.push(i < els.length ? this.conv(this.copyVal(this.ev(els[i], et)), et) : this.defaultValue(et));
        if (type.lenNode === null || (type.lenNode === undefined && type.len == null)) type = o.T = { n: 'array', a: [et], len };
        return o;
      }
      case 'set': {
        const o = this.newObj(type);
        for (const e of els) this.setInsert(o, this.conv(this.copyVal(this.ev(e, type.a[0])), type.a[0]));
        return o;
      }
      case 'map': {
        const o = this.newObj(type);
        const pt = { n: 'pair', a: [type.a[0], type.a[1]] };
        for (const e of els) { const p = this.ev(e, pt); this.mapPut(o, this.conv(this.copyVal(p.f.first), type.a[0]), this.conv(this.copyVal(p.f.second), type.a[1])); }
        return o;
      }
      case 'pair': {
        const o = this.newObj(type);
        o.f.first = els[0] ? this.conv(this.copyVal(this.ev(els[0], type.a[0])), type.a[0]) : this.defaultValue(type.a[0]);
        o.f.second = els[1] ? this.conv(this.copyVal(this.ev(els[1], type.a[1])), type.a[1]) : this.defaultValue(type.a[1]);
        return o;
      }
      case 'user': {
        const cls = this.classes.get(type.cls);
        const ctorOk = cls.ctors.length > 0;
        const args = els.map((e, i) => {
          const hint = ctorOk ? null : (cls.fields[i] && cls.fields[i].ty);
          return this.ev(e, hint);
        });
        return this.constructClass(cls, args);
      }
      case 'ptr': return els.length ? this.conv(this.ev(els[0]), type) : NULLP;
      default: this.unsupported('تهيئة بقوسين {} لهذا النوع', 'brace init for ' + type.n);
    }
  }

  // ---------- statements ----------
  execBlock(stmts) {
    const f = this.frame;
    const saved = f.scope;
    f.scope = new Scope(saved);
    try {
      for (let i = 0; i < stmts.length; i++) {
        const r = this.execStmt(stmts[i]);
        if (r) return r;
      }
    } finally { f.scope = saved; }
    return undefined;
  }
  truthy(v) {
    if (v.ty !== undefined) return typeof v.v === 'bigint' ? v.v !== 0n : v.v !== 0;
    if (v.k === 'ptr') return v.t !== null;
    if (v.k === 'stream') return v.ok;
    return true;
  }
  execStmt(n) {
    switch (n.t) {
      case 'ExpressionStatement': this.step(n); if (n.c.length) this.evalExpr(n.c[0]); return undefined;
      case 'ReturnStatement': {
        this.step(n);
        const ex = n.c[1];
        let v;
        if (ex) {
          const rt = this.frame.def && this.frame.def.ret;
          v = this.evalExpr(ex, rt && rt.n !== 'auto' ? rt : null);
          if (v.k === 'obj') v = this.copyVal(v);
        }
        return { c: 'r', v, line: n.line };
      }
      case 'CompoundStatement': {
        const f = this.frame, saved = f.scope, st = n.c;
        f.scope = new Scope(saved);
        for (let i = 0; i < st.length; i++) {
          const r = this.execStmt(st[i]);
          if (r) { f.scope = saved; return r; }
        }
        f.scope = saved;
        return undefined;
      }
      case 'IfStatement': {
        let ci = n.ci;
        if (ci === undefined) { ci = n.ci = n.c.findIndex((z) => z.t === 'ConditionClause'); n.ei = n.c.findIndex((z) => z.t === 'else'); }
        const cond = n.c[ci];
        if (cond.c[0].t === 'Declaration') return this.execRare(n);
        this.step(n);
        const nx = this.truthy(this.evalExpr(cond.c[0])) ? n.c[ci + 1] : n.ei >= 0 ? n.c[n.ei + 1] : null;
        return nx ? this.execStmt(nx) : undefined;
      }
      default: return this.execRare(n);
    }
  }
  execRare(n) {
    switch (n.t) {
      case 'CompoundStatement': return this.execBlock(n.c);
      case 'ExpressionStatement': this.step(n); if (n.c.length) this.ev(n.c[0]); return undefined;
      case 'Declaration': this.step(n); this.execDecl(n); return undefined;
      case 'BraceDecl': this.step(n); this.execBraceDecl(n); return undefined;
      case 'ReturnStatement': {
        this.step(n);
        const ex = n.c.find((z) => z.t !== 'return');
        let v;
        if (ex) {
          const rt = this.frame.def && this.frame.def.ret;
          v = this.copyVal(this.ev(ex, rt && rt.n !== 'auto' ? rt : null));
        }
        return { c: 'r', v, line: n.line };
      }
      case 'IfStatement': {
        this.step(n);
        const cond = n.c.find((z) => z.t === 'ConditionClause');
        const ci = n.c.indexOf(cond);
        const ei = n.c.findIndex((z) => z.t === 'else');
        const saved = this.frame.scope;
        this.frame.scope = new Scope(saved);
        try {
          const ok = this.evalCond(cond);
          if (ok) return this.execStmt(n.c[ci + 1]);
          if (ei >= 0) return this.execStmt(n.c[ei + 1]);
        } finally { this.frame.scope = saved; }
        return undefined;
      }
      case 'ForStatement': return this.execFor(n);
      case 'ForRangeLoop': return this.execRange(n);
      case 'WhileStatement': {
        const cond = n.c.find((z) => z.t === 'ConditionClause'), body = n.c[n.c.length - 1];
        for (;;) {
          this.step(n);
          if (!this.evalCond(cond)) break;
          const r = this.execStmt(body);
          if (r) { if (r === BREAK) break; if (r === CONT) continue; return r; }
        }
        return undefined;
      }
      case 'DoStatement': {
        const body = n.c.find((z, i) => i > 0 && n.c[i - 1].t === 'do'), cond = n.c[n.c.length - 1];
        for (;;) {
          this.step(n);
          const r = this.execStmt(body);
          if (r) { if (r === BREAK) break; if (r !== CONT) return r; }
          this.curLine = cond.line;
          if (!this.truthy(this.ev(cond))) break;
        }
        return undefined;
      }
      case 'BreakStatement': this.step(n); return BREAK;
      case 'ContinueStatement': this.step(n); return CONT;
      case 'SwitchStatement': return this.execSwitch(n);
      case 'ExpressionStatementEmpty': return undefined;
      case 'StructSpecifier': case 'ClassSpecifier': case 'TypeDefinition': case 'AliasDeclaration': case 'UsingDeclaration': case 'EnumSpecifier': case 'Preproc': case 'Define': case 'comment': case 'LineComment': case 'BlockComment':
        return undefined;
      case 'Error': this.fail('syntax', 'Syntax error', 'خطأ في الصياغة', n.line); break;
      default:
        if (n.t.endsWith('Comment')) return undefined;
        this.unsupported('العبارة ' + n.t, 'statement ' + n.t);
    }
    return undefined;
  }
  evalCond(cond) {
    const e = cond.c[0];
    if (e.t === 'Declaration') {
      this.execDecl(e);
      const d = e.c[e.c.length - 1];
      const name = d.t === 'InitDeclarator' ? d.c[0].x : d.x;
      return this.truthy(this.lookupLv(name).get());
    }
    return this.truthy(this.ev(e));
  }
  execFor(n) {
    const f = this.frame;
    const saved = f.scope;
    f.scope = new Scope(saved);
    try {
      this.step(n);
      if (n.init) { if (n.init.t === 'Declaration') this.execDecl(n.init); else this.ev(n.init.t === 'ExpressionStatement' ? n.init.c[0] : n.init); }
      for (;;) {
        if (n.cond && !this.truthy(this.ev(n.cond))) break;
        const r = this.execStmt(n.body);
        if (r && r !== CONT) { if (r === BREAK) break; return r; }
        if (n.upd) this.ev(n.upd);
        this.step(n);
      }
    } finally { f.scope = saved; }
    return undefined;
  }
  execRange(n) {
    const f = this.frame;
    const saved = f.scope;
    const body = n.c[n.c.length - 1], iter = n.c[n.c.length - 2], decl = n.c[n.c.length - 3];
    const specs = n.c.slice(1, n.c.length - 3);
    const isAuto = specs.some((z) => z.t === 'auto');
    const baseT = isAuto ? PT.auto : this.typeFromSpecs(specs);
    const ref = decl.t === 'ReferenceDeclarator';
    const target = ref ? decl.c[decl.c.length - 1] : decl;
    f.scope = new Scope(saved);
    try {
      this.step(n);
      let seq = this.ev(iter);
      if (seq.k === 'ptr') seq = seq.t;
      let items;
      if (seq.k === 'str') items = Array.from(seq.s, (ch) => ({ ty: 'char', v: ch.charCodeAt(0) & 255 }));
      else if (seq.k === 'obj' && seq.items && seq.kind !== 'stack' && seq.kind !== 'queue' && seq.kind !== 'pq') items = seq.items.slice();
      else this.unsupported('range-for على هذا النوع', 'range-for over this type');
      const lvOf = (i, arr) => (seq.k === 'obj' ? new FLv(seq.items, i) : new Var(arr[i]));
      for (let i = 0; i < items.length; i++) {
        const sc = new Scope(saved);
        f.scope = sc;
        const itemLv = seq.k === 'obj' && ref ? lvOf(i, items) : null;
        const item = seq.k === 'obj' ? seq.items[i] : items[i];
        if (target.t === 'StructuredBindingDeclarator') {
          const names = target.c.map((z) => z.x);
          const o = item;
          const keys = o.kind === 'pair' ? ['first', 'second'] : Object.keys(o.f);
          names.forEach((nm, j) => {
            if (ref) sc.vars.set(nm, new FLv(o.f, keys[j]));
            else sc.vars.set(nm, new Var(this.copyVal(o.f[keys[j]])));
          });
        } else if (ref) sc.vars.set(target.x, itemLv || new Var(item));
        else {
          let v = this.copyVal(item);
          if (!isAuto) v = this.conv(v, baseT);
          sc.vars.set(target.x, new Var(v));
        }
        const r = this.execStmt(body);
        if (r && r !== CONT) { if (r === BREAK) break; return r; }
        if (i + 1 < items.length) this.step(n);
      }
    } finally { f.scope = saved; }
    return undefined;
  }
  execSwitch(n) {
    this.step(n);
    const cond = this.ev(n.c.find((z) => z.t === 'ConditionClause').c[0]);
    const body = n.c[n.c.length - 1];
    const cases = body.c.filter((z) => z.t === 'CaseStatement');
    let start = -1;
    for (let i = 0; i < cases.length; i++) {
      const cs = cases[i];
      if (cs.c[0].t === 'default') continue;
      const cv = this.ev(cs.c[1]);
      if (this.eqVals(cond, cv)) { start = i; break; }
    }
    if (start < 0) start = cases.findIndex((cs) => cs.c[0].t === 'default');
    if (start < 0) return undefined;
    const f = this.frame, saved = f.scope;
    f.scope = new Scope(saved);
    try {
      for (let i = start; i < cases.length; i++) {
        const cs = cases[i];
        const stmts = cs.c.slice(cs.c[0].t === 'default' ? 1 : 2);
        for (const s of stmts) {
          const r = this.execStmt(s);
          if (r) { if (r === BREAK) return undefined; return r; }
        }
      }
    } finally { f.scope = saved; }
    return undefined;
  }
  execBraceDecl(n) {
    const specs = n.c;
    const ty = this.typeFromSpecs(specs);
    const synth = { t: 'InitializerList', c: n.items, line: n.line };
    this.frame.scope.vars.set(n.name, new Var(this.evalInit(synth, ty)));
  }
  execDecl(n, isGlobal) {
    const di = n.c.findIndex((z) => DECL_KINDS.has(z.t));
    if (di < 0) {
      // struct definition only, or enum etc.
      return;
    }
    const specNodes = n.c.slice(0, di);
    const isStatic = specNodes.some((z) => (z.t === 'StorageClassSpecifier' && z.x === 'static') || z.t === 'static');
    const specs = specNodes.filter((z) => z.t !== 'StructSpecifier' && z.t !== 'ClassSpecifier' || true);
    const base = this.typeFromSpecs(specs);
    const scope = this.frame.scope;
    for (const d of n.c.slice(di)) {
      let target = d, init = null;
      if (d.t === 'InitDeclarator') { target = d.c[0]; init = d.c[1]; }
      if (target.t === 'FunctionDeclarator') {
        // most vexing parse: `vector<int> v(n);` -> constructor call, unless it looks like a prototype
        if (isGlobal) continue;
        const plist = target.c.find((z) => z.t === 'ParameterList');
        const ok = plist && plist.c.every((p) => p.t === 'ParameterDeclaration' && p.c.length === 1 && p.c[0].t === 'TypeIdentifier');
        if (!ok) continue;
        const nameN = target.c[0];
        const args = plist.c.map((p) => ({ t: 'Identifier', x: p.c[0].x, line: p.line, c: [] }));
        scope.vars.set(nameN.x, new Var(this.construct(base, args.map((a) => this.ev(a)))));
        continue;
      }
      if (isStatic && this.statics.has(d)) { const info0 = this.declInfo(target, base); scope.vars.set(info0.name, this.statics.get(d)); continue; }
      const info = this.declInfo(target, base);
      if (info.bind) {
        const ref = !!info.ref;
        const v = ref ? (this.tryLv(init) || new Var(this.ev(init))).get() : this.copyVal(this.ev(init));
        const keys = v.kind === 'pair' ? ['first', 'second'] : Object.keys(v.f);
        info.bind.forEach((nm, j) => scope.vars.set(nm, ref ? new FLv(v.f, keys[j]) : new Var(this.copyVal(v.f[keys[j]]))));
        continue;
      }
      let ty = info.ty;
      let lv;
      if (info.ref) {
        lv = this.tryLv(init) || new Var(this.ev(init, ty.n === 'auto' ? null : ty));
        if (ty.n !== 'auto' && isPrim(lv.get()) && PRIMS.has(ty.n) && lv.get().ty !== ty.n) lv = new Var(cast(lv.get(), ty.n));
      } else if (ty.n === 'auto') {
        if (!init) this.fail('runtime', 'auto without initializer', 'لا يمكن استنتاج النوع auto بدون قيمة ابتدائية');
        if (init.t === 'InitializerList' && init.c.length !== 1) this.unsupported('auto مع قوسين {}', 'auto with braces');
        if (init.t === 'ArgumentList' || init.t === 'InitializerList') lv = new Var(this.copyVal(this.ev(init.c[0])));
        else lv = new Var(this.copyVal(this.ev(init)));
      } else {
        if (ty.n === 'array' && !ty.lenNode && init && init.t === 'InitializerList') ty = { n: 'array', a: ty.a, len: init.c.length };
        lv = new Var(this.makeInit(ty, init));
      }
      if (isStatic) this.statics.set(d, lv);
      scope.vars.set(info.name, lv);
    }
  }

  // ---------- name lookup ----------
  lookupLv(name) {
    const f = this.frame, th = f.thisObj;
    for (let s = f.scope; s; s = s.parent) {
      if (s.isGlobal && th && th.f && name in th.f) return new FLv(th.f, name);
      const v = s.vars.get(name);
      if (v) return v;
    }
    return null;
  }
  constValue(name) {
    if (this.macros.has(name)) return this.ev(this.macros.get(name));
    if (name === 'cout') return this.cout;
    if (name === 'cin') return this.cin;
    if (name === 'cerr' || name === 'clog') return this.cerr;
    return V.CONSTS[name];
  }

  tryLv(n) {
    switch (n.t) {
      case 'Identifier': case 'SubscriptExpression': case 'FieldExpression': case 'ParenthesizedExpression': return this.evalLv(n);
      case 'Ptr': return n.op === '*' ? this.evalLv(n) : null;
      case 'CallExpression': {
        const c = n.c[0];
        if (c.t === 'FieldExpression' && ['back', 'front', 'at', 'top'].includes(c.c[1].x)) return this.evalLv(n);
        return null;
      }
      default: return null;
    }
  }
  evalLv(n) {
    switch (n.t) {
      case 'Identifier': {
        const lv = this.lookupLv(n.x);
        if (lv) return lv;
        const cv = this.constValue(n.x);
        if (cv !== undefined) return new Var(cv);
        if (this.fns.has(n.x)) return new Var({ k: 'fn', def: this.fns.get(n.x) });
        this.fail('runtime', `'${n.x}' was not declared in this scope`, `المتغير ${n.x} غير معرّف في هذا النطاق`, n.line);
        break;
      }
      case 'ParenthesizedExpression': return this.evalLv(n.c[0]);
      case 'SubscriptExpression': {
        const bl = this.tryLv(n.c[0]);
        let bv = bl ? bl.get() : this.ev(n.c[0]);
        const iv = this.ev(n.c[1]);
        if (bv.k === 'ptr') { if (!bv.t) this.fail('runtime', 'Null pointer dereference', AR.nullp); bv = bv.t; }
        if (bv.k === 'str') {
          const i = Number(iv.v);
          if (i < 0 || i > bv.s.length) this.fail('runtime', 'string index out of range', AR.oob(i, bv.s.length));
          return {
            get: () => ({ ty: 'char', v: i < bv.s.length ? bv.s.charCodeAt(i) & 255 : 0 }),
            set: (x) => { const s = bl.get().s; bl.set(mkStr(s.slice(0, i) + V.chr(x.v) + s.slice(i + 1))); },
          };
        }
        if (bv.k === 'obj') {
          if (bv.kind === 'map') return this.mapIndexLv(bv, iv);
          if (bv.items && (bv.kind === 'vector' || bv.kind === 'array' || bv.kind === 'deque')) {
            const i = Number(iv.v);
            if (i < 0 || i >= bv.items.length) this.fail('runtime', 'Index out of range', AR.oob(i, bv.items.length), n.line);
            return new FLv(bv.items, i);
          }
          if (bv.kind === 'struct') {
            const defs = this.classes.get(bv.cls).methods.get('operator[]');
            if (defs) { const r = this.callFunction(defs[0], [iv], bv, null); return new Var(r); }
          }
        }
        this.unsupported('الفهرسة [] على هذا النوع', '[] on this type');
        break;
      }
      case 'FieldExpression': {
        let b = this.ev(n.c[0]);
        const name = n.c[1].x;
        b = this.derefObj(b, n);
        if (b.f && name in b.f) return new FLv(b.f, name);
        this.fail('runtime', `No member named '${name}'`, `لا يوجد عضو باسم ${name}`, n.line);
        break;
      }
      case 'Ptr': {
        if (n.op === '*') {
          const p = this.ev(n.c[0]);
          return this.derefLv(p, n);
        }
        return new Var(this.ev(n));
      }
      case 'CallExpression': return this.callLv(n);
      default: return new Var(this.ev(n));
    }
    return null;
  }
  derefObj(b, n) {
    if (b.k === 'ptr') {
      if (!b.t) this.fail('runtime', 'Null pointer dereference', AR.nullp, n && n.line);
      b = isLv(b.t) && b.t.k !== 'obj' ? b.t.get() : b.t;
    } else if (b.k === 'it') b = this.itDeref(b);
    return b;
  }
  derefLv(p, n) {
    if (p.k === 'it') return this.itLv(p);
    if (p.k !== 'ptr') {
      if (p.k === 'obj' && p.kind === 'struct') return new Var(p);
      this.fail('runtime', 'Cannot dereference non-pointer', 'لا يمكن استخدام * على قيمة ليست مؤشرا', n && n.line);
    }
    if (!p.t) this.fail('runtime', 'Null pointer dereference', AR.nullp, n && n.line);
    const t = p.t;
    if (t.k === 'obj' && t.kind === 'cell') return t;
    if (t.k === 'obj') {
      if (t.kind === 'array') return new FLv(t.items, 0);
      return { get: () => t, set: (x) => this.assign(new Var(t), x) };
    }
    return t;
  }

  // ---------- expressions ----------
  // Hot paths are inlined here (no per-node helper frames): deep C++ recursion nests these JS frames.
  evalExpr(n, hint) {
    switch (n.t) {
      case 'Number': return n.val || (n.val = parseNumber(n.x));
      case 'Identifier': { const lv = this.lookupLv(n.x); return lv ? lv.get() : this.evalLv(n).get(); }
      case 'ParenthesizedExpression': return this.evalExpr(n.c[0], hint);
      case 'Bin': {
        if (n.op === '&&' || n.op === '||') return this.logic(n);
        const a = this.evalExpr(n.c[0]);
        if (a.k === 'stream') return this.streamOp(n, a);
        const b = this.evalExpr(n.c[1]);
        return a.ty !== undefined && b.ty !== undefined ? binop(n.op, a, b, this.errCb) : this.binValues(n.op, a, b, n);
      }
      case 'Cond': return this.truthy(this.evalExpr(n.c[0])) ? this.evalExpr(n.c[1], hint) : this.evalExpr(n.c[2], hint);
      case 'CallExpression': {
        const defs = this.fastDefs(n);
        return defs !== null ? this.callUser(defs, n.c[1].c, this._th) : this.callSlow(n, hint);
      }
      default: return this.evalRare(n, hint);
    }
  }
  logic(n) {
    if (n.op === '&&') return mkBool(this.truthy(this.evalExpr(n.c[0])) && this.truthy(this.evalExpr(n.c[1])));
    return mkBool(this.truthy(this.evalExpr(n.c[0])) || this.truthy(this.evalExpr(n.c[1])));
  }
  streamOp(n, a) {
    if (n.op === '<<') return this.streamOut(a, n.c[1]);
    if (n.op === '>>') return this.streamIn(a, n.c[1]);
    return this.binValues(n.op, a, this.evalExpr(n.c[1]), n);
  }
  fastDefs(n) {
    const callee = n.c[0];
    if (callee.t !== 'Identifier') return null;
    const nm = callee.x, fr = this.frame, th = fr.thisObj;
    if (this.lookupLv(nm)) return null;
    if (th) { const m = this.classes.get(th.cls).methods.get(nm); if (m !== undefined) { this._th = th; return m; } }
    const defs = this.fns.get(nm);
    if (defs !== undefined && !(fr.def && fr.def.cls)) { this._th = null; return defs; }
    return null;
  }
  callSlow(n, hint) {
    const callee = n.c[0];
    if (callee.t === 'Identifier') return this.callByName(callee.x, n.c[1].c, n, hint);
    if (callee.t === 'FieldExpression') return this.evalMethodCall(callee, n.c[1].c, n, hint);
    return this.evalRare(n, hint);
  }
  evalRare(n, hint) {
    switch (n.t) {
      case 'Number': return n.val || (n.val = parseNumber(n.x));
      case 'CharLiteral': return n.val || (n.val = { ty: 'char', v: unescape(n.x.slice(1, -1)).charCodeAt(0) & 255 });
      case 'String': return n.val || (n.val = mkStr(unescape(n.x.slice(1, -1))));
      case 'ConcatenatedString': return mkStr(n.c.map((z) => this.ev(z).s).join(''));
      case 'true': case 'True': return mkBool(true);
      case 'false': case 'False': return mkBool(false);
      case 'nullptr': return NULLP;
      case 'this': { const t = this.frame.thisObj; return t ? { k: 'ptr', t } : NULLP; }
      case 'Identifier': {
        const lv = this.lookupLv(n.x);
        if (lv) return lv.get();
        return this.evalLv(n).get();
      }
      case 'ParenthesizedExpression': return this.evalExpr(n.c[0], hint);
      case 'Bin': return this.evalBin(n);
      case 'Un': return this.evalUn(n);
      case 'Ptr': return this.evalPtr(n);
      case 'Assign': return this.evalAssign(n);
      case 'Update': return this.evalUpdate(n);
      case 'Cond': return this.truthy(this.ev(n.c[0])) ? this.evalExpr(n.c[1], hint) : this.evalExpr(n.c[2], hint);
      case 'Comma': { let r; for (const c of n.c) r = this.ev(c); return r; }
      case 'CallExpression': return this.evalCall(n, hint);
      case 'SubscriptExpression': {
        const bv = this.ev(n.c[0]);
        if (bv.k === 'obj' && (bv.kind === 'vector' || bv.kind === 'array' || bv.kind === 'deque')) {
          const iv = this.ev(n.c[1]);
          const i = Number(iv.v);
          if (i < 0 || i >= bv.items.length) this.fail('runtime', 'Index out of range', AR.oob(i, bv.items.length), n.line);
          return bv.items[i];
        }
        return this.evalLv(n).get();
      }
      case 'FieldExpression': {
        const b = this.derefObj(this.ev(n.c[0]), n);
        const name = n.c[1].x;
        if (b && b.f && name in b.f) return b.f[name];
        this.fail('runtime', `No member named '${name}'`, `لا يوجد عضو باسم ${name}`, n.line);
        break;
      }
      case 'CastExpression': return this.castTo(this.ev(n.c[1]), this.typeFromNode(n.c[0]));
      case 'SizeofExpression': return this.evalSizeof(n);
      case 'NewExpression': return this.evalNew(n);
      case 'DeleteExpression': this.ev(n.c[n.c.length - 1]); return VOID;
      case 'LambdaExpression': return this.makeLambda(n);
      case 'InitializerList': return this.evalInit(n, hint);
      case 'ScopedIdentifier': case 'ScopedNamespaceIdentifier': {
        const last = n.c[n.c.length - 1].x;
        const lv = this.lookupLv(last);
        if (n.c[0] && n.c[0].x === 'string' && last === 'npos') return { ty: 'unsigned long long', v: V.NPOS };
        if (last === 'npos') return { ty: 'unsigned long long', v: V.NPOS };
        if (lv) return lv.get();
        const cv = this.constValue(last);
        if (cv !== undefined) return cv;
        if (this.fns.has(last)) return { k: 'fn', def: this.fns.get(last) };
        this.unsupported('الاسم ' + n.x, 'name ' + n.x);
        break;
      }
      case 'DefaultInit': return hint ? this.defaultValue(hint) : VOID;
      case 'TemplateFunction': return this.templFnValue(n);
      case 'Error': this.fail('syntax', 'Syntax error', 'خطأ في الصياغة', n.line); break;
      default: this.unsupported('التعبير ' + n.t, 'expression ' + n.t);
    }
    return VOID;
  }
  castTo(v, t) {
    if (t.n === 'auto') return v;
    if (PRIMS.has(t.n)) {
      if (v.ty !== undefined) return cast(v, t.n);
      if (v.k === 'ptr' && t.n === 'bool') return mkBool(v.t !== null);
      if (v.k === 'str' && t.n === 'char') return { ty: 'char', v: 0 };
      return this.fail('runtime', 'Invalid cast', 'تحويل غير صالح بين الأنواع');
    }
    return this.conv(v, t);
  }
  evalSizeof(n) {
    const a = n.c.find((z) => z.t !== 'sizeof');
    if (a.t === 'TypeDescriptor' && a.c[0].t === 'TypeIdentifier' && this.lookupLv(a.c[0].x)) {
      let v = this.lookupLv(a.c[0].x).get();
      for (const z of a.c.slice(1)) if (z.t === 'AbstractArrayDeclarator' && v.items) v = v.items[0];
      return { ty: 'unsigned long long', v: BigInt(this.sizeOfVal(v)) };
    }
    if (a.t === 'TypeDescriptor') return { ty: 'unsigned long long', v: BigInt(this.sizeOfType(this.typeFromNode(a))) };
    const v = this.ev(a);
    return { ty: 'unsigned long long', v: BigInt(this.sizeOfVal(v)) };
  }
  sizeOfType(t) {
    if (t.n === 'array') return this.evalLen(t) * this.sizeOfType(t.a[0]);
    if (t.n === 'user') return Math.max(1, this.classes.get(t.cls).fields.reduce((s, f) => s + this.sizeOfType(f.ty), 0));
    return V.sizeofTy(t.n);
  }
  sizeOfVal(v) {
    if (v.ty !== undefined) return V.sizeofTy(v.ty);
    if (v.k === 'obj' && v.kind === 'array') return v.items.length * (v.items[0] ? this.sizeOfVal(v.items[0]) : 4);
    if (v.k === 'str') return 32;
    return 8;
  }
  evalNew(n) {
    const specs = n.c.filter((z) => z.t !== 'new' && z.t !== 'ArgumentList' && z.t !== 'NewDeclarator' && z.t !== 'InitializerList' && !QUAL.has(z.t));
    const t = this.typeFromSpecs(specs);
    const decl = n.c.find((z) => z.t === 'NewDeclarator');
    if (decl) {
      const len = Number(this.ev(decl.c[0]).v);
      const o = this.newObj({ n: 'array', a: [t], len });
      for (let i = 0; i < len; i++) o.items.push(this.defaultValue(t));
      return { k: 'ptr', t: o };
    }
    const al = n.c.find((z) => z.t === 'ArgumentList' || z.t === 'InitializerList');
    let v;
    if (al && al.t === 'ArgumentList') v = this.construct(t, al.c.map((a) => this.ev(a)));
    else if (al) v = this.evalInit(al, t);
    else v = this.defaultValue(t);
    if (v.k === 'obj') return { k: 'ptr', t: v };
    const cell = { k: 'obj', kind: 'cell', id: this.nid(), T: t, v, get() { return this.v; }, set(x) { this.v = x; } };
    return { k: 'ptr', t: cell };
  }
  makeLambda(n) {
    const spec = n.c.find((z) => z.t === 'LambdaCaptureSpecifier');
    const decl = n.c.find((z) => z.t === 'AbstractFunctionDeclarator');
    const body = n.c.find((z) => z.t === 'CompoundStatement');
    if (!n.lam) {
      const plist = decl && decl.c.find((z) => z.t === 'ParameterList');
      const params = plist ? plist.c.filter((p) => p.t === 'ParameterDeclaration' || p.t === 'OptionalParameterDeclaration').map((p) => this.parseParam(p)) : [];
      const tr = decl && decl.c.find((z) => z.t === 'TrailingReturnType');
      n.lam = { params, required: params.filter((p) => !p.def).length, body, node: n, ret: tr ? this.typeFromNode(tr.c[0]) : null, cls: null, name: 'λ', inits: [] };
      const caps = spec.x.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
      n.caps = caps;
      const names = new Set();
      const walk = (z) => { if (z.t === 'Identifier') names.add(z.x); for (const k of z.c) walk(k); };
      walk(body);
      n.names = names;
    }
    const caps = n.caps;
    const def = caps.find((c) => c === '=' || c === '&');
    let scope;
    if (!caps.length) scope = this.global;
    else if (def === '&' || (!def && caps.every((c) => c.startsWith('&') || c === 'this'))) {
      scope = new Scope(this.frame.scope);
      for (const c of caps) if (c !== '&' && c !== 'this' && !c.startsWith('&')) { const lv = this.lookupLv(c); if (lv) scope.vars.set(c, new Var(this.copyVal(lv.get()))); }
    } else {
      scope = new Scope(this.global);
      if (def === '=') for (const nm of n.names) { const lv = this.lookupLv(nm); if (lv) scope.vars.set(nm, new Var(this.copyVal(lv.get()))); }
      for (const c of caps) {
        if (c === '=' || c === '&' || c === 'this') continue;
        if (c.startsWith('&')) { const lv = this.lookupLv(c.slice(1)); if (lv) scope.vars.set(c.slice(1), lv); } else { const lv = this.lookupLv(c); if (lv) scope.vars.set(c, new Var(this.copyVal(lv.get()))); }
      }
    }
    return { k: 'fn', lam: n.lam, scope, thisObj: this.frame.thisObj };
  }

  evalUn(n) {
    const v = this.ev(n.c[0]);
    switch (n.op) {
      case '-': if (v.ty === undefined) this.unsupported('عامل - على هذا النوع', 'unary - on this type'); return negate(v);
      case '+': return v.ty === 'char' || v.ty === 'bool' ? cast(v, 'int') : v;
      case '!': return mkBool(!this.truthy(v));
      case '~': return bitnot(v);
    }
    this.unsupported('العامل ' + n.op, 'operator ' + n.op);
    return VOID;
  }
  evalPtr(n) {
    if (n.op === '&') {
      const lv = this.tryLv(n.c[0]) || new Var(this.ev(n.c[0]));
      const cur = lv.get();
      if (cur.k === 'obj' && cur.kind !== 'cell') return { k: 'ptr', t: cur };
      if (cur.k === 'obj' && cur.kind === 'cell') return { k: 'ptr', t: cur };
      return { k: 'ptr', t: lv };
    }
    return this.derefLv(this.ev(n.c[0]), n).get();
  }
  evalAssign(n) {
    const op = n.op;
    const rn = n.c[1];
    if (op === '=') {
      let lv, rv;
      if (rn.t === 'InitializerList') { lv = this.evalLv(n.c[0]); rv = this.ev(rn, this.typeOf(lv.get())); }
      else { rv = this.ev(rn); lv = this.evalLv(n.c[0]); }
      this.assign(lv, rv);
      return lv.get();
    }
    const lv = this.evalLv(n.c[0]);
    const cur = lv.get();
    const rv = this.ev(rn);
    const res = this.binValues(op.slice(0, -1), cur, rv, n);
    this.assign(lv, res);
    return lv.get();
  }
  evalUpdate(n) {
    const lv = this.evalLv(n.c[0]);
    const cur = lv.get();
    const d = n.op === '++' ? 1 : -1;
    let nv;
    if (cur.ty !== undefined) nv = cast(binop('+', cur, mkInt(d), (c) => this.rtErr(c)), cur.ty);
    else if (cur.k === 'it') nv = { ...cur, i: cur.i + (cur.rev ? -d : d), item: undefined };
    else this.unsupported('++/-- على هذا النوع', '++/-- on this type');
    lv.set(nv);
    return n.prefix ? nv : cur;
  }
  evalBin(n) {
    const op = n.op;
    if (op === '&&') return mkBool(this.truthy(this.ev(n.c[0])) && this.truthy(this.ev(n.c[1])));
    if (op === '||') return mkBool(this.truthy(this.ev(n.c[0])) || this.truthy(this.ev(n.c[1])));
    const a = this.ev(n.c[0]);
    if (op === '<<' && a.k === 'stream') return this.streamOut(a, n.c[1]);
    if (op === '>>' && a.k === 'stream') return this.streamIn(a, n.c[1]);
    const b = this.ev(n.c[1]);
    return this.binValues(op, a, b, n);
  }
  binValues(op, a, b, n) {
    if (a.ty !== undefined && b.ty !== undefined) return binop(op, a, b, (c) => this.rtErr(c));
    if (a.k === 'str' || b.k === 'str') {
      if (a.k === 'str' && b.k === 'str') {
        switch (op) {
          case '+': return mkStr(a.s + b.s);
          case '==': return mkBool(a.s === b.s); case '!=': return mkBool(a.s !== b.s);
          case '<': return mkBool(a.s < b.s); case '>': return mkBool(a.s > b.s);
          case '<=': return mkBool(a.s <= b.s); case '>=': return mkBool(a.s >= b.s);
        }
      } else if (op === '+' && a.k === 'str' && b.ty !== undefined) return mkStr(a.s + V.chr(b.v));
      else if (op === '+' && b.k === 'str' && a.ty !== undefined) return mkStr(V.chr(a.v) + b.s);
    }
    if (a.k === 'it' || b.k === 'it') return this.itBin(op, a, b);
    if (a.k === 'ptr' || b.k === 'ptr') {
      const pa = a.k === 'ptr' ? a : (a.v === 0 || a.v === 0n ? NULLP : a), pb = b.k === 'ptr' ? b : (b.v === 0 || b.v === 0n ? NULLP : b);
      if (op === '==') return mkBool(pa.t === pb.t);
      if (op === '!=') return mkBool(pa.t !== pb.t);
      if (a.k === 'ptr' && op === '+' || op === '-') this.unsupported('حساب المؤشرات (pointer arithmetic)', 'pointer arithmetic');
    }
    if (a.k === 'obj') {
      if (a.kind === 'struct') {
        const defs = this.classes.get(a.cls).methods.get('operator' + op);
        if (defs) return this.callFunction(this.pickOverload(defs, [b]), [b], a, null);
        if (op === '>' && this.classes.get(a.cls).methods.has('operator<')) return mkBool(this.lessThan(b, a));
        if (op === '!=' ) return mkBool(!this.eqVals(a, b));
      }
      switch (op) {
        case '==': return mkBool(this.eqVals(a, b));
        case '!=': return mkBool(!this.eqVals(a, b));
        case '<': return mkBool(this.lessThan(a, b));
        case '>': return mkBool(this.lessThan(b, a));
        case '<=': return mkBool(!this.lessThan(b, a));
        case '>=': return mkBool(!this.lessThan(a, b));
      }
    }
    this.unsupported('العملية ' + op + ' على هذه الأنواع', 'operator ' + op + ' on these types');
    return VOID;
  }
  lessThan(a, b) {
    if (a.ty !== undefined && b.ty !== undefined) return a.v < b.v;
    if (a.k === 'str') return a.s < b.s;
    if (a.k === 'obj') {
      if (a.kind === 'pair') {
        if (this.lessThan(a.f.first, b.f.first)) return true;
        if (this.lessThan(b.f.first, a.f.first)) return false;
        return this.lessThan(a.f.second, b.f.second);
      }
      if (a.items) {
        const n = Math.min(a.items.length, b.items.length);
        for (let i = 0; i < n; i++) { if (this.lessThan(a.items[i], b.items[i])) return true; if (this.lessThan(b.items[i], a.items[i])) return false; }
        return a.items.length < b.items.length;
      }
      if (a.kind === 'struct') {
        const defs = this.classes.get(a.cls).methods.get('operator<');
        if (defs) return this.truthy(this.callQuiet({ k: 'fn', def: defs[0], thisObj: a }, [b]));
        this.unsupported('مقارنة كائنات من النوع ' + a.cls + ' بدون operator<', 'comparison without operator<');
      }
    }
    if (a.k === 'ptr') return (a.t ? a.t.id : '') < (b.t ? b.t.id : '');
    return false;
  }
  eqVals(a, b) {
    if (a.ty !== undefined && b.ty !== undefined) return a.v == b.v; // eslint-disable-line eqeqeq
    if (a.k === 'str') return b.k === 'str' && a.s === b.s;
    if (a.k === 'ptr' || b.k === 'ptr') {
      const ta = a.k === 'ptr' ? a.t : (a.v == 0 ? null : a), tb = b.k === 'ptr' ? b.t : (b.v == 0 ? null : b); // eslint-disable-line eqeqeq
      return ta === tb;
    }
    if (a.k === 'obj' && b.k === 'obj') {
      if (a.kind === 'pair') return this.eqVals(a.f.first, b.f.first) && this.eqVals(a.f.second, b.f.second);
      if (a.items) return a.items.length === b.items.length && a.items.every((x, i) => this.eqVals(x, b.items[i]));
      if (a.kind === 'struct') {
        const defs = this.classes.get(a.cls).methods.get('operator==');
        if (defs) return this.truthy(this.callFunction(defs[0], [b], a, null));
        this.unsupported('مقارنة == بدون operator==', 'comparison without operator==');
      }
    }
    if (a.k === 'it' && b.k === 'it') return this.itEq(a, b);
    return a === b;
  }

  // ---------- run ----------
  runMain() {
    const mains = this.fns.get('main');
    if (!mains) this.fail('runtime', 'No main function', 'لا توجد دالة main في البرنامج');
    this.callFunction(mains[0], [], null, null);
  }
}

Interp.prototype.ev = function ev(n, hint) { return this.evalExpr(n, hint); };
installLib(Interp);
export { PT, PRIMS, parseNumber, unescape, QUAL, CONTAINERS };
