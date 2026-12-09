// Lezer C++ parse tree -> plain JS AST (normalised), plus syntax / unsupported detection.
import { parser } from '@lezer/cpp';

const SKIP_CHILDREN = new Set(['String', 'CharLiteral', 'Number', 'PreprocArg', 'SystemLibString', 'RawString']);
const UNSUPPORTED = {
  TemplateDeclaration: ['القوالب (templates) المعرّفة من المستخدم', 'user-defined templates'],
  BaseClassClause: ['الوراثة (inheritance)', 'inheritance'],
  GotoStatement: ['goto', 'goto'],
  UnionSpecifier: ['union', 'union'],
  TryStatement: ['الاستثناءات (try/catch)', 'exceptions (try/catch)'],
  ThrowStatement: ['الاستثناءات (throw)', 'exceptions (throw)'],
  NamespaceDefinition: ['تعريف namespace', 'namespace definitions'],
  PreprocFunctionDef: ['الماكروهات ذات المعاملات', 'function-like macros'],
  LabeledStatement: ['goto/labels', 'labels'],
  CoroutineExpression: ['coroutines', 'coroutines'],
  ConceptDefinition: ['concepts', 'concepts'],
};
const BAD_INCLUDES = /<(thread|mutex|future|atomic|condition_variable|fstream|filesystem|regex)>/;

export function parseCpp(src) {
  // `m[{1,2}]` (brace-init as subscript key) trips lezer; rewrite to a builtin call (line numbers unchanged)
  src = src.replace(/\[\s*\{([^{}\n]*)\}\s*\]/g, '[__bp($1)]');
  // `T name{...};` is mis-parsed by lezer (as a function definition); normalise to `T name = {...};`
  const NOT_TYPE = new Set(['struct', 'class', 'enum', 'union', 'namespace', 'else', 'do', 'return', 'case', 'try', 'new', 'typename', 'template', 'throw', 'goto', 'operator', 'public', 'private', 'protected', 'default']);
  src = src.replace(/(?<![\w:.>])([A-Za-z_][\w:]*(?:\s*<[^;(){}=]*?>)?)([\s&*]+)([A-Za-z_]\w*)(\s*)\{/g, (m, t, sp, name, ws) => (NOT_TYPE.has(t) || NOT_TYPE.has(name) || t.endsWith(':') ? m : `${t}${sp}${name} = {`));
  const tree = parser.parse(src);
  const lineStarts = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) lineStarts.push(i + 1);
  const lineOf = (pos) => {
    let lo = 0, hi = lineStarts.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lineStarts[m] <= pos) lo = m; else hi = m - 1; }
    return lo + 1;
  };
  let unsup = null;
  const errs = [], braceRanges = [];

  function mk(t, n, c, x) { return { t, s: n.from, e: n.to, line: lineOf(n.from), endLine: lineOf(Math.max(n.from, n.to - 1)), c: c || [], x }; }

  function conv(n) {
    const name = n.name;
    if (n.type.isError) { errs.push({ pos: n.from, line: lineOf(n.from) }); return mk('Error', n); }
    if (name === 'UserDefinedLiteral') { errs.push({ pos: n.from, line: lineOf(n.from) }); return mk('Error', n); }
    if (UNSUPPORTED[name] && !unsup) unsup = { f: UNSUPPORTED[name], line: lineOf(n.from) };
    if (name === 'virtual' && !unsup) unsup = { f: ['الدوال الافتراضية (virtual)', 'virtual functions'], line: lineOf(n.from) };
    if (name === 'RequiresExpression') return mk('DefaultInit', n);
    const text = src.slice(n.from, n.to);
    if (name === 'PreprocDirective') {
      if (/^#\s*include/.test(text)) {
        if (BAD_INCLUDES.test(text) && !unsup) unsup = { f: ['مكتبة غير مدعومة: ' + text.trim(), 'unsupported library: ' + text.trim()], line: lineOf(n.from) };
        return mk('Preproc', n);
      }
      const kids = [];
      for (let ch = n.firstChild; ch; ch = ch.nextSibling) if (/^[A-Za-z]/.test(ch.name)) kids.push(conv(ch));
      const out = mk('Define', n, kids);
      out.x = text;
      return out;
    }
    const kids = [];
    if (!SKIP_CHILDREN.has(name)) {
      for (let ch = n.firstChild; ch; ch = ch.nextSibling) {
        if (/^[^A-Za-z⚠]/.test(ch.name)) continue;
        kids.push(conv(ch));
      }
    }
    const x = n.to - n.from <= 200 ? text : undefined;
    return post(name, n, kids, x);
  }

  function post(name, n, c, x) {
    switch (name) {
      case 'AssignmentExpression': {
        const op = c.length === 3 ? c[1].x : '=';
        const o = mk('Assign', n, c.length === 3 ? [c[0], c[2]] : c, x);
        o.op = op;
        return o;
      }
      case 'UpdateExpression': {
        const prefix = c[0].t === 'UpdateOp';
        const o = mk('Update', n, [prefix ? c[1] : c[0]], x);
        o.op = (prefix ? c[0] : c[1]).x; o.prefix = prefix;
        return o;
      }
      case 'BinaryExpression': {
        const o = mk('Bin', n, [c[0], c[2]], x); o.op = c[1].x;
        if (c[2].cf) return rebuildBin(o);
        return o;
      }
      case 'UnaryExpression': { const o = mk('Un', n, [c[1]], x); o.op = c[0].x; return o; }
      case 'PointerExpression': {
        const o = mk('Ptr', n, [c[0]], x);
        o.op = src[n.from]; // '*' deref, '&' address-of
        return o;
      }
      case 'CastExpression': return fixCast(mk('CastExpression', n, c, x));
      case 'ConditionalExpression': return fixCond(mk('Cond', n, c, x));
      case 'CommaExpression': return mk('Comma', n, c, x);
      case 'ForStatement': return forStmt(n, c, x);
      case 'FunctionDefinition':
        if (!c.some((k) => k.t === 'FunctionDeclarator') && c.some((k) => k.t === 'CompoundStatement') && c.some((k) => k.t === 'Identifier')) {
          // `vector<int> v{1,2,3};` is mis-parsed by lezer as a function definition
          const body = c.find((k) => k.t === 'CompoundStatement');
          // re-parse the brace text as a proper initializer list (handles nesting)
          const sub = parseCpp('int __x = ' + src.slice(body.s, body.e) + ';');
          let il = null;
          if (!sub.syntaxErr && sub.ast.c[0] && sub.ast.c[0].t === 'Declaration') il = sub.ast.c[0].c[1].c[1];
          if (!il || il.t !== 'InitializerList') errs.push({ pos: body.s, line: body.line });
          else { const off = body.line - 1; const shift = (z) => { z.line += off; z.endLine += off; z.c.forEach(shift); }; shift(il); }
          const items = il ? il.c : [];
          const typeN = c.filter((k) => k !== body && k.t !== 'Identifier' && k.t !== 'const');
          const o = mk('BraceDecl', n, [...typeN], x);
          o.name = c.find((k) => k.t === 'Identifier').x; o.items = items;
          braceRanges.push([n.from, n.to]);
          return o;
        }
        return mk(name, n, c, x);
      default: return mk(name, n, c, x);
    }
  }

  const PREC = { '*': 5, '/': 5, '%': 5, '+': 6, '-': 6, '<<': 7, '>>': 7, '<': 8, '<=': 8, '>': 8, '>=': 8, '==': 9, '!=': 9, '&': 10, '^': 11, '|': 12, '&&': 13, '||': 14 };
  function rebuildBin(o) {
    const operands = [], ops = [];
    const flat = (z) => { if (z.t === 'Bin') { flat(z.c[0]); ops.push(z.op); flat(z.c[1]); } else operands.push(z); };
    flat(o);
    let i = 0, j = 0;
    const parse = (min) => {
      let left = operands[i++];
      while (j < ops.length && PREC[ops[j]] <= min) {
        const op = ops[j++];
        const right = parse(PREC[op] - 1);
        const b = { t: 'Bin', s: left.s, e: right.e, line: left.line, endLine: right.endLine, c: [left, right], op };
        left = b;
      }
      return left;
    };
    const r = parse(99);
    r.cf = true;
    return r;
  }

  function fixCast(o) {
    // lezer: `(T)a / b` -> Cast(T, a / b); cast must bind to the leftmost operand only.
    const operand = o.c[1];
    if (!operand || !['Bin', 'Cond', 'Assign', 'Comma'].includes(operand.t)) return o;
    let parent = operand, cur = operand.c[0];
    while (['Bin', 'Cond', 'Assign', 'Comma'].includes(cur.t)) { parent = cur; cur = cur.c[0]; }
    const inner = { ...o, c: [o.c[0], cur], e: cur.e };
    parent.c[0] = inner;
    if (operand.t === 'Bin') operand.cf = true;
    return operand;
  }

  function fixCond(o) {
    // lezer parses `x = a ? b : c` as `(x = a) ? b : c`; re-associate.
    let cur = o.c[0], parent = null;
    for (;;) {
      if (cur.t === 'Assign') break;
      if (cur.t === 'Bin' || cur.t === 'Cond') { parent = cur; cur = cur.c[0]; continue; }
      return o;
    }
    const A = cur;
    if (parent) parent.c[0] = A.c[1]; else o.c[0] = A.c[1];
    const res = { t: 'Assign', s: A.s, e: o.e, line: A.line, endLine: o.endLine, c: [A.c[0], o], op: A.op };
    return res;
  }

  function forStmt(n, c, x) {
    const o = mk('ForStatement', n, c, x);
    const body = c[c.length - 1];
    o.body = body;
    let i = src.indexOf('(', n.from);
    let depth = 0, semis = [], q = null, j = i + 1;
    depth = 1;
    for (; j < src.length && depth > 0; j++) {
      const ch = src[j];
      if (q) { if (ch === '\\') j++; else if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; continue; }
      if (ch === '(' || ch === '[' || ch === '{') depth++;
      else if (ch === ')' || ch === ']' || ch === '}') depth--;
      else if (ch === ';' && depth === 1) semis.push(j);
    }
    o.init = o.cond = o.upd = null;
    for (const k of c.slice(0, -1)) {
      if (k.t === 'for') continue;
      if (semis.length < 2) { o.init = o.init || k; continue; }
      if (k.s < semis[0]) o.init = k;
      else if (k.s < semis[1]) o.cond = k;
      else o.upd = k;
    }
    return o;
  }

  const ast = conv(tree.topNode);
  const bad = errs.find((e) => !braceRanges.some(([a, b]) => e.pos >= a && e.pos <= b));
  return { ast, src, syntaxErr: bad ? bad.line : null, unsup, lineOf };
}
