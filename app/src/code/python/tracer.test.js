import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Runs the real tracer in Node via the pyodide package (one shared interpreter; slow first load).
let runUser = null, loadError = null;
beforeAll(async () => {
  try {
    const { loadPyodide } = await import('pyodide');
    const { createRequire } = await import('node:module');
    const indexURL = createRequire(import.meta.url).resolve('pyodide/package.json').replace('package.json', '');
    const py = await loadPyodide({ indexURL });
    const ns = py.globals.get('dict')();
    py.runPython(readFileSync(fileURLToPath(new URL('./tracer.py', import.meta.url)), 'utf8'), { globals: ns });
    runUser = ns.get('run_user');
  } catch (e) { loadError = e; console.warn('pyodide unavailable in test env, skipping tracer tests:', e.message); }
}, 120000);

const run = (source, { stdin = '', trace = true, maxSteps = 5000, entry = null } = {}) =>
  JSON.parse(runUser(source, stdin, trace, maxSteps, entry ? JSON.stringify(entry) : null));
const t = (name, fn) => it(name, async ctx => { if (!runUser) return ctx.skip(); await fn(); }, 60000);
const prim = (s, name) => s.stack.at(-1).locals[name]?.v;

describe('python tracer', () => {
  t('print + stdin', () => {
    const r = run('n = int(input())\nprint("hi", n * 2)\n', { stdin: '21\n' });
    expect(r.ok).toBe(true); expect(r.stdout).toBe('hi 42\n'); expect(r.error).toBeNull();
    expect(r.steps.at(-1).stdout).toBe('hi 42\n');
  });
  t('loop steps expose local values', () => {
    const r = run('s = 0\nfor i in range(3):\n    s += i\n');
    const seen = r.steps.filter(x => x.line === 3 && x.event === 'line').map(x => prim(x, 'i'));
    expect(seen).toEqual([0, 1, 2]);
    expect(prim(r.steps.at(-1), 's')).toBe(3);
    expect(r.steps[0].stack[0].fn).toBe('<module>');
  });
  t('list heap ref', () => {
    const r = run('a = [1, 2]\na.append(3)\nd = {"k": a}\n');
    const last = r.steps.at(-1), ref = last.stack[0].locals.a;
    expect(ref.t).toBe('ref');
    expect(last.heap[ref.id]).toMatchObject({ kind: 'list', items: [{ v: 1 }, { v: 2 }, { v: 3 }] });
    const d = last.heap[last.stack[0].locals.d.id];
    expect(d.kind).toBe('map'); expect(d.entries[0][1].id).toBe(ref.id); // aliasing keeps the same id
  });
  t('linked list objects', () => {
    const src = 'class Node:\n    def __init__(self, val, next=None):\n        self.val = val\n        self.next = next\nc = Node(3)\nb = Node(2, c)\na = Node(1, b)\n';
    const r = run(src), last = r.steps.at(-1);
    const a = last.heap[last.stack[0].locals.a.id];
    expect(a).toMatchObject({ kind: 'object', cls: 'Node' });
    expect(a.fields.val.v).toBe(1);
    const b = last.heap[a.fields.next.id]; expect(b.fields.val.v).toBe(2);
    expect(last.heap[b.fields.next.id].fields.next).toEqual({ t: 'null' });
  });
  t('recursion call/return with ret', () => {
    const r = run('def f(n):\n    if n <= 1:\n        return 1\n    return n * f(n - 1)\nprint(f(3))\n');
    expect(r.stdout).toBe('6\n');
    const rets = r.steps.filter(x => x.event === 'return' && x.stack.at(-1).fn === 'f').map(x => x.ret.v);
    expect(rets).toEqual([1, 2, 6]);
    expect(Math.max(...r.steps.map(x => x.stack.length))).toBe(4); // module + f(3), f(2), f(1)
    expect(r.steps.filter(x => x.event === 'call').length).toBe(4);
  });
  t('infinite loop hits step limit', () => {
    const r = run('while True:\n    pass\n', { maxSteps: 300 });
    expect(r.ok).toBe(false); expect(r.error.kind).toBe('limit'); expect(r.truncated).toBe(true);
    expect(r.steps.length).toBeLessThanOrEqual(300); expect(r.error.message_ar).toMatch(/[؀-ۿ]/);
    const q = run('while True:\n    pass\n', { maxSteps: 500, trace: false });
    expect(q.error.kind).toBe('limit'); expect(q.steps).toBeUndefined();
  });
  t('syntax error', () => {
    const r = run('def f(:\n  pass\n');
    expect(r.ok).toBe(false); expect(r.error.kind).toBe('syntax'); expect(r.error.line).toBe(1);
  });
  t('runtime exception with line and Arabic message', () => {
    const r = run('x = 1\ny = 0\nprint(x / y)\n');
    expect(r.ok).toBe(false); expect(r.error).toMatchObject({ kind: 'runtime', line: 3 });
    expect(r.error.message_en).toContain('ZeroDivisionError'); expect(r.error.message_ar).toContain('(السطر 3)');
    expect(r.steps.some(s => s.event === 'exception')).toBe(true);
  });
  t('entry Solution.twoSum', () => {
    const src = 'class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        seen = {}\n        for i, n in enumerate(nums):\n            if target - n in seen:\n                return [seen[target - n], i]\n            seen[n] = i\n';
    const r = run(src, { entry: { fn: 'twoSum', className: 'Solution', args: [[2, 7, 11, 15], 9] } });
    expect(r.ok).toBe(true); expect(r.result).toEqual([0, 1]);
    expect(r.steps[0].event).toBe('call'); expect(r.steps[0].stack[0].fn).toBe('Solution.twoSum');
  });
  t('entry reverseList (auto ListNode)', () => {
    const src = 'class Solution:\n    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        prev = None\n        while head:\n            head.next, prev, head = prev, head, head.next\n        return prev\n';
    const r = run(src, { entry: { fn: 'reverseList', className: 'Solution', args: [[1, 2, 3]] } });
    expect(r.ok).toBe(true); expect(r.result).toEqual([3, 2, 1]);
    const first = r.steps.find(s => s.event === 'line'), h = first.stack[0].locals.head;
    expect(first.heap[h.id]).toMatchObject({ kind: 'object', cls: 'ListNode' });
    expect(run(src, { entry: { fn: 'reverseList', className: 'Solution', args: [[]] } }).result).toEqual([]);
  });
  t('entry maxDepth (auto TreeNode, level-order with None)', () => {
    const src = 'class Solution:\n    def maxDepth(self, root: Optional[TreeNode]) -> int:\n        if not root:\n            return 0\n        return 1 + max(self.maxDepth(root.left), self.maxDepth(root.right))\n';
    const r = run(src, { entry: { fn: 'maxDepth', className: 'Solution', args: [[3, 9, 20, null, null, 15, 7]] } });
    expect(r.ok).toBe(true); expect(r.result).toBe(3);
    const id = run('class Solution:\n    def inv(self, root: Optional[TreeNode]) -> Optional[TreeNode]:\n        return root\n', { entry: { fn: 'inv', className: 'Solution', args: [[1, null, 2, 3]] } });
    expect(id.result).toEqual([1, null, 2, 3]);
  });
  t('plain function entry (className null)', () => {
    const r = run('def add(a, b):\n    return a + b\n', { entry: { fn: 'add', className: null, args: [2, 3] }, trace: false });
    expect(r.result).toBe(5); expect(r.steps).toBeUndefined();
  });
});
