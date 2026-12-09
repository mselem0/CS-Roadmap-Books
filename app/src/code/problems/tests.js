// Starter pack of auto-gradable problems for Code Studio. Everything here (cases, stubs, reference solutions) is original;
// problem statements live on the linked site (slug) and only a one-line Arabic hint is stored.
// Tree args/results are level-order arrays with null (LeetCode style); linked lists are plain arrays.

const CPP_T = { int: 'int', long: 'long long', double: 'double', bool: 'bool', string: 'string', char: 'char', 'int[]': 'vector<int>', 'int[][]': 'vector<vector<int>>', 'string[]': 'vector<string>', 'string[][]': 'vector<vector<string>>', 'char[][]': 'vector<vector<char>>', ListNode: 'ListNode*', TreeNode: 'TreeNode*' };
const PY_T = { int: 'int', long: 'int', double: 'float', bool: 'bool', string: 'str', char: 'str', 'int[]': 'List[int]', 'int[][]': 'List[List[int]]', 'string[]': 'List[str]', 'string[][]': 'List[List[str]]', 'char[][]': 'List[List[str]]', ListNode: 'Optional[ListNode]', TreeNode: 'Optional[TreeNode]' };
const BYREF = new Set(['int[]', 'int[][]', 'string[]', 'char[][]']);

const LIST_CPP = `/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode() : val(0), next(nullptr) {}
 *     ListNode(int x) : val(x), next(nullptr) {}
 *     ListNode(int x, ListNode *next) : val(x), next(next) {}
 * };
 */
`;
const TREE_CPP = `/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode() : val(0), left(nullptr), right(nullptr) {}
 *     TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
 *     TreeNode(int x, TreeNode *l, TreeNode *r) : val(x), left(l), right(r) {}
 * };
 */
`;
const LIST_PY = `# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next
`;
const TREE_PY = `# class TreeNode:
#     def __init__(self, val=0, left=None, right=None):
#         self.val = val
#         self.left = left
#         self.right = right
`;

const indent = (s, n) => s.split('\n').map(l => (l ? ' '.repeat(n) + l : l)).join('\n');

function build({ slug, sig, hint, cases, cpp, py, cx = '', compare }) {
  const m = sig.match(/^(\w+)\((.*)\)\s*->\s*(\S+)$/);
  const fn = m[1], returns = m[3];
  const params = m[2].trim() ? m[2].split(',').map(x => { const [name, type] = x.trim().split(':'); return { name: name.trim(), type: type.trim() }; }) : [];
  const types = [...params.map(p => p.type), returns];
  const cppSig = `${CPP_T[returns]} ${fn}(${params.map(p => `${CPP_T[p.type]}${BYREF.has(p.type) ? '&' : ''} ${p.name}`).join(', ')})`;
  const pySig = `def ${fn}(self${params.map(p => `, ${p.name}: ${PY_T[p.type]}`).join('')}) -> ${PY_T[returns]}:`;
  const cppDefs = (types.includes('ListNode') ? LIST_CPP : '') + (types.includes('TreeNode') ? TREE_CPP : '');
  const pyDefs = (types.includes('ListNode') ? LIST_PY : '') + (types.includes('TreeNode') ? TREE_PY : '');
  const cppStub = `${cppDefs}class Solution {\npublic:\n    ${cppSig} {\n        \n    }\n};\n`;
  const pyStub = `${pyDefs}class Solution:\n    ${pySig}\n        pass\n`;
  const cppRef = `class Solution {\npublic:\n    ${cppSig} {\n${indent(cpp.trim(), 8)}\n    }\n${cx ? indent(cx.trim(), 4) + '\n' : ''}};\n`;
  const pyRef = `class Solution:\n    ${pySig}\n${indent(py.trim(), 8)}\n`;
  const out = { slug, fn, className: 'Solution', params, returns, hint_ar: hint, stubs: { cpp: cppStub, python: pyStub }, cases: cases.map(([args, expected]) => ({ args, expected })), refs: { cpp: cppRef, python: pyRef } };
  if (compare !== undefined) out.compare = compare;
  return out;
}

const U = { unordered: 'deep' };

export const PROBLEMS = [
  {
    slug: 'two-sum', sig: 'twoSum(nums:int[], target:int) -> int[]', hint: 'خزّن كل رقم وفهرسه في hash map وابحث عن المكمّل.', compare: true,
    cases: [[[[2, 7, 11, 15], 9], [0, 1]], [[[3, 2, 4], 6], [1, 2]], [[[3, 3], 6], [0, 1]], [[[-1, -3, 5, 90], -4], [0, 1]], [[[1, 5, 8, 3], 11], [2, 3]]],
    cpp: `unordered_map<int, int> seen;
for (int i = 0; i < (int)nums.size(); i++) {
    auto it = seen.find(target - nums[i]);
    if (it != seen.end()) return {it->second, i};
    seen[nums[i]] = i;
}
return {};`,
    py: `seen = {}
for i, x in enumerate(nums):
    if target - x in seen:
        return [seen[target - x], i]
    seen[x] = i
return []`,
  },
  {
    slug: 'valid-parentheses', sig: 'isValid(s:string) -> bool', hint: 'استخدم stack: كل قوس إغلاق لازم يطابق آخر قوس فتح.',
    cases: [[['()'], true], [['()[]{}'], true], [['(]'], false], [['([)]'], false], [['{[]}'], true], [[''], true], [['(('], false]],
    cpp: `stack<char> st;
for (char c : s) {
    if (c == '(' || c == '[' || c == '{') { st.push(c); continue; }
    if (st.empty()) return false;
    char o = st.top(); st.pop();
    if ((c == ')' && o != '(') || (c == ']' && o != '[') || (c == '}' && o != '{')) return false;
}
return st.empty();`,
    py: `st = []
pair = {')': '(', ']': '[', '}': '{'}
for c in s:
    if c in pair:
        if not st or st.pop() != pair[c]:
            return False
    else:
        st.append(c)
return not st`,
  },
  {
    slug: 'reverse-linked-list', sig: 'reverseList(head:ListNode) -> ListNode', hint: 'غيّر اتجاه next لكل عقدة وانت ماشي ومعاك prev.',
    cases: [[[[1, 2, 3, 4, 5]], [5, 4, 3, 2, 1]], [[[]], []], [[[1]], [1]], [[[1, 2]], [2, 1]], [[[7, 8, 9]], [9, 8, 7]]],
    cpp: `ListNode* prev = nullptr;
while (head) {
    ListNode* nx = head->next;
    head->next = prev;
    prev = head;
    head = nx;
}
return prev;`,
    py: `prev = None
while head:
    nx = head.next
    head.next = prev
    prev = head
    head = nx
return prev`,
  },
  {
    slug: 'remove-duplicates-from-sorted-list', sig: 'deleteDuplicates(head:ListNode) -> ListNode', hint: 'القائمة مرتبة: لو القيمة التالية نفس الحالية اقفز فوقها.',
    cases: [[[[1, 1, 2]], [1, 2]], [[[1, 1, 2, 3, 3]], [1, 2, 3]], [[[]], []], [[[1, 1, 1]], [1]], [[[1, 2]], [1, 2]]],
    cpp: `ListNode* cur = head;
while (cur && cur->next) {
    if (cur->val == cur->next->val) cur->next = cur->next->next;
    else cur = cur->next;
}
return head;`,
    py: `cur = head
while cur and cur.next:
    if cur.val == cur.next.val:
        cur.next = cur.next.next
    else:
        cur = cur.next
return head`,
  },
  {
    slug: 'maximum-depth-of-binary-tree', sig: 'maxDepth(root:TreeNode) -> int', hint: 'العمق = 1 + أكبر عمق للابن الشمال واليمين.',
    cases: [[[[3, 9, 20, null, null, 15, 7]], 3], [[[]], 0], [[[1]], 1], [[[1, null, 2]], 2], [[[1, 2, 3, 4, null, null, 5]], 3], [[[1, null, 2, null, 3]], 3]],
    cpp: `if (!root) return 0;
return 1 + max(maxDepth(root->left), maxDepth(root->right));`,
    py: `if not root:
    return 0
return 1 + max(self.maxDepth(root.left), self.maxDepth(root.right))`,
  },
  {
    slug: 'invert-binary-tree', sig: 'invertTree(root:TreeNode) -> TreeNode', hint: 'بدّل الابن الشمال باليمين عند كل عقدة (recursion).',
    cases: [[[[4, 2, 7, 1, 3, 6, 9]], [4, 7, 2, 9, 6, 3, 1]], [[[2, 1, 3]], [2, 3, 1]], [[[]], []], [[[1, 2]], [1, null, 2]], [[[1]], [1]]],
    cpp: `if (!root) return nullptr;
TreeNode* l = invertTree(root->left);
TreeNode* r = invertTree(root->right);
root->left = r;
root->right = l;
return root;`,
    py: `if not root:
    return None
l = self.invertTree(root.left)
r = self.invertTree(root.right)
root.left, root.right = r, l
return root`,
  },
  {
    slug: 'binary-search', sig: 'search(nums:int[], target:int) -> int', hint: 'قسّم المجال للنص كل مرة: lo, hi, mid.',
    cases: [[[[-1, 0, 3, 5, 9, 12], 9], 4], [[[-1, 0, 3, 5, 9, 12], 2], -1], [[[5], 5], 0], [[[5], 3], -1], [[[1, 3, 5, 7], 1], 0], [[[1, 3, 5, 7], 7], 3]],
    cpp: `int lo = 0, hi = (int)nums.size() - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (nums[mid] == target) return mid;
    if (nums[mid] < target) lo = mid + 1; else hi = mid - 1;
}
return -1;`,
    py: `lo, hi = 0, len(nums) - 1
while lo <= hi:
    mid = (lo + hi) // 2
    if nums[mid] == target:
        return mid
    if nums[mid] < target:
        lo = mid + 1
    else:
        hi = mid - 1
return -1`,
  },
  {
    slug: 'climbing-stairs', sig: 'climbStairs(n:int) -> int', hint: 'عدد الطرق للدرجة n = طرق n-1 + طرق n-2 (فيبوناتشي).',
    cases: [[[1], 1], [[2], 2], [[3], 3], [[5], 8], [[10], 89], [[45], 1836311903]],
    cpp: `int a = 1, b = 1;
for (int i = 2; i <= n; i++) { int c = a + b; a = b; b = c; }
return b;`,
    py: `a, b = 1, 1
for _ in range(2, n + 1):
    a, b = b, a + b
return b`,
  },
  {
    slug: 'house-robber', sig: 'rob(nums:int[]) -> int', hint: 'DP: خد البيت أو سيبه، والأفضل بين الاتنين.',
    cases: [[[[1, 2, 3, 1]], 4], [[[2, 7, 9, 3, 1]], 12], [[[5]], 5], [[[2, 1, 1, 2]], 4], [[[0]], 0], [[[1, 2]], 2]],
    cpp: `int take = 0, skip = 0;
for (int x : nums) {
    int nt = skip + x;
    skip = max(skip, take);
    take = nt;
}
return max(take, skip);`,
    py: `take = skip = 0
for x in nums:
    take, skip = skip + x, max(skip, take)
return max(take, skip)`,
  },
  {
    slug: 'coin-change', sig: 'coinChange(coins:int[], amount:int) -> int', hint: 'DP على المبلغ: أقل عملات = 1 + أقل عملات للباقي.',
    cases: [[[[1, 2, 5], 11], 3], [[[2], 3], -1], [[[1], 0], 0], [[[1, 3, 4], 6], 2], [[[2, 5, 10, 1], 27], 4], [[[5], 10], 2]],
    cpp: `vector<int> dp(amount + 1, amount + 1);
dp[0] = 0;
for (int a = 1; a <= amount; a++)
    for (int c : coins)
        if (c <= a) dp[a] = min(dp[a], dp[a - c] + 1);
return dp[amount] > amount ? -1 : dp[amount];`,
    py: `INF = amount + 1
dp = [0] + [INF] * amount
for a in range(1, amount + 1):
    for c in coins:
        if c <= a:
            dp[a] = min(dp[a], dp[a - c] + 1)
return -1 if dp[amount] >= INF else dp[amount]`,
  },
  {
    slug: 'number-of-islands', sig: 'numIslands(grid:char[][]) -> int', hint: 'DFS يمسح كل جزيرة ويعدّها مرة واحدة.',
    cases: [[[[['1', '1', '0'], ['0', '1', '0'], ['1', '0', '1']]], 3], [[[['0']]], 0], [[[['1']]], 1], [[[['1', '0', '1', '0', '1']]], 3], [[[['1', '1'], ['1', '1']]], 1]],
    cx: `void sink(vector<vector<char>>& g, int r, int c) {
    if (r < 0 || c < 0 || r >= (int)g.size() || c >= (int)g[0].size() || g[r][c] != '1') return;
    g[r][c] = '0';
    sink(g, r + 1, c); sink(g, r - 1, c); sink(g, r, c + 1); sink(g, r, c - 1);
}`,
    cpp: `int count = 0;
for (int r = 0; r < (int)grid.size(); r++)
    for (int c = 0; c < (int)grid[0].size(); c++)
        if (grid[r][c] == '1') { count++; sink(grid, r, c); }
return count;`,
    py: `def sink(r, c):
    if r < 0 or c < 0 or r >= len(grid) or c >= len(grid[0]) or grid[r][c] != '1':
        return
    grid[r][c] = '0'
    sink(r + 1, c); sink(r - 1, c); sink(r, c + 1); sink(r, c - 1)
count = 0
for r in range(len(grid)):
    for c in range(len(grid[0])):
        if grid[r][c] == '1':
            count += 1
            sink(r, c)
return count`,
  },
  {
    slug: 'kth-largest-element-in-an-array', sig: 'findKthLargest(nums:int[], k:int) -> int', hint: 'رتّب تنازلياً وخد العنصر k، أو استخدم heap بحجم k.',
    cases: [[[[3, 2, 1, 5, 6, 4], 2], 5], [[[3, 2, 3, 1, 2, 4, 5, 5, 6], 4], 4], [[[1], 1], 1], [[[7, 7, 7], 2], 7], [[[-1, -5, -3], 1], -1]],
    cpp: `sort(nums.begin(), nums.end());
return nums[nums.size() - k];`,
    py: `return sorted(nums)[len(nums) - k]`,
  },
  {
    slug: 'top-k-frequent-elements', sig: 'topKFrequent(nums:int[], k:int) -> int[]', hint: 'عُدّ التكرار ثم خد أعلى k (heap أو bucket).', compare: true,
    cases: [[[[1, 1, 1, 2, 2, 3], 2], [1, 2]], [[[1], 1], [1]], [[[4, 4, 4, 5, 5, 6, 6, 6, 6], 2], [6, 4]], [[[7, 7, 8], 1], [7]]],
    cpp: `unordered_map<int, int> cnt;
for (int x : nums) cnt[x]++;
priority_queue<pair<int, int>> pq;
for (auto& kv : cnt) pq.push({kv.second, kv.first});
vector<int> res;
for (int i = 0; i < k; i++) { res.push_back(pq.top().second); pq.pop(); }
return res;`,
    py: `cnt = {}
for x in nums:
    cnt[x] = cnt.get(x, 0) + 1
return [v for v, _ in sorted(cnt.items(), key=lambda kv: -kv[1])[:k]]`,
  },
  {
    slug: 'product-of-array-except-self', sig: 'productExceptSelf(nums:int[]) -> int[]', hint: 'ناتج الضرب على اليسار × ناتج الضرب على اليمين، من غير قسمة.',
    cases: [[[[1, 2, 3, 4]], [24, 12, 8, 6]], [[[-1, 1, 0, -3, 3]], [0, 0, 9, 0, 0]], [[[2, 3]], [3, 2]], [[[0, 0]], [0, 0]], [[[5, 1, 1]], [1, 5, 5]]],
    cpp: `int n = nums.size();
vector<int> res(n, 1);
int left = 1;
for (int i = 0; i < n; i++) { res[i] = left; left *= nums[i]; }
int right = 1;
for (int i = n - 1; i >= 0; i--) { res[i] *= right; right *= nums[i]; }
return res;`,
    py: `n = len(nums)
res = [1] * n
left = 1
for i in range(n):
    res[i] = left
    left *= nums[i]
right = 1
for i in range(n - 1, -1, -1):
    res[i] *= right
    right *= nums[i]
return res`,
  },
  {
    slug: 'longest-substring-without-repeating-characters', sig: 'lengthOfLongestSubstring(s:string) -> int', hint: 'نافذة منزلقة: لما حرف يتكرر حرّك بداية النافذة.',
    cases: [[['abcabcbb'], 3], [['bbbbb'], 1], [['pwwkew'], 3], [[''], 0], [['abba'], 2], [['dvdf'], 3], [[' '], 1]],
    cpp: `unordered_map<char, int> last;
int best = 0, l = 0;
for (int i = 0; i < (int)s.size(); i++) {
    if (last.count(s[i]) && last[s[i]] >= l) l = last[s[i]] + 1;
    last[s[i]] = i;
    best = max(best, i - l + 1);
}
return best;`,
    py: `last = {}
best = l = 0
for i, ch in enumerate(s):
    if ch in last and last[ch] >= l:
        l = last[ch] + 1
    last[ch] = i
    best = max(best, i - l + 1)
return best`,
  },
  {
    slug: '3sum', sig: 'threeSum(nums:int[]) -> int[][]', hint: 'رتّب، ثبّت رقم، وبعدين two-pointers مع تخطي التكرار.', compare: U,
    cases: [[[[-1, 0, 1, 2, -1, -4]], [[-1, -1, 2], [-1, 0, 1]]], [[[0, 1, 1]], []], [[[0, 0, 0]], [[0, 0, 0]]], [[[0, 0, 0, 0]], [[0, 0, 0]]], [[[-2, 0, 1, 1, 2]], [[-2, 0, 2], [-2, 1, 1]]], [[[1, 2]], []]],
    cpp: `sort(nums.begin(), nums.end());
vector<vector<int>> res;
int n = nums.size();
for (int i = 0; i < n - 2; i++) {
    if (i > 0 && nums[i] == nums[i - 1]) continue;
    int l = i + 1, r = n - 1;
    while (l < r) {
        int s = nums[i] + nums[l] + nums[r];
        if (s < 0) l++;
        else if (s > 0) r--;
        else {
            res.push_back({nums[i], nums[l], nums[r]});
            l++; r--;
            while (l < r && nums[l] == nums[l - 1]) l++;
            while (l < r && nums[r] == nums[r + 1]) r--;
        }
    }
}
return res;`,
    py: `nums = sorted(nums)
res = []
n = len(nums)
for i in range(n - 2):
    if i > 0 and nums[i] == nums[i - 1]:
        continue
    l, r = i + 1, n - 1
    while l < r:
        s = nums[i] + nums[l] + nums[r]
        if s < 0:
            l += 1
        elif s > 0:
            r -= 1
        else:
            res.append([nums[i], nums[l], nums[r]])
            l += 1
            r -= 1
            while l < r and nums[l] == nums[l - 1]:
                l += 1
            while l < r and nums[r] == nums[r + 1]:
                r -= 1
return res`,
  },
  {
    slug: 'container-with-most-water', sig: 'maxArea(height:int[]) -> int', hint: 'مؤشران من الطرفين؛ حرّك الأقصر دائماً.',
    cases: [[[[1, 8, 6, 2, 5, 4, 8, 3, 7]], 49], [[[1, 1]], 1], [[[4, 3, 2, 1, 4]], 16], [[[1, 2, 1]], 2], [[[2, 3, 4, 5, 18, 17, 6]], 17]],
    cpp: `int l = 0, r = (int)height.size() - 1, best = 0;
while (l < r) {
    best = max(best, min(height[l], height[r]) * (r - l));
    if (height[l] < height[r]) l++; else r--;
}
return best;`,
    py: `l, r, best = 0, len(height) - 1, 0
while l < r:
    best = max(best, min(height[l], height[r]) * (r - l))
    if height[l] < height[r]:
        l += 1
    else:
        r -= 1
return best`,
  },
  {
    slug: 'course-schedule', sig: 'canFinish(numCourses:int, prerequisites:int[][]) -> bool', hint: 'Topological sort (Kahn): لو مفيش دورة هتخلّص كل المواد.',
    cases: [[[2, [[1, 0]]], true], [[2, [[1, 0], [0, 1]]], false], [[1, []], true], [[4, [[1, 0], [2, 1], [3, 2]]], true], [[3, [[0, 1], [1, 2], [2, 0]]], false], [[3, []], true]],
    cpp: `vector<vector<int>> g(numCourses);
vector<int> indeg(numCourses, 0);
for (auto& p : prerequisites) { g[p[1]].push_back(p[0]); indeg[p[0]]++; }
queue<int> q;
for (int i = 0; i < numCourses; i++) if (indeg[i] == 0) q.push(i);
int done = 0;
while (!q.empty()) {
    int u = q.front(); q.pop();
    done++;
    for (int v : g[u]) if (--indeg[v] == 0) q.push(v);
}
return done == numCourses;`,
    py: `g = [[] for _ in range(numCourses)]
indeg = [0] * numCourses
for a, b in prerequisites:
    g[b].append(a)
    indeg[a] += 1
q = [i for i in range(numCourses) if indeg[i] == 0]
done = 0
while q:
    u = q.pop()
    done += 1
    for v in g[u]:
        indeg[v] -= 1
        if indeg[v] == 0:
            q.append(v)
return done == numCourses`,
  },
  {
    slug: 'valid-anagram', sig: 'isAnagram(s:string, t:string) -> bool', hint: 'قارن عدّاد الحروف في الكلمتين.',
    cases: [[['anagram', 'nagaram'], true], [['rat', 'car'], false], [['a', 'a'], true], [['ab', 'a'], false], [['', ''], true]],
    cpp: `if (s.size() != t.size()) return false;
vector<int> cnt(26, 0);
for (int i = 0; i < (int)s.size(); i++) { cnt[s[i] - 'a']++; cnt[t[i] - 'a']--; }
for (int c : cnt) if (c != 0) return false;
return true;`,
    py: `if len(s) != len(t):
    return False
cnt = {}
for a, b in zip(s, t):
    cnt[a] = cnt.get(a, 0) + 1
    cnt[b] = cnt.get(b, 0) - 1
return all(v == 0 for v in cnt.values())`,
  },
  {
    slug: 'best-time-to-buy-and-sell-stock', sig: 'maxProfit(prices:int[]) -> int', hint: 'تابع أقل سعر لحد دلوقتي وأحسب الربح لو بعت النهارده.',
    cases: [[[[7, 1, 5, 3, 6, 4]], 5], [[[7, 6, 4, 3, 1]], 0], [[[1]], 0], [[[2, 4, 1]], 2], [[[3, 2, 6, 5, 0, 3]], 4]],
    cpp: `int lo = INT_MAX, best = 0;
for (int p : prices) { lo = min(lo, p); best = max(best, p - lo); }
return best;`,
    py: `lo, best = float('inf'), 0
for p in prices:
    lo = min(lo, p)
    best = max(best, p - lo)
return best`,
  },
  {
    slug: 'maximum-subarray', sig: 'maxSubArray(nums:int[]) -> int', hint: 'Kadane: ابدأ من جديد لو المجموع الحالي بقى سالب.',
    cases: [[[[-2, 1, -3, 4, -1, 2, 1, -5, 4]], 6], [[[1]], 1], [[[5, 4, -1, 7, 8]], 23], [[[-3, -1, -2]], -1], [[[-2, -1]], -1]],
    cpp: `int cur = nums[0], best = nums[0];
for (int i = 1; i < (int)nums.size(); i++) {
    cur = max(nums[i], cur + nums[i]);
    best = max(best, cur);
}
return best;`,
    py: `cur = best = nums[0]
for x in nums[1:]:
    cur = max(x, cur + x)
    best = max(best, cur)
return best`,
  },
  {
    slug: 'middle-of-the-linked-list', sig: 'middleNode(head:ListNode) -> ListNode', hint: 'مؤشر سريع (خطوتين) ومؤشر بطيء (خطوة).',
    cases: [[[[1, 2, 3, 4, 5]], [3, 4, 5]], [[[1, 2, 3, 4, 5, 6]], [4, 5, 6]], [[[1]], [1]], [[[1, 2]], [2]]],
    cpp: `ListNode* slow = head;
ListNode* fast = head;
while (fast && fast->next) { slow = slow->next; fast = fast->next->next; }
return slow;`,
    py: `slow = fast = head
while fast and fast.next:
    slow = slow.next
    fast = fast.next.next
return slow`,
  },
  {
    slug: 'same-tree', sig: 'isSameTree(p:TreeNode, q:TreeNode) -> bool', hint: 'قارن العقدتين وبعدين الابن الشمال واليمين بالتوازي.',
    cases: [[[[1, 2, 3], [1, 2, 3]], true], [[[1, 2], [1, null, 2]], false], [[[1, 2, 1], [1, 1, 2]], false], [[[], []], true], [[[1], []], false]],
    cpp: `if (!p && !q) return true;
if (!p || !q || p->val != q->val) return false;
return isSameTree(p->left, q->left) && isSameTree(p->right, q->right);`,
    py: `if not p and not q:
    return True
if not p or not q or p.val != q.val:
    return False
return self.isSameTree(p.left, q.left) and self.isSameTree(p.right, q.right)`,
  },
  {
    slug: 'symmetric-tree', sig: 'isSymmetric(root:TreeNode) -> bool', hint: 'قارن الشمال مع اليمين كمرآة (مقلوبين).',
    cases: [[[[1, 2, 2, 3, 4, 4, 3]], true], [[[1, 2, 2, null, 3, null, 3]], false], [[[1]], true], [[[]], true], [[[1, 2, 3]], false]],
    cx: `bool mirror(TreeNode* a, TreeNode* b) {
    if (!a && !b) return true;
    if (!a || !b || a->val != b->val) return false;
    return mirror(a->left, b->right) && mirror(a->right, b->left);
}`,
    cpp: `return mirror(root, root);`,
    py: `def mirror(a, b):
    if not a and not b:
        return True
    if not a or not b or a.val != b.val:
        return False
    return mirror(a.left, b.right) and mirror(a.right, b.left)
return mirror(root, root)`,
  },
  {
    slug: 'merge-intervals', sig: 'merge(intervals:int[][]) -> int[][]', hint: 'رتّب بالبداية ودمج أي فترة بتتقاطع مع آخر فترة.',
    cases: [[[[[1, 3], [2, 6], [8, 10], [15, 18]]], [[1, 6], [8, 10], [15, 18]]], [[[[1, 4], [4, 5]]], [[1, 5]]], [[[[1, 4], [0, 4]]], [[0, 4]]], [[[[5, 6], [1, 2]]], [[1, 2], [5, 6]]], [[[[1, 10], [2, 3], [4, 5]]], [[1, 10]]]],
    cpp: `sort(intervals.begin(), intervals.end(), [](const vector<int>& a, const vector<int>& b) { return a[0] < b[0]; });
vector<vector<int>> res;
for (auto& iv : intervals) {
    if (!res.empty() && iv[0] <= res.back()[1]) res.back()[1] = max(res.back()[1], iv[1]);
    else res.push_back({iv[0], iv[1]});
}
return res;`,
    py: `res = []
for s, e in sorted(intervals, key=lambda iv: iv[0]):
    if res and s <= res[-1][1]:
        res[-1][1] = max(res[-1][1], e)
    else:
        res.append([s, e])
return res`,
  },
  {
    slug: 'search-insert-position', sig: 'searchInsert(nums:int[], target:int) -> int', hint: 'Binary search يرجّع أول مكان >= target.',
    cases: [[[[1, 3, 5, 6], 5], 2], [[[1, 3, 5, 6], 2], 1], [[[1, 3, 5, 6], 7], 4], [[[1, 3, 5, 6], 0], 0], [[[1], 1], 0]],
    cpp: `int lo = 0, hi = nums.size();
while (lo < hi) {
    int mid = lo + (hi - lo) / 2;
    if (nums[mid] < target) lo = mid + 1; else hi = mid;
}
return lo;`,
    py: `lo, hi = 0, len(nums)
while lo < hi:
    mid = (lo + hi) // 2
    if nums[mid] < target:
        lo = mid + 1
    else:
        hi = mid
return lo`,
  },
  {
    slug: 'single-number', sig: 'singleNumber(nums:int[]) -> int', hint: 'XOR بيلغي الأرقام المكررة.',
    cases: [[[[2, 2, 1]], 1], [[[4, 1, 2, 1, 2]], 4], [[[1]], 1], [[[-1, -1, -2]], -2]],
    cpp: `int x = 0;
for (int v : nums) x ^= v;
return x;`,
    py: `x = 0
for v in nums:
    x ^= v
return x`,
  },
  {
    slug: 'missing-number', sig: 'missingNumber(nums:int[]) -> int', hint: 'مجموع 0..n ناقص مجموع المصفوفة.',
    cases: [[[[3, 0, 1]], 2], [[[0, 1]], 2], [[[9, 6, 4, 2, 3, 5, 7, 0, 1]], 8], [[[0]], 1], [[[1]], 0]],
    cpp: `int n = nums.size();
int total = n * (n + 1) / 2;
for (int v : nums) total -= v;
return total;`,
    py: `n = len(nums)
return n * (n + 1) // 2 - sum(nums)`,
  },
  {
    slug: 'majority-element', sig: 'majorityElement(nums:int[]) -> int', hint: 'Boyer-Moore: مرشّح وعدّاد يتلاشى مع المختلفين.',
    cases: [[[[3, 2, 3]], 3], [[[2, 2, 1, 1, 1, 2, 2]], 2], [[[1]], 1], [[[5, 5, 5, 1, 2]], 5], [[[1, 2, 1]], 1]],
    cpp: `int cand = 0, cnt = 0;
for (int v : nums) {
    if (cnt == 0) cand = v;
    cnt += (v == cand) ? 1 : -1;
}
return cand;`,
    py: `cand, cnt = 0, 0
for v in nums:
    if cnt == 0:
        cand = v
    cnt += 1 if v == cand else -1
return cand`,
  },
  {
    slug: 'plus-one', sig: 'plusOne(digits:int[]) -> int[]', hint: 'ابدأ من آخر خانة؛ الـ 9 بتبقى 0 والباقي يزيد 1.',
    cases: [[[[1, 2, 3]], [1, 2, 4]], [[[4, 3, 2, 1]], [4, 3, 2, 2]], [[[9]], [1, 0]], [[[9, 9]], [1, 0, 0]], [[[0]], [1]], [[[1, 9]], [2, 0]]],
    cpp: `int n = digits.size();
for (int i = n - 1; i >= 0; i--) {
    if (digits[i] < 9) { digits[i]++; return digits; }
    digits[i] = 0;
}
vector<int> res(n + 1, 0);
res[0] = 1;
return res;`,
    py: `n = len(digits)
for i in range(n - 1, -1, -1):
    if digits[i] < 9:
        digits[i] += 1
        return digits
    digits[i] = 0
return [1] + [0] * n`,
  },
  {
    slug: 'daily-temperatures', sig: 'dailyTemperatures(temperatures:int[]) -> int[]', hint: 'monotonic stack بيخزّن الأيام اللي لسه مستنية يوم أدفى.',
    cases: [[[[73, 74, 75, 71, 69, 72, 76, 73]], [1, 1, 4, 2, 1, 1, 0, 0]], [[[30, 40, 50, 60]], [1, 1, 1, 0]], [[[30, 60, 90]], [1, 1, 0]], [[[90, 80, 70]], [0, 0, 0]], [[[50]], [0]]],
    cpp: `int n = temperatures.size();
vector<int> res(n, 0);
stack<int> st;
for (int i = 0; i < n; i++) {
    while (!st.empty() && temperatures[st.top()] < temperatures[i]) {
        res[st.top()] = i - st.top();
        st.pop();
    }
    st.push(i);
}
return res;`,
    py: `n = len(temperatures)
res = [0] * n
st = []
for i in range(n):
    while st and temperatures[st[-1]] < temperatures[i]:
        j = st.pop()
        res[j] = i - j
    st.append(i)
return res`,
  },
  {
    slug: 'validate-binary-search-tree', sig: 'isValidBST(root:TreeNode) -> bool', hint: 'مرّر حدّ أدنى وأقصى لكل عقدة أثناء النزول.',
    cases: [[[[2, 1, 3]], true], [[[5, 1, 4, null, null, 3, 6]], false], [[[1]], true], [[[]], true], [[[2, 2, 2]], false], [[[5, 4, 6, null, null, 3, 7]], false], [[[2147483647]], true]],
    cx: `bool go(TreeNode* n, long long lo, long long hi) {
    if (!n) return true;
    if (n->val <= lo || n->val >= hi) return false;
    return go(n->left, lo, n->val) && go(n->right, n->val, hi);
}`,
    cpp: `return go(root, -4000000000LL, 4000000000LL);`,
    py: `def go(n, lo, hi):
    if not n:
        return True
    if n.val <= lo or n.val >= hi:
        return False
    return go(n.left, lo, n.val) and go(n.right, n.val, hi)
return go(root, float('-inf'), float('inf'))`,
  },
  {
    slug: 'binary-tree-level-order-traversal', sig: 'levelOrder(root:TreeNode) -> int[][]', hint: 'BFS بـ queue وعالج مستوى كامل في كل لفة.',
    cases: [[[[3, 9, 20, null, null, 15, 7]], [[3], [9, 20], [15, 7]]], [[[1]], [[1]]], [[[]], []], [[[1, 2, 3, 4, 5]], [[1], [2, 3], [4, 5]]], [[[1, null, 2]], [[1], [2]]]],
    cpp: `vector<vector<int>> res;
if (!root) return res;
queue<TreeNode*> q;
q.push(root);
while (!q.empty()) {
    int sz = q.size();
    vector<int> level;
    for (int i = 0; i < sz; i++) {
        TreeNode* n = q.front(); q.pop();
        level.push_back(n->val);
        if (n->left) q.push(n->left);
        if (n->right) q.push(n->right);
    }
    res.push_back(level);
}
return res;`,
    py: `res = []
if not root:
    return res
q = [root]
while q:
    res.append([n.val for n in q])
    nxt = []
    for n in q:
        if n.left:
            nxt.append(n.left)
        if n.right:
            nxt.append(n.right)
    q = nxt
return res`,
  },
  {
    slug: 'permutations', sig: 'permute(nums:int[]) -> int[][]', hint: 'Backtracking: اختار عنصر مش مستخدم، كمّل، وارجع.', compare: U,
    cases: [[[[1, 2, 3]], [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]], [[[0, 1]], [[0, 1], [1, 0]]], [[[1]], [[1]]], [[[5, 6]], [[5, 6], [6, 5]]]],
    cx: `void bt(vector<int>& nums, vector<int>& cur, vector<int>& used, vector<vector<int>>& res) {
    if (cur.size() == nums.size()) { res.push_back(cur); return; }
    for (int i = 0; i < (int)nums.size(); i++) {
        if (used[i]) continue;
        used[i] = 1; cur.push_back(nums[i]);
        bt(nums, cur, used, res);
        cur.pop_back(); used[i] = 0;
    }
}`,
    cpp: `vector<vector<int>> res;
vector<int> cur;
vector<int> used(nums.size(), 0);
bt(nums, cur, used, res);
return res;`,
    py: `res = []
cur = []
used = [False] * len(nums)
def bt():
    if len(cur) == len(nums):
        res.append(cur[:])
        return
    for i in range(len(nums)):
        if used[i]:
            continue
        used[i] = True
        cur.append(nums[i])
        bt()
        cur.pop()
        used[i] = False
bt()
return res`,
  },
  {
    slug: 'subsets', sig: 'subsets(nums:int[]) -> int[][]', hint: 'لكل عنصر: ادخله أو سيبه (أو bitmask).', compare: U,
    cases: [[[[1, 2, 3]], [[], [1], [2], [1, 2], [3], [1, 3], [2, 3], [1, 2, 3]]], [[[0]], [[], [0]]], [[[1, 2]], [[], [1], [2], [1, 2]]], [[[4, 5, 6, 7]], [[], [4], [5], [4, 5], [6], [4, 6], [5, 6], [4, 5, 6], [7], [4, 7], [5, 7], [4, 5, 7], [6, 7], [4, 6, 7], [5, 6, 7], [4, 5, 6, 7]]]],
    cpp: `int n = nums.size();
vector<vector<int>> res;
for (int mask = 0; mask < (1 << n); mask++) {
    vector<int> cur;
    for (int i = 0; i < n; i++) if (mask & (1 << i)) cur.push_back(nums[i]);
    res.push_back(cur);
}
return res;`,
    py: `res = [[]]
for x in nums:
    res += [s + [x] for s in res]
return res`,
  },
  {
    slug: 'search-in-rotated-sorted-array', sig: 'search(nums:int[], target:int) -> int', hint: 'Binary search: واحد من النصفين دايماً مرتّب.',
    cases: [[[[4, 5, 6, 7, 0, 1, 2], 0], 4], [[[4, 5, 6, 7, 0, 1, 2], 3], -1], [[[1], 0], -1], [[[1], 1], 0], [[[3, 1], 1], 1], [[[5, 1, 3], 5], 0], [[[6, 7, 1, 2, 3, 4, 5], 6], 0]],
    cpp: `int lo = 0, hi = (int)nums.size() - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (nums[mid] == target) return mid;
    if (nums[lo] <= nums[mid]) {
        if (nums[lo] <= target && target < nums[mid]) hi = mid - 1; else lo = mid + 1;
    } else {
        if (nums[mid] < target && target <= nums[hi]) lo = mid + 1; else hi = mid - 1;
    }
}
return -1;`,
    py: `lo, hi = 0, len(nums) - 1
while lo <= hi:
    mid = (lo + hi) // 2
    if nums[mid] == target:
        return mid
    if nums[lo] <= nums[mid]:
        if nums[lo] <= target < nums[mid]:
            hi = mid - 1
        else:
            lo = mid + 1
    else:
        if nums[mid] < target <= nums[hi]:
            lo = mid + 1
        else:
            hi = mid - 1
return -1`,
  },
  {
    slug: 'find-minimum-in-rotated-sorted-array', sig: 'findMin(nums:int[]) -> int', hint: 'قارن mid بآخر عنصر لتعرف الأصغر في أنهي نص.',
    cases: [[[[3, 4, 5, 1, 2]], 1], [[[4, 5, 6, 7, 0, 1, 2]], 0], [[[11, 13, 15, 17]], 11], [[[2, 1]], 1], [[[1]], 1]],
    cpp: `int lo = 0, hi = (int)nums.size() - 1;
while (lo < hi) {
    int mid = lo + (hi - lo) / 2;
    if (nums[mid] > nums[hi]) lo = mid + 1; else hi = mid;
}
return nums[lo];`,
    py: `lo, hi = 0, len(nums) - 1
while lo < hi:
    mid = (lo + hi) // 2
    if nums[mid] > nums[hi]:
        lo = mid + 1
    else:
        hi = mid
return nums[lo]`,
  },
  {
    slug: 'jump-game', sig: 'canJump(nums:int[]) -> bool', hint: 'Greedy: تابع أبعد نقطة تقدر توصلها.',
    cases: [[[[2, 3, 1, 1, 4]], true], [[[3, 2, 1, 0, 4]], false], [[[0]], true], [[[2, 0, 0]], true], [[[1, 0, 1]], false], [[[0, 1]], false]],
    cpp: `int reach = 0;
for (int i = 0; i < (int)nums.size(); i++) {
    if (i > reach) return false;
    reach = max(reach, i + nums[i]);
}
return true;`,
    py: `reach = 0
for i, v in enumerate(nums):
    if i > reach:
        return False
    reach = max(reach, i + v)
return True`,
  },
  {
    slug: 'unique-paths', sig: 'uniquePaths(m:int, n:int) -> int', hint: 'DP: طرق الخلية = طرق اللي فوقها + اللي على شمالها.',
    cases: [[[3, 7], 28], [[3, 2], 3], [[1, 1], 1], [[3, 3], 6], [[1, 5], 1], [[7, 3], 28]],
    cpp: `vector<int> dp(n, 1);
for (int r = 1; r < m; r++)
    for (int c = 1; c < n; c++) dp[c] += dp[c - 1];
return dp[n - 1];`,
    py: `dp = [1] * n
for _ in range(1, m):
    for c in range(1, n):
        dp[c] += dp[c - 1]
return dp[n - 1]`,
  },
  {
    slug: 'min-cost-climbing-stairs', sig: 'minCostClimbingStairs(cost:int[]) -> int', hint: 'DP: أقل تكلفة للوصول لدرجة = تكلفتها + أقل من الدرجتين اللي قبلها.',
    cases: [[[[10, 15, 20]], 15], [[[1, 100, 1, 1, 1, 100, 1, 1, 100, 1]], 6], [[[0, 0]], 0], [[[5, 1]], 1], [[[1, 2, 3]], 2]],
    cpp: `int a = cost[0], b = cost[1];
for (int i = 2; i < (int)cost.size(); i++) {
    int c = cost[i] + min(a, b);
    a = b; b = c;
}
return min(a, b);`,
    py: `a, b = cost[0], cost[1]
for i in range(2, len(cost)):
    a, b = b, cost[i] + min(a, b)
return min(a, b)`,
  },
  {
    slug: 'happy-number', sig: 'isHappy(n:int) -> bool', hint: 'اجمع مربعات الأرقام؛ لو رجعت لرقم شفته يبقى دورة.',
    cases: [[[19], true], [[2], false], [[1], true], [[7], true], [[4], false], [[100], true]],
    cpp: `set<int> seen;
while (n != 1 && !seen.count(n)) {
    seen.insert(n);
    int s = 0;
    while (n > 0) { int d = n % 10; s += d * d; n /= 10; }
    n = s;
}
return n == 1;`,
    py: `seen = set()
while n != 1 and n not in seen:
    seen.add(n)
    n = sum(int(d) ** 2 for d in str(n))
return n == 1`,
  },
  {
    slug: 'two-sum-ii-input-array-is-sorted', sig: 'twoSum(numbers:int[], target:int) -> int[]', hint: 'المصفوفة مرتبة: two-pointers من الطرفين (الفهرس يبدأ من 1).',
    cases: [[[[2, 7, 11, 15], 9], [1, 2]], [[[2, 3, 4], 6], [1, 3]], [[[-1, 0], -1], [1, 2]], [[[1, 2, 3, 4, 4, 9, 56, 90], 8], [4, 5]], [[[5, 25, 75], 100], [2, 3]]],
    cpp: `int l = 0, r = (int)numbers.size() - 1;
while (l < r) {
    int s = numbers[l] + numbers[r];
    if (s == target) return {l + 1, r + 1};
    if (s < target) l++; else r--;
}
return {};`,
    py: `l, r = 0, len(numbers) - 1
while l < r:
    s = numbers[l] + numbers[r]
    if s == target:
        return [l + 1, r + 1]
    if s < target:
        l += 1
    else:
        r -= 1
return []`,
  },
  {
    slug: 'squares-of-a-sorted-array', sig: 'sortedSquares(nums:int[]) -> int[]', hint: 'أكبر مربع دايماً عند أحد الطرفين؛ املأ النتيجة من الآخر.',
    cases: [[[[-4, -1, 0, 3, 10]], [0, 1, 9, 16, 100]], [[[-7, -3, 2, 3, 11]], [4, 9, 9, 49, 121]], [[[1]], [1]], [[[-5, -3, -1]], [1, 9, 25]], [[[0, 0]], [0, 0]]],
    cpp: `int n = nums.size();
vector<int> res(n, 0);
int l = 0, r = n - 1;
for (int i = n - 1; i >= 0; i--) {
    if (abs(nums[l]) > abs(nums[r])) { res[i] = nums[l] * nums[l]; l++; }
    else { res[i] = nums[r] * nums[r]; r--; }
}
return res;`,
    py: `n = len(nums)
res = [0] * n
l, r = 0, n - 1
for i in range(n - 1, -1, -1):
    if abs(nums[l]) > abs(nums[r]):
        res[i] = nums[l] ** 2
        l += 1
    else:
        res[i] = nums[r] ** 2
        r -= 1
return res`,
  },
  {
    slug: 'fizz-buzz', sig: 'fizzBuzz(n:int) -> string[]', hint: 'افحص القسمة على 15 الأول، وبعدين 3 و 5.',
    cases: [[[3], ['1', '2', 'Fizz']], [[5], ['1', '2', 'Fizz', '4', 'Buzz']], [[1], ['1']], [[15], ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz']]],
    cpp: `vector<string> res;
for (int i = 1; i <= n; i++) {
    if (i % 15 == 0) res.push_back("FizzBuzz");
    else if (i % 3 == 0) res.push_back("Fizz");
    else if (i % 5 == 0) res.push_back("Buzz");
    else res.push_back(to_string(i));
}
return res;`,
    py: `res = []
for i in range(1, n + 1):
    if i % 15 == 0:
        res.append('FizzBuzz')
    elif i % 3 == 0:
        res.append('Fizz')
    elif i % 5 == 0:
        res.append('Buzz')
    else:
        res.append(str(i))
return res`,
  },
  {
    slug: 'power-of-two', sig: 'isPowerOfTwo(n:int) -> bool', hint: 'الأس 2 فيه bit واحد بس: n & (n - 1) == 0.',
    cases: [[[1], true], [[16], true], [[3], false], [[0], false], [[-16], false], [[1024], true], [[6], false]],
    cpp: `return n > 0 && (n & (n - 1)) == 0;`,
    py: `return n > 0 and (n & (n - 1)) == 0`,
  },
  {
    slug: 'group-anagrams', sig: 'groupAnagrams(strs:string[]) -> string[][]', hint: 'الكلمات المتجانسة ليها نفس المفتاح بعد ترتيب الحروف.', compare: U,
    cases: [[[['eat', 'tea', 'tan', 'ate', 'nat', 'bat']], [['bat'], ['nat', 'tan'], ['ate', 'eat', 'tea']]], [[['']], [['']]], [[['a']], [['a']]], [[['ab', 'ba', 'abc']], [['ab', 'ba'], ['abc']]]],
    cpp: `map<string, vector<string>> groups;
for (auto& w : strs) {
    string key = w;
    sort(key.begin(), key.end());
    groups[key].push_back(w);
}
vector<vector<string>> res;
for (auto& kv : groups) res.push_back(kv.second);
return res;`,
    py: `groups = {}
for w in strs:
    groups.setdefault(''.join(sorted(w)), []).append(w)
return list(groups.values())`,
  },
  {
    slug: 'valid-palindrome', sig: 'isPalindrome(s:string) -> bool', hint: 'two-pointers وتجاهل أي حرف مش حرف/رقم.',
    cases: [[['A man, a plan, a canal: Panama'], true], [['race a car'], false], [[' '], true], [['0P'], false], [['ab_a'], true], [['a.'], true]],
    cpp: `int l = 0, r = (int)s.size() - 1;
while (l < r) {
    char a = s[l], b = s[r];
    bool aok = (a >= 'a' && a <= 'z') || (a >= 'A' && a <= 'Z') || (a >= '0' && a <= '9');
    bool bok = (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9');
    if (!aok) { l++; continue; }
    if (!bok) { r--; continue; }
    if (a >= 'A' && a <= 'Z') a = a - 'A' + 'a';
    if (b >= 'A' && b <= 'Z') b = b - 'A' + 'a';
    if (a != b) return false;
    l++; r--;
}
return true;`,
    py: `t = [c.lower() for c in s if c.isalnum()]
return t == t[::-1]`,
  },
].map(build);

export const PROBLEM_SLUGS = PROBLEMS.map(p => p.slug);
