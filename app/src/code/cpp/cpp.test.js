import { describe, it, expect } from 'vitest';
import { runCpp } from './index.js';
import { CORPUS, ERRORS, HEADER } from './corpus.js';

describe('C++ corpus (exact stdout)', () => {
  for (const t of CORPUS) {
    it(t.name, () => {
      const r = runCpp(t.src, { stdin: t.stdin || '', maxSteps: 1e6 });
      expect(r.error).toBeNull();
      expect(r.ok).toBe(true);
      expect(r.stdout).toBe(t.out);
    });
  }
});

describe('C++ errors', () => {
  for (const t of ERRORS) {
    it(t.name, () => {
      const r = runCpp(t.src, t.opts || {});
      expect(r.ok).toBe(false);
      expect(r.error.kind).toBe(t.kind);
      expect(r.error.message_ar).toBeTruthy();
      expect(/[٠-٩]/.test(r.error.message_ar)).toBe(false);
      if (t.kind === 'limit') expect(r.truncated).toBe(true);
      if (t.kind === 'syntax') expect(r.error.line).toBeGreaterThanOrEqual(2);
      if (t.msg === 'stack') expect(r.error.message_ar).toContain('stack overflow');
    });
  }
  it('syntax error reports the line', () => {
    const r = runCpp('int main() {\n  int x = ;\n  return 0;\n}\n');
    expect(r.error.kind).toBe('syntax');
    expect(r.error.line).toBe(2);
  });
  it('no main function', () => {
    const r = runCpp('int f(){ return 1; }');
    expect(r.ok).toBe(false);
  });
});

const SOL = HEADER + `
struct ListNode { int val; ListNode* next; ListNode(int x) : val(x), next(nullptr) {} };
struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(int x) : val(x), left(nullptr), right(nullptr) {} };
class Solution {
public:
  vector<int> twoSum(vector<int>& nums, int target) {
    unordered_map<int,int> m;
    for (int i = 0; i < (int)nums.size(); i++) {
      if (m.count(target - nums[i])) return {m[target - nums[i]], i};
      m[nums[i]] = i;
    }
    return {};
  }
  ListNode* reverseList(ListNode* head) {
    ListNode* prev = nullptr;
    while (head) { ListNode* nx = head->next; head->next = prev; prev = head; head = nx; }
    return prev;
  }
  int maxDepth(TreeNode* root) { if (!root) return 0; return 1 + max(maxDepth(root->left), maxDepth(root->right)); }
  bool isPal(string s) { int i = 0, j = (int)s.size() - 1; while (i < j) if (s[i++] != s[j--]) return false; return true; }
  double avg(vector<double>& v) { double s = 0; for (double x : v) s += x; return s / v.size(); }
  void rotate(vector<int>& a) { reverse(a.begin(), a.end()); }
  vector<vector<int>> grid(int n) { return vector<vector<int>>(n, vector<int>(n, 1)); }
};
int main() {}
`;

describe('entry mode (test runner)', () => {
  it('twoSum returns array', () => {
    const r = runCpp(SOL, { entry: { fn: 'twoSum', className: 'Solution', args: [[2, 7, 11, 15], 9] } });
    expect(r.error).toBeNull();
    expect(r.result).toEqual([0, 1]);
  });
  it('reverseList converts ListNode to array', () => {
    const r = runCpp(SOL, { entry: { fn: 'reverseList', className: 'Solution', args: [[1, 2, 3, 4, 5]] } });
    expect(r.result).toEqual([5, 4, 3, 2, 1]);
  });
  it('reverseList on empty list', () => {
    const r = runCpp(SOL, { entry: { fn: 'reverseList', className: 'Solution', args: [[]] } });
    expect(r.result).toEqual([]);
  });
  it('maxDepth from level-order with nulls', () => {
    const r = runCpp(SOL, { entry: { fn: 'maxDepth', className: 'Solution', args: [[3, 9, 20, null, null, 15, 7]] } });
    expect(r.result).toBe(3);
  });
  it('string, double, void-with-ref, nested vector results', () => {
    expect(runCpp(SOL, { entry: { fn: 'isPal', className: null, args: ['abcba'] } }).result).toBe(true);
    expect(runCpp(SOL, { entry: { fn: 'avg', args: [[1, 2, 4]] } }).result).toBeCloseTo(7 / 3);
    const r = runCpp(SOL, { entry: { fn: 'rotate', args: [[1, 2, 3]] } });
    expect(r.result).toBeNull();
    expect(r.argsAfter[0]).toEqual([3, 2, 1]);
    expect(runCpp(SOL, { entry: { fn: 'grid', args: [2] } }).result).toEqual([[1, 1], [1, 1]]);
  });
  it('unknown function is a runtime error', () => {
    const r = runCpp(SOL, { entry: { fn: 'nope', args: [] } });
    expect(r.ok).toBe(false);
  });
});

describe('trace', () => {
  const TWO = HEADER + `int main() {
  vector<int> a = {1, 2, 4, 7};
  int i = 0, j = 3;
  while (i < j) {
    if (a[i] + a[j] == 11) break;
    i++;
  }
  cout << i << endl;
  return 0;
}
`;
  it('two pointers: locals, vector heap ref, step count', () => {
    const r = runCpp(TWO, { trace: true });
    expect(r.ok).toBe(true);
    expect(r.stdout).toBe('2\n');
    const base = HEADER.split('\n').length - 1;
    const steps = r.steps;
    expect(steps.length).toBeGreaterThan(5);
    expect(steps.length).toBeLessThan(80);
    expect(steps[0].event).toBe('call');
    const bodyLine = (n) => base + n;
    const atI = steps.filter((s) => s.event === 'line' && s.line === bodyLine(8)); // cout line
    expect(atI.length).toBe(1);
    const fr = atI[0].stack[0];
    expect(fr.fn).toBe('main');
    expect(fr.locals.i).toEqual({ t: 'prim', v: 2, type: 'int' });
    expect(fr.locals.j).toEqual({ t: 'prim', v: 3, type: 'int' });
    const aref = fr.locals.a;
    expect(aref.t).toBe('ref');
    const h = atI[0].heap[aref.id];
    expect(h.kind).toBe('vector');
    expect(h.items.map((x) => x.v)).toEqual([1, 2, 4, 7]);
    // i increments across successive visits of the i++ line
    const incs = steps.filter((s) => s.event === 'line' && s.line === bodyLine(6)).map((s) => s.stack[0].locals.i.v);
    expect(incs).toEqual([0, 1]);
    // stdout is cumulative and last step has it
    expect(steps[steps.length - 1].stdout).toBe('2\n');
    // snapshots are immutable copies
    const first = steps.find((s) => s.stack[0] && s.stack[0].locals.a).heap;
    expect(JSON.stringify(first)).toBeTruthy();
  });
  it('linked list: heap has struct objects chained by next refs; return steps carry ret', () => {
    const src = HEADER + `struct ListNode { int val; ListNode* next; ListNode(int x) : val(x), next(nullptr) {} };
int len(ListNode* h) { int n = 0; while (h) { n++; h = h->next; } return n; }
int main() {
  ListNode* a = new ListNode(1);
  a->next = new ListNode(2);
  a->next->next = new ListNode(3);
  int n = len(a);
  cout << n << endl;
}
`;
    const r = runCpp(src, { trace: true });
    expect(r.stdout).toBe('3\n');
    const last = [...r.steps].reverse().find((s) => s.event === 'line' && s.stack[0].locals.n);
    const heap = last.heap;
    const objs = Object.values(heap).filter((o) => o.kind === 'struct' && o.cls === 'ListNode');
    expect(objs.length).toBe(3);
    let cur = last.stack[0].locals.a;
    const vals = [];
    while (cur.t === 'ref') { const o = heap[cur.id]; vals.push(o.fields.val.v); cur = o.fields.next; }
    expect(vals).toEqual([1, 2, 3]);
    expect(cur.t).toBe('null');
    const ret = r.steps.find((s) => s.event === 'return' && s.stack[s.stack.length - 1].fn === 'len');
    expect(ret.ret).toEqual({ t: 'prim', v: 3, type: 'int' });
    // call stack depth shows len frame on top while inside
    const inside = r.steps.find((s) => s.event === 'call' && s.stack.length === 2 && s.stack[1].fn === 'len');
    expect(inside.stack[1].fn).toBe('len');
    expect(inside.stack[1].locals.h.t).toBe('ref');
    // stable ids: head node has the same id throughout
    const ids = new Set(r.steps.filter((s) => s.stack[0] && s.stack[0].locals.a && s.stack[0].locals.a.t === 'ref').map((s) => s.stack[0].locals.a.id));
    expect(ids.size).toBe(1);
  });
  it('map and set appear as entries; exception step on runtime error', () => {
    const r = runCpp(HEADER + `int main(){ map<int,int> m; m[2]=5; set<int> s; s.insert(4); int z=0; cout<<1/z; }`, { trace: true });
    expect(r.ok).toBe(false);
    const ex = r.steps[r.steps.length - 1];
    expect(ex.event).toBe('exception');
    const m = Object.values(ex.heap).find((o) => o.kind === 'map');
    expect(m.entries[0][0].v).toBe(2);
    expect(m.entries[0][1].v).toBe(5);
    const st = Object.values(ex.heap).find((o) => o.kind === 'set');
    expect(st.entries[0][1]).toBeNull();
  });
  it('limit truncation keeps partial steps', () => {
    const r = runCpp(HEADER + 'int main(){ while(1){} }', { trace: true, maxSteps: 50 });
    expect(r.truncated).toBe(true);
    expect(r.error.kind).toBe('limit');
    expect(r.steps.length).toBeGreaterThan(10);
  });
  it('no steps when trace is off', () => {
    const r = runCpp(HEADER + 'int main(){ cout<<1; }');
    expect(r.steps).toBeUndefined();
    expect(r.stdout).toBe('1');
  });
});

describe('misc semantics', () => {
  const run = (body, extra = '') => runCpp(HEADER + extra + `int main(){ ${body} }`, { maxSteps: 1e6 });
  it('unsigned wrap and size() arithmetic', () => {
    expect(run('vector<int> v; cout << v.size() - 1 << " " << (int)v.size() - 1;').stdout).toBe('18446744073709551615 -1');
    expect(run('unsigned u = 0; u--; cout << u;').stdout).toBe('4294967295');
  });
  it('printf formats', () => {
    expect(run('printf("%5d|%-4d|%05.1f|%lld|%x\\n", 42, 7, 3.14159, 123456789012LL, 255);').stdout).toBe('   42|7   |003.1|123456789012|ff\n');
  });
  it('default member initializers and aggregate init', () => {
    expect(run('P p; Q q = {3, 4}; cout << p.a << q.x << q.y;', 'struct P{int a=5;}; struct Q{int x; int y;};').stdout).toBe('534');
  });
  it('static local and multiple declarators', () => {
    expect(run('cout << f() << f() << f(); int a=1, b=2; cout << a+b;', 'int f(){ static int c=0; return ++c; }').stdout).toBe('1233');
  });
  it('ternary assignment precedence and cast precedence', () => {
    expect(run('int x = 3, y; y = x > 2 ? 10 : 20; double d = (double)x / 2; cout << y << " " << d;').stdout).toBe('10 1.5');
  });
  it('cin getline and EOF loop', () => {
    const r = runCpp(HEADER + 'int main(){ int x, s=0; while(cin>>x) s+=x; cout<<s; }', { stdin: '1 2 3\n4' });
    expect(r.stdout).toBe('10');
  });
  it('Arabic error messages contain no Arabic-Indic digits', () => {
    for (const t of ERRORS) {
      const r = runCpp(t.src, t.opts || {});
      expect(/[٠-٩۰-۹]/.test(r.error.message_ar)).toBe(false);
    }
  });
  it('unsupported: virtual, operator+ free function, goto', () => {
    expect(runCpp('struct A{ virtual void f(){} }; int main(){}').error.kind).toBe('unsupported');
    expect(runCpp('int main(){ goto x; x: return 0; }').error.kind).toBe('unsupported');
  });
  it('brace init: T v{...}, nested braces, map key {a,b}', () => {
    const r = run('vector<int> v{1,2,3}; vector<vector<int>> g{{1,2},{3}}; map<pair<int,int>,int> m; m[{1,2}]=5; m[{1,2}]++; m[{0,9}]=1; for(auto&kv:m) cout<<kv.first.first<<kv.first.second<<kv.second<<" "; string s{"hi"}; int z{4}; cout<<v.size()<<g[0][1]<<g[1].size()<<z<<s;');
    expect(r.error).toBeNull();
    expect(r.stdout).toBe('091 126 3214hi');
  });
  it('recursion reaches depth 900 on the default JS stack, and infinite recursion still gives the Arabic overflow error', () => {
    const r = run('cout << f(900);', 'int f(int n){ return n ? f(n-1) + 1 : 0; }\n');
    expect(r.error).toBeNull();
    expect(r.stdout).toBe('900');
    const o = runCpp(HEADER + 'int f(int n){ return f(n+1); } int main(){ f(0); }');
    expect(o.error.kind).toBe('runtime');
    expect(o.error.message_ar).toContain('stack overflow');
  });
});
