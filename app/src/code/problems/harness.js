// Glue between the problem pack (tests.js) and the runner: lookup, stubs, preludes, entry objects, display.
import { PROBLEMS } from './tests.js';

const BY_SLUG = new Map(PROBLEMS.map(p => [p.slug, p]));

export const getProblem = slug => BY_SLUG.get(slug) || null;
export const hasTests = slug => BY_SLUG.has(slug);
export const listProblems = () => PROBLEMS;

/** Starter code for the editor. lang: 'cpp' | 'python'. */
export const stubFor = (slug, lang) => BY_SLUG.get(slug)?.stubs?.[lang] ?? '';

const CPP_INCLUDES = ['vector', 'string', 'unordered_map', 'map', 'set', 'unordered_set', 'stack', 'queue', 'algorithm', 'climits', 'cmath'];
const CPP_LIST = 'struct ListNode {\n    int val;\n    ListNode *next;\n    ListNode() : val(0), next(nullptr) {}\n    ListNode(int x) : val(x), next(nullptr) {}\n    ListNode(int x, ListNode *next) : val(x), next(next) {}\n};\n';
const CPP_TREE = 'struct TreeNode {\n    int val;\n    TreeNode *left;\n    TreeNode *right;\n    TreeNode() : val(0), left(nullptr), right(nullptr) {}\n    TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}\n    TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}\n};\n';
const PY_LIST = 'class ListNode:\n    def __init__(self, val=0, next=None):\n        self.val = val\n        self.next = next\n';
const PY_TREE = 'class TreeNode:\n    def __init__(self, val=0, left=None, right=None):\n        self.val = val\n        self.left = left\n        self.right = right\n';

const usesType = (p, t) => !p || [...p.params.map(x => x.type), p.returns].includes(t);

/**
 * Prepend the standard definitions a LeetCode-style solution expects, only when the user's code lacks them.
 * Line count shift is returned by preludeLines() so editors can offset error line numbers.
 */
export function withPrelude(source, lang, problem = null) {
  const src = source ?? '';
  if (lang === 'cpp') {
    let pre = '';
    if (!/^\s*#\s*include\b/m.test(src)) pre += CPP_INCLUDES.map(h => `#include <${h}>`).join('\n') + '\n';
    if (!/using\s+namespace\s+std\s*;/.test(src)) pre += 'using namespace std;\n';
    if (usesType(problem, 'ListNode') && !/\b(struct|class)\s+ListNode\b/.test(src)) pre += CPP_LIST;
    if (usesType(problem, 'TreeNode') && !/\b(struct|class)\s+TreeNode\b/.test(src)) pre += CPP_TREE;
    return pre + src;
  }
  let pre = '';
  if (!/^\s*from\s+typing\s+import\b/m.test(src)) pre += 'from typing import List, Optional\n';
  pre += 'import collections, heapq, bisect, math\nfrom collections import deque, defaultdict, Counter\n';
  if (usesType(problem, 'ListNode') && !/^\s*class\s+ListNode\b/m.test(src)) pre += PY_LIST;
  if (usesType(problem, 'TreeNode') && !/^\s*class\s+TreeNode\b/m.test(src)) pre += PY_TREE;
  return pre + src;
}

/** Number of lines withPrelude() adds in front of the user's code. */
export const preludeLines = (source, lang, problem = null) => {
  const w = withPrelude(source, lang, problem), s = source ?? '';
  return w.slice(0, w.length - s.length).split('\n').length - 1;
};

/** Entry object for runCode/runTests for one test case. */
export const caseEntry = (problem, c) => ({ fn: problem.fn, className: problem.className || null, args: c.args || [] });

/** fnSig + compare in the shape runTests() wants. */
export const runTestsOpts = problem => ({ fnSig: { fn: problem.fn, className: problem.className || null }, cases: problem.cases, compare: problem.compare });

/** Compact one-line display of a result/argument value (arrays, null, strings quoted). */
export function formatValue(v) {
  if (v === undefined) return '—';
  if (v === null) return 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(formatValue).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.entries(v).map(([k, x]) => `${k}:${formatValue(x)}`).join(',') + '}';
  return String(v);
}
