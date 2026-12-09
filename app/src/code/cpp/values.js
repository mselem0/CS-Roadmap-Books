// Value model + C++ arithmetic semantics.
// prim  : { ty:'int'|'unsigned'|'long long'|'unsigned long long'|'double'|'float'|'bool'|'char', v:number|bigint }
// str   : { k:'str', s }          (immutable)
// obj   : { k:'obj', kind, id, T, ... }   (vector/array/deque/stack/queue/pq/set/map/pair/struct/cell)
// ptr   : { k:'ptr', t: obj | lvalue | null }
// it    : { k:'it', c, i, rev }   (iterator)
// fn    : { k:'fn', ... }
export class CppError extends Error {
  constructor(kind, en, ar, line) { super(en); this.kind = kind; this.message_en = en; this.message_ar = ar; this.line = line || 0; }
}

export const isPrim = (v) => v !== undefined && v !== null && v.ty !== undefined;
export const mkInt = (v) => ({ ty: 'int', v });
export const mkBool = (b) => ({ ty: 'bool', v: b ? 1 : 0 });
export const mkStr = (s) => ({ k: 'str', s });
export const mkSize = (n) => ({ ty: 'unsigned long long', v: BigInt(n) });
export const NULLP = { k: 'ptr', t: null };
export const VOID = { k: 'void' };

const RK = { bool: 0, char: 0, int: 0, unsigned: 1, 'long long': 2, 'unsigned long long': 3, float: 4, double: 5 };
const RT = ['int', 'unsigned', 'long long', 'unsigned long long', 'float', 'double'];
const isBig = (t) => t === 'long long' || t === 'unsigned long long';
export const NPOS = 18446744073709551615n;

function toI32(v) {
  if (typeof v === 'bigint') return Number(BigInt.asIntN(32, v));
  if (!Number.isInteger(v)) { v = Math.trunc(v); if (!isFinite(v)) return 0; }
  return v | 0;
}
function toBig(v, signed) {
  let b;
  if (typeof v === 'bigint') b = v;
  else { const t = Math.trunc(v); b = isFinite(t) ? BigInt(t) : 0n; }
  return signed ? BigInt.asIntN(64, b) : BigInt.asUintN(64, b);
}

export function cast(x, ty) {
  if (x.ty === ty) return x;
  const v = x.v;
  switch (ty) {
    case 'double': return { ty, v: Number(v) };
    case 'float': return { ty, v: Math.fround(Number(v)) };
    case 'bool': return { ty, v: (typeof v === 'bigint' ? v !== 0n : v !== 0) ? 1 : 0 };
    case 'int': return { ty, v: toI32(v) };
    case 'char': return { ty, v: (toI32(v) << 24) >> 24 };
    case 'unsigned': return { ty, v: toI32(v) >>> 0 };
    case 'long long': return { ty, v: toBig(v, true) };
    case 'unsigned long long': return { ty, v: toBig(v, false) };
  }
  return x;
}

export function truthy(x) { return typeof x.v === 'bigint' ? x.v !== 0n : x.v !== 0; }

export function commonType(a, b) { return RT[Math.max(RK[a.ty], RK[b.ty])]; }

// binary arithmetic / comparison on prims. err(msg) throws a runtime error.
export function binop(op, a, b, err) {
  if (op === '<<' || op === '>>') {
    const lt = RT[Math.min(RK[a.ty], 3)];
    const x = cast(a, lt);
    const n = Number(b.v);
    if (n < 0 || n >= (isBig(lt) ? 64 : 32)) err('shift');
    if (isBig(lt)) {
      const X = x.v, N = BigInt(n);
      const r = op === '<<' ? X << N : X >> N;
      return { ty: lt, v: lt === 'long long' ? BigInt.asIntN(64, r) : BigInt.asUintN(64, r) };
    }
    if (lt === 'unsigned') return { ty: lt, v: (op === '<<' ? x.v << n : x.v >>> n) >>> 0 };
    return { ty: lt, v: op === '<<' ? x.v << n : x.v >> n };
  }
  const rt = commonType(a, b);
  const cmp = op === '<' || op === '>' || op === '<=' || op === '>=' || op === '==' || op === '!=';
  if (rt === 'double' || rt === 'float') {
    const x = Number(a.v), y = Number(b.v);
    let r;
    switch (op) {
      case '+': r = x + y; break;
      case '-': r = x - y; break;
      case '*': r = x * y; break;
      case '/': r = x / y; break;
      case '<': return mkBool(x < y);
      case '>': return mkBool(x > y);
      case '<=': return mkBool(x <= y);
      case '>=': return mkBool(x >= y);
      case '==': return mkBool(x === y);
      case '!=': return mkBool(x !== y);
      default: err('badop:' + op);
    }
    return { ty: rt, v: rt === 'float' ? Math.fround(r) : r };
  }
  const x = cast(a, rt).v, y = cast(b, rt).v;
  if (isBig(rt)) {
    const wrap = rt === 'long long' ? (v) => BigInt.asIntN(64, v) : (v) => BigInt.asUintN(64, v);
    switch (op) {
      case '+': return { ty: rt, v: wrap(x + y) };
      case '-': return { ty: rt, v: wrap(x - y) };
      case '*': return { ty: rt, v: wrap(x * y) };
      case '/': if (y === 0n) err('div0'); return { ty: rt, v: wrap(x / y) };
      case '%': if (y === 0n) err('div0'); return { ty: rt, v: wrap(x % y) };
      case '&': return { ty: rt, v: wrap(x & y) };
      case '|': return { ty: rt, v: wrap(x | y) };
      case '^': return { ty: rt, v: wrap(x ^ y) };
      case '<': return mkBool(x < y);
      case '>': return mkBool(x > y);
      case '<=': return mkBool(x <= y);
      case '>=': return mkBool(x >= y);
      case '==': return mkBool(x === y);
      case '!=': return mkBool(x !== y);
    }
    err('badop:' + op);
  }
  const u = rt === 'unsigned';
  const fix = u ? (v) => v >>> 0 : (v) => v | 0;
  switch (op) {
    case '+': return { ty: rt, v: fix(x + y) };
    case '-': return { ty: rt, v: fix(x - y) };
    case '*': return { ty: rt, v: fix(Math.imul(x, y)) };
    case '/': if (y === 0) err('div0'); return { ty: rt, v: u ? Math.floor(x / y) : Math.trunc(x / y) | 0 };
    case '%': if (y === 0) err('div0'); return { ty: rt, v: fix(x % y) };
    case '&': return { ty: rt, v: fix(x & y) };
    case '|': return { ty: rt, v: fix(x | y) };
    case '^': return { ty: rt, v: fix(x ^ y) };
    case '<': return mkBool(x < y);
    case '>': return mkBool(x > y);
    case '<=': return mkBool(x <= y);
    case '>=': return mkBool(x >= y);
    case '==': return mkBool(x === y);
    case '!=': return mkBool(x !== y);
  }
  void cmp;
  err('badop:' + op);
}

export function negate(a) {
  const t = RT[Math.min(RK[a.ty], 5)];
  const x = cast(a, t);
  if (t === 'double' || t === 'float') return { ty: t, v: -x.v };
  if (isBig(t)) return { ty: t, v: t === 'long long' ? BigInt.asIntN(64, -x.v) : BigInt.asUintN(64, -x.v) };
  return { ty: t, v: t === 'unsigned' ? (-x.v) >>> 0 : (-x.v) | 0 };
}
export function bitnot(a) {
  const t = RT[Math.min(RK[a.ty], 3)];
  const x = cast(a, t);
  if (isBig(t)) return { ty: t, v: t === 'long long' ? BigInt.asIntN(64, ~x.v) : BigInt.asUintN(64, ~x.v) };
  return { ty: t, v: t === 'unsigned' ? (~x.v) >>> 0 : ~x.v };
}

// ---------- formatting ----------
export function fmtG(x, p) {
  if (Number.isNaN(x)) return 'nan';
  if (!Number.isFinite(x)) return x < 0 ? '-inf' : 'inf';
  if (x === 0) return Object.is(x, -0) ? '-0' : '0';
  if (p === 0) p = 1;
  const ex = x.toExponential(p - 1);
  const e = parseInt(ex.slice(ex.indexOf('e') + 1), 10);
  if (e < -4 || e >= p) {
    let m = ex.slice(0, ex.indexOf('e'));
    if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
    const ae = Math.abs(e);
    return m + 'e' + (e < 0 ? '-' : '+') + (ae < 10 ? '0' + ae : ae);
  }
  let f = x.toFixed(Math.max(0, p - 1 - e));
  if (f.includes('.')) f = f.replace(/0+$/, '').replace(/\.$/, '');
  return f;
}
export function fmtFixed(x, p) {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x < 0 ? '-inf' : 'inf';
  if (Math.abs(x) >= 1e21) return BigInt(Math.round(x)).toString() + (p > 0 ? '.' + '0'.repeat(p) : '');
  return x.toFixed(Math.min(p, 100));
}
export function fmtSci(x, p) {
  const ex = x.toExponential(p);
  const i = ex.indexOf('e');
  const e = parseInt(ex.slice(i + 1), 10), ae = Math.abs(e);
  return ex.slice(0, i) + 'e' + (e < 0 ? '-' : '+') + (ae < 10 ? '0' + ae : ae);
}
export function chr(v) { return String.fromCharCode(Number(v) & 255); }

export function showPrim(x, fmt) {
  switch (x.ty) {
    case 'char': return chr(x.v);
    case 'bool': return fmt && fmt.boolalpha ? (x.v ? 'true' : 'false') : x.v ? '1' : '0';
    case 'double': case 'float':
      if (fmt && fmt.fixed) return fmtFixed(x.v, fmt.prec);
      if (fmt && fmt.sci) return fmtSci(x.v, fmt.prec);
      return fmtG(x.v, fmt ? fmt.prec : 6);
    default: return x.v.toString();
  }
}

export function sizeofTy(n) {
  switch (n) {
    case 'char': case 'bool': return 1;
    case 'int': case 'unsigned': case 'float': return 4;
    case 'long long': case 'unsigned long long': case 'double': case 'ptr': return 8;
    case 'string': return 32;
  }
  return 8;
}

// Arabic messages (Latin digits only)
export const AR = {
  div0: 'القسمة على صفر',
  oob: (i, n) => `الفهرس ${i} خارج الحدود (الحجم ${n})`,
  nullp: 'محاولة الوصول عبر مؤشر فارغ (nullptr)',
  stack: 'تجاوز عمق الاستدعاء (stack overflow): الدالة تستدعي نفسها بلا نهاية',
  limit: 'تجاوز الحد الأقصى لعدد الخطوات: على الأرجح حلقة لا نهائية',
};

const I = (v) => ({ ty: 'int', v });
const L = (v) => ({ ty: 'long long', v: BigInt(v) });
export const CONSTS = {
  INT_MAX: I(2147483647), INT_MIN: I(-2147483648), UINT_MAX: { ty: 'unsigned', v: 4294967295 },
  INT32_MAX: I(2147483647), INT32_MIN: I(-2147483648), UINT32_MAX: { ty: 'unsigned', v: 4294967295 },
  LLONG_MAX: L('9223372036854775807'), LLONG_MIN: L('-9223372036854775808'), INT64_MAX: L('9223372036854775807'), INT64_MIN: L('-9223372036854775808'),
  LONG_MAX: L('9223372036854775807'), LONG_MIN: L('-9223372036854775808'),
  ULLONG_MAX: { ty: 'unsigned long long', v: 18446744073709551615n }, UINT64_MAX: { ty: 'unsigned long long', v: 18446744073709551615n },
  SIZE_MAX: { ty: 'unsigned long long', v: 18446744073709551615n },
  SHRT_MAX: I(32767), SHRT_MIN: I(-32768), CHAR_BIT: I(8), CHAR_MAX: I(127), CHAR_MIN: I(-128), RAND_MAX: I(2147483647),
  DBL_MAX: { ty: 'double', v: Number.MAX_VALUE }, DBL_MIN: { ty: 'double', v: 2.2250738585072014e-308 }, DBL_EPSILON: { ty: 'double', v: Number.EPSILON },
  FLT_MAX: { ty: 'float', v: 3.4028234663852886e38 }, INFINITY: { ty: 'double', v: Infinity }, NAN: { ty: 'double', v: NaN },
  M_PI: { ty: 'double', v: Math.PI }, M_E: { ty: 'double', v: Math.E }, M_SQRT2: { ty: 'double', v: Math.SQRT2 },
  NULL: NULLP, EOF: I(-1),
  endl: { k: 'manip', name: 'endl' }, ends: { k: 'manip', name: 'ends' }, flush: { k: 'manip', name: 'flush' },
  fixed: { k: 'manip', name: 'fixed' }, scientific: { k: 'manip', name: 'scientific' }, defaultfloat: { k: 'manip', name: 'defaultfloat' },
  boolalpha: { k: 'manip', name: 'boolalpha' }, noboolalpha: { k: 'manip', name: 'noboolalpha' },
  left: { k: 'manip', name: 'left' }, right: { k: 'manip', name: 'right' },
};
