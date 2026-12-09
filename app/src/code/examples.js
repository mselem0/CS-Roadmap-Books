// Short, runnable Code Studio examples (C++ and Python) + language templates + pure helpers shared by Code.jsx and the notes sheet.
export const TEMPLATES = {
  cpp: '#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    vector<int> a = {1, 2, 3};\n    int sum = 0;\n    for (int i = 0; i < (int)a.size(); i++) {\n        sum += a[i];\n    }\n    cout << "sum = " << sum << endl;\n    return 0;\n}\n',
  python: 'nums = [1, 2, 3]\ntotal = 0\nfor i in range(len(nums)):\n    total += nums[i]\nprint("sum =", total)\n',
};

export const EXAMPLES = [
  { id: 'two-pointers', title: 'Two pointers', title_ar: 'مؤشرين (two pointers)',
    python: 'nums = [1, 3, 4, 6, 8, 11]\ntarget = 10\nlo, hi = 0, len(nums) - 1\nwhile lo < hi:\n    s = nums[lo] + nums[hi]\n    if s == target:\n        print("found", lo, hi)\n        break\n    elif s < target:\n        lo += 1\n    else:\n        hi -= 1\n',
    cpp: '#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    vector<int> nums = {1, 3, 4, 6, 8, 11};\n    int target = 10;\n    int lo = 0, hi = (int)nums.size() - 1;\n    while (lo < hi) {\n        int s = nums[lo] + nums[hi];\n        if (s == target) {\n            cout << "found " << lo << " " << hi << endl;\n            break;\n        } else if (s < target) {\n            lo++;\n        } else {\n            hi--;\n        }\n    }\n    return 0;\n}\n' },
  { id: 'bfs-grid', title: 'BFS on a grid', title_ar: 'BFS على شبكة',
    python: 'from collections import deque\ngrid = [[0, 0, 1], [1, 0, 1], [0, 0, 0]]\ndist = [[-1] * 3 for _ in range(3)]\ndist[0][0] = 0\nq = deque([(0, 0)])\nwhile q:\n    r, c = q.popleft()\n    for dr, dc in [(1, 0), (-1, 0), (0, 1), (0, -1)]:\n        nr, nc = r + dr, c + dc\n        if 0 <= nr < 3 and 0 <= nc < 3 and grid[nr][nc] == 0 and dist[nr][nc] == -1:\n            dist[nr][nc] = dist[r][c] + 1\n            q.append((nr, nc))\nprint(dist[2][2])\n',
    cpp: '#include <iostream>\n#include <vector>\n#include <queue>\nusing namespace std;\n\nint main() {\n    vector<vector<int>> grid = {{0, 0, 1}, {1, 0, 1}, {0, 0, 0}};\n    vector<vector<int>> dist(3, vector<int>(3, -1));\n    dist[0][0] = 0;\n    queue<pair<int, int>> q;\n    q.push({0, 0});\n    int dr[4] = {1, -1, 0, 0};\n    int dc[4] = {0, 0, 1, -1};\n    while (!q.empty()) {\n        pair<int, int> cur = q.front();\n        q.pop();\n        for (int k = 0; k < 4; k++) {\n            int nr = cur.first + dr[k], nc = cur.second + dc[k];\n            if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3 && grid[nr][nc] == 0 && dist[nr][nc] == -1) {\n                dist[nr][nc] = dist[cur.first][cur.second] + 1;\n                q.push({nr, nc});\n            }\n        }\n    }\n    cout << dist[2][2] << endl;\n    return 0;\n}\n' },
  { id: 'reverse-list', title: 'Reverse a linked list', title_ar: 'عكس linked list',
    python: 'class Node:\n    def __init__(self, val, next=None):\n        self.val = val\n        self.next = next\n\nhead = Node(1, Node(2, Node(3)))\nprev = None\ncur = head\nwhile cur:\n    nxt = cur.next\n    cur.next = prev\n    prev = cur\n    cur = nxt\nhead = prev\nwhile head:\n    print(head.val)\n    head = head.next\n',
    cpp: '#include <iostream>\nusing namespace std;\n\nstruct Node {\n    int val;\n    Node* next;\n    Node(int v) : val(v), next(nullptr) {}\n};\n\nint main() {\n    Node* head = new Node(1);\n    head->next = new Node(2);\n    head->next->next = new Node(3);\n    Node* prev = nullptr;\n    Node* cur = head;\n    while (cur != nullptr) {\n        Node* nxt = cur->next;\n        cur->next = prev;\n        prev = cur;\n        cur = nxt;\n    }\n    head = prev;\n    while (head != nullptr) {\n        cout << head->val << endl;\n        head = head->next;\n    }\n    return 0;\n}\n' },
  { id: 'bst-inorder', title: 'BST inorder', title_ar: 'BST inorder',
    python: 'class Node:\n    def __init__(self, val):\n        self.val = val\n        self.left = None\n        self.right = None\n\ndef insert(root, v):\n    if root is None:\n        return Node(v)\n    if v < root.val:\n        root.left = insert(root.left, v)\n    else:\n        root.right = insert(root.right, v)\n    return root\n\ndef inorder(node, out):\n    if node is None:\n        return\n    inorder(node.left, out)\n    out.append(node.val)\n    inorder(node.right, out)\n\nroot = None\nfor v in [5, 3, 7, 2, 4]:\n    root = insert(root, v)\nout = []\ninorder(root, out)\nprint(out)\n',
    cpp: '#include <iostream>\n#include <vector>\nusing namespace std;\n\nstruct Node {\n    int val;\n    Node* left;\n    Node* right;\n    Node(int v) : val(v), left(nullptr), right(nullptr) {}\n};\n\nNode* insert(Node* root, int v) {\n    if (root == nullptr) return new Node(v);\n    if (v < root->val) root->left = insert(root->left, v);\n    else root->right = insert(root->right, v);\n    return root;\n}\n\nvoid inorder(Node* node, vector<int>& out) {\n    if (node == nullptr) return;\n    inorder(node->left, out);\n    out.push_back(node->val);\n    inorder(node->right, out);\n}\n\nint main() {\n    Node* root = nullptr;\n    int vals[5] = {5, 3, 7, 2, 4};\n    for (int i = 0; i < 5; i++) root = insert(root, vals[i]);\n    vector<int> out;\n    inorder(root, out);\n    for (int i = 0; i < (int)out.size(); i++) cout << out[i] << " ";\n    cout << endl;\n    return 0;\n}\n' },
  { id: 'knapsack', title: 'DP knapsack table', title_ar: 'جدول DP (knapsack)',
    python: 'wt = [1, 3, 4]\nval = [15, 20, 30]\ncap = 4\ndp = [[0] * (cap + 1) for _ in range(len(wt) + 1)]\nfor i in range(1, len(wt) + 1):\n    for w in range(cap + 1):\n        dp[i][w] = dp[i - 1][w]\n        if wt[i - 1] <= w:\n            dp[i][w] = max(dp[i][w], dp[i - 1][w - wt[i - 1]] + val[i - 1])\nprint(dp[len(wt)][cap])\n',
    cpp: '#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    vector<int> wt = {1, 3, 4};\n    vector<int> val = {15, 20, 30};\n    int cap = 4;\n    int n = 3;\n    vector<vector<int>> dp(n + 1, vector<int>(cap + 1, 0));\n    for (int i = 1; i <= n; i++) {\n        for (int w = 0; w <= cap; w++) {\n            dp[i][w] = dp[i - 1][w];\n            if (wt[i - 1] <= w) {\n                int take = dp[i - 1][w - wt[i - 1]] + val[i - 1];\n                if (take > dp[i][w]) dp[i][w] = take;\n            }\n        }\n    }\n    cout << dp[n][cap] << endl;\n    return 0;\n}\n' },
  { id: 'union-find', title: 'Union-find', title_ar: 'Union-Find',
    python: 'parent = list(range(6))\n\ndef find(x):\n    while parent[x] != x:\n        parent[x] = parent[parent[x]]\n        x = parent[x]\n    return x\n\ndef union(a, b):\n    ra, rb = find(a), find(b)\n    if ra != rb:\n        parent[ra] = rb\n\nunion(0, 1)\nunion(2, 3)\nunion(1, 3)\nprint(find(0) == find(2), find(4) == find(5))\n',
    cpp: '#include <iostream>\n#include <vector>\nusing namespace std;\n\nvector<int> parent;\n\nint find(int x) {\n    while (parent[x] != x) {\n        parent[x] = parent[parent[x]];\n        x = parent[x];\n    }\n    return x;\n}\n\nvoid unite(int a, int b) {\n    int ra = find(a), rb = find(b);\n    if (ra != rb) parent[ra] = rb;\n}\n\nint main() {\n    for (int i = 0; i < 6; i++) parent.push_back(i);\n    unite(0, 1);\n    unite(2, 3);\n    unite(1, 3);\n    cout << (find(0) == find(2)) << " " << (find(4) == find(5)) << endl;\n    return 0;\n}\n' },
];

export const LANGS = [{ id: 'cpp', label: 'C++' }, { id: 'python', label: 'Python' }];
export const normLang = l => (/^(cpp|c\+\+|cc|c)$/i.test(l || '') ? 'cpp' : /^(py|python|python3)$/i.test(l || '') ? 'python' : null);
export const langExt = l => (l === 'python' ? '.py' : '.cpp');

/** Parse the user's JSON args text: "[1,2],3" or "[[1,2],3]" -> array of arguments. Returns {ok, args|error}. */
export function parseArgs(text) {
  const t = (text ?? '').trim();
  if (!t) return { ok: true, args: [] };
  try {
    const v = JSON.parse('[' + t + ']');
    return { ok: true, args: v };
  } catch { return { ok: false, error: 'مش JSON صحيح. اكتب الـ arguments مفصولة بفاصلة، مثال: [2,7,11,15], 9' }; }
}
export function parseExpected(text) {
  const t = (text ?? '').trim();
  if (!t) return { ok: false, error: 'اكتب النتيجة المتوقعة' };
  try { return { ok: true, value: JSON.parse(t) }; } catch { return { ok: false, error: 'النتيجة المتوقعة لازم تكون JSON' }; }
}

/** Shift an error's line number by the lines a prelude added; lines inside the prelude become null. */
export function shiftError(err, offset) {
  if (!err || !offset || !Number.isFinite(err.line)) return err;
  const line = err.line - offset;
  return { ...err, line: line >= 1 ? line : null };
}
export function shiftSteps(steps, offset) {
  if (!offset || !steps) return steps || [];
  return steps.map(s => ({ ...s, line: s.line - offset, stack: (s.stack || []).map(f => ({ ...f, line: f.line - offset })) })).filter(s => s.line >= 1);
}
/** Index of the first step at or after `from` whose line is a breakpoint; -1 when none. */
export function firstBreakStep(steps, bps, from = 0) {
  if (!bps?.length) return -1;
  const set = new Set(bps);
  for (let i = Math.max(0, from); i < (steps || []).length; i++) if (set.has(steps[i].line)) return i;
  return -1;
}
