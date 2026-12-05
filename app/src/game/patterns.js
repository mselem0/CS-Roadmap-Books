// Pattern tags: a canonical pattern list (with Arabic names) and `patternOf(problem, lesson)`.
// Resolution order: per-slug override -> slug keyword rules -> lesson id/stage rules -> 'other'.
// Pure helpers (no store access). `patternStats` / `weakestPatterns` live in patternStats.js (they need the
// mistake log); this file only knows the plan.

/** Canonical patterns. `other` is the generic fallback and is never counted as "classified". */
export const PATTERN_LIST = [
  { id: 'arrays-hashing', en: 'Arrays & Hashing', ar: 'المصفوفات والـ Hashing' },
  { id: 'two-pointers', en: 'Two Pointers', ar: 'المؤشران' },
  { id: 'sliding-window', en: 'Sliding Window', ar: 'النافذة المتحركة' },
  { id: 'stack', en: 'Stack', ar: 'الـ Stack' },
  { id: 'monotonic-stack', en: 'Monotonic Stack', ar: 'الـ Stack الرتيب' },
  { id: 'binary-search', en: 'Binary Search', ar: 'البحث الثنائي' },
  { id: 'linked-list', en: 'Linked List', ar: 'القوائم المترابطة' },
  { id: 'trees', en: 'Trees', ar: 'الأشجار' },
  { id: 'tries', en: 'Tries', ar: 'أشجار البادئات' },
  { id: 'heap', en: 'Heap / Priority Queue', ar: 'الـ Heap وطابور الأولوية' },
  { id: 'backtracking', en: 'Backtracking', ar: 'التراجع (Backtracking)' },
  { id: 'graphs', en: 'Graphs', ar: 'الجرافات' },
  { id: 'union-find', en: 'Union-Find', ar: 'الاتحاد والبحث (Union-Find)' },
  { id: 'dp-1d', en: '1-D DP', ar: 'برمجة ديناميكية أحادية' },
  { id: 'dp-2d', en: '2-D DP', ar: 'برمجة ديناميكية ثنائية' },
  { id: 'greedy', en: 'Greedy', ar: 'الطمع (Greedy)' },
  { id: 'intervals', en: 'Intervals', ar: 'الفترات' },
  { id: 'math-bits', en: 'Math & Bits', ar: 'الرياضيات والبتات' },
  { id: 'design', en: 'Design', ar: 'تصميم هياكل البيانات' },
  { id: 'simulation', en: 'Strings & Simulation', ar: 'النصوص والمحاكاة' },
  { id: 'sorting', en: 'Sorting', ar: 'الترتيب' },
  { id: 'recursion', en: 'Recursion', ar: 'الاستدعاء الذاتي' },
  { id: 'sql', en: 'SQL', ar: 'SQL' },
  { id: 'other', en: 'Other', ar: 'أخرى' },
];
export const PATTERN_IDS = PATTERN_LIST.map(p => p.id);
const META = new Map(PATTERN_LIST.map(p => [p.id, p]));
export const patternMeta = id => META.get(id) || META.get('other');
export const patternName = id => patternMeta(id).ar;
/** Patterns that carry real information (everything but the fallback). */
export const CLASSIFIED_IDS = PATTERN_IDS.filter(id => id !== 'other');

/** Older free-text practice-log labels (practice.js PATTERNS) -> canonical ids. */
export const LEGACY_LABELS = {
  'Arrays & Hashing': 'arrays-hashing', 'Two Pointers': 'two-pointers', 'Sliding Window': 'sliding-window', Stack: 'stack',
  'Binary Search': 'binary-search', 'Linked List': 'linked-list', Trees: 'trees', Tries: 'tries', 'Heap / Priority Queue': 'heap',
  Backtracking: 'backtracking', Graphs: 'graphs', 'Advanced Graphs': 'graphs', '1-D DP': 'dp-1d', '2-D DP': 'dp-2d', Greedy: 'greedy',
  Intervals: 'intervals', 'Math & Bits': 'math-bits', SQL: 'sql', Other: 'other',
};
export const patternFromLabel = label => (PATTERN_IDS.includes(label) ? label : LEGACY_LABELS[label] || 'other');

/** Slugs whose pattern the keyword rules or the lesson would get wrong (or can't know). One line per pattern. */
const S = (s) => s.split(/\s+/).filter(Boolean);
const OVERRIDE_TABLE = {
  'arrays-hashing': S(`contains-duplicate-ii valid-anagram group-anagrams two-sum top-k-frequent-elements product-of-array-except-self
    longest-consecutive-sequence subarray-sum-equals-k intersection-of-two-arrays check-if-all-characters-have-equal-number-of-occurrences
    max-number-of-k-sum-pairs group-the-people-given-the-group-size-they-belong-to first-letter-to-appear-twice word-pattern isomorphic-strings
    find-words-that-can-be-formed-by-characters majority-element rotate-array range-sum-query-immutable range-sum-query-2d-immutable
    find-pivot-index contiguous-array subarray-sums-divisible-by-k corporate-flight-bookings apply-operations-to-an-array
    sort-array-by-parity-ii find-all-duplicates-in-an-array find-the-duplicate-number find-all-numbers-disappeared-in-an-array
    find-the-difference bulls-and-cows contains-duplicate running-sum-of-1d-array concatenation-of-array shuffle-the-array
    how-many-numbers-are-smaller-than-the-current-number richest-customer-wealth jewels-and-stones set-matrix-zeroes rotate-image
    valid-sudoku continuous-subarray-sum time-based-key-value-store sort-the-students-by-their-kth-score unique-email-addresses
    check-if-the-sentence-is-pangram relative-ranks employee-importance remove-element remove-duplicates-from-sorted-array-ii
    summary-ranges search-a-2d-matrix search-a-2d-matrix-ii spiral-matrix transpose-matrix move-zeroes remove-duplicates-from-sorted-array
    find-the-highest-altitude can-place-flowers excel-sheet-column-number most-frequent-subtree-sum find-duplicate-subtrees
    least-number-of-unique-integers-after-k-removals sort-array-by-increasing-frequency sort-characters-by-frequency
    maximum-sum-of-two-non-overlapping-subarrays product-of-the-last-k-numbers snapshot-array online-election
    intersection-of-two-arrays-ii keyboard-row binary-watch global-and-local-inversions hamming-distance minimum-absolute-difference
    flipping-an-image max-consecutive-ones minimum-index-sum-of-two-lists battleships-in-a-board destination-city equal-row-and-column-pairs
    image-smoother maximum-number-of-balloons toeplitz-matrix lucky-numbers-in-a-matrix reshape-the-matrix valid-mountain-array monotonic-array
    unique-number-of-occurrences find-lucky-integer-in-the-array k-diff-pairs-in-an-array longest-harmonious-subsequence number-of-good-pairs
    ransom-note first-unique-character-in-a-string sum-of-unique-elements k-items-with-the-maximum-sum contains-duplicate-iii
    can-make-arithmetic-progression-from-sequence arithmetic-slices fair-candy-swap distribute-candies kids-with-the-greatest-number-of-candies`),
  'two-pointers': S(`valid-palindrome valid-palindrome-ii long-pressed-name two-sum-ii-input-array-is-sorted 3sum container-with-most-water
    trapping-rain-water is-subsequence merge-sorted-array reverse-string reverse-vowels-of-a-string reverse-string-ii palindrome-number
    squares-of-a-sorted-array reverse-words-in-a-string reverse-words-in-a-string-iii merge-strings-alternately longest-common-prefix
    backspace-string-compare reverse-prefix-of-word sum-of-square-numbers reverse-only-letters boats-to-save-people`),
  'sliding-window': S(`best-time-to-buy-and-sell-stock longest-substring-without-repeating-characters longest-repeating-character-replacement
    permutation-in-string minimum-window-substring max-consecutive-ones-iii maximum-average-subarray-i maximum-subarray
    find-all-anagrams-in-a-string fruit-into-baskets minimum-size-subarray-sum subarray-product-less-than-k longest-mountain-in-array
    sliding-window-maximum subarrays-with-k-different-integers grumpy-bookstore-owner count-number-of-nice-subarrays
    get-equal-substrings-within-budget maximum-ascending-subarray-sum longest-continuous-increasing-subsequence
    frequency-of-the-most-frequent-element`),
  stack: S(`valid-parentheses min-stack evaluate-reverse-polish-notation minimum-remove-to-make-valid-parentheses
    remove-all-adjacent-duplicates-in-string asteroid-collision decode-string basic-calculator-ii longest-valid-parentheses
    minimum-add-to-make-parentheses-valid simplify-path remove-k-digits baseball-game make-the-string-great generate-parentheses
    implement-queue-using-stacks implement-stack-using-queues`),
  'monotonic-stack': S(`daily-temperatures next-greater-element-i car-fleet largest-rectangle-in-histogram maximal-rectangle
    online-stock-span sum-of-subarray-minimums final-prices-with-a-special-discount-in-a-shop`),
  'binary-search': S(`binary-search search-in-rotated-sorted-array koko-eating-bananas sqrtx search-insert-position find-peak-element
    find-minimum-in-rotated-sorted-array find-first-and-last-position-of-element-in-sorted-array guess-number-higher-or-lower first-bad-version
    capacity-to-ship-packages-within-d-days split-array-largest-sum median-of-two-sorted-arrays valid-perfect-square kth-missing-positive-number heaters
    find-the-index-of-the-first-occurrence-in-a-string random-pick-with-weight`),
  'linked-list': S(`reverse-linked-list merge-two-sorted-lists linked-list-cycle linked-list-cycle-ii remove-linked-list-elements
    palindrome-linked-list middle-of-the-linked-list delete-node-in-a-linked-list swapping-nodes-in-a-linked-list
    delete-the-middle-node-of-a-linked-list merge-nodes-in-between-zeros reverse-nodes-in-k-group remove-nth-node-from-end-of-list reorder-list
    copy-list-with-random-pointer add-two-numbers maximum-twin-sum-of-a-linked-list insertion-sort-list sort-list merge-k-sorted-lists
    reverse-linked-list-ii rotate-list odd-even-linked-list remove-duplicates-from-sorted-list remove-duplicates-from-sorted-list-ii
    swap-nodes-in-pairs partition-list intersection-of-two-linked-lists linked-list-components`),
  trees: S(`invert-binary-tree maximum-depth-of-binary-tree binary-tree-inorder-traversal binary-tree-level-order-traversal
    binary-tree-right-side-view search-in-a-binary-search-tree insert-into-a-binary-search-tree validate-binary-search-tree delete-node-in-a-bst
    kth-smallest-element-in-a-bst balance-a-binary-search-tree convert-sorted-array-to-binary-search-tree same-tree subtree-of-another-tree
    diameter-of-binary-tree lowest-common-ancestor-of-a-binary-search-tree count-good-nodes-in-binary-tree
    construct-binary-tree-from-preorder-and-inorder-traversal binary-tree-maximum-path-sum lowest-common-ancestor-of-a-binary-tree
    serialize-and-deserialize-binary-tree balanced-binary-tree binary-tree-paths count-complete-tree-nodes path-sum path-sum-ii path-sum-iii
    sum-root-to-leaf-numbers sum-of-left-leaves symmetric-tree populating-next-right-pointers-in-each-node
    populating-next-right-pointers-in-each-node-ii range-sum-of-bst minimum-difference-between-bst-nodes binary-search-tree-iterator
    maximum-width-of-binary-tree flatten-binary-tree-to-linked-list unique-binary-search-trees binary-tree-zigzag-level-order-traversal
    all-nodes-distance-k-in-binary-tree kth-ancestor-of-a-tree-node minimum-height-trees`),
  tries: S(`implement-trie-prefix-tree design-add-and-search-words-data-structure word-search-ii`),
  heap: S(`kth-largest-element-in-a-stream last-stone-weight kth-largest-element-in-an-array k-closest-points-to-origin task-scheduler
    find-median-from-data-stream reorganize-string ugly-number-ii single-threaded-cpu top-k-frequent-words find-the-kth-largest-integer-in-the-array
    stock-price-fluctuation largest-perimeter-triangle bag-of-tokens`),
  backtracking: S(`subsets subsets-ii combinations combination-sum combination-sum-ii combination-sum-iii permutations permutations-ii word-search
    n-queens palindrome-partitioning letter-combinations-of-a-phone-number restore-ip-addresses letter-case-permutation beautiful-arrangement
    matchsticks-to-square partition-to-k-equal-subset-sums partition-to-k-equal-sum-subsets numbers-with-same-consecutive-differences gray-code next-permutation`),
  graphs: S(`number-of-islands flood-fill max-area-of-island find-the-town-judge keys-and-rooms clone-graph find-center-of-star-graph
    rotting-oranges shortest-path-in-binary-matrix word-ladder course-schedule course-schedule-ii surrounded-regions pacific-atlantic-water-flow
    01-matrix is-graph-bipartite cheapest-flights-within-k-stops network-delay-time path-with-maximum-probability path-with-minimum-effort
    swim-in-rising-water reconstruct-itinerary min-cost-to-connect-all-points critical-connections-in-a-network parallel-courses-iii
    find-eventual-safe-states all-paths-from-source-to-target evaluate-division possible-bipartition open-the-lock number-of-closed-islands
    as-far-from-land-as-possible count-sub-islands island-perimeter longest-increasing-path-in-a-matrix game-of-life
    find-the-city-with-the-smallest-number-of-neighbors-at-a-threshold-distance jump-game-iii minimum-genetic-mutation`),
  'union-find': S(`number-of-provinces find-if-path-exists-in-graph redundant-connection accounts-merge satisfiability-of-equality-equations
    most-stones-removed-with-same-row-or-column regions-cut-by-slashes find-critical-and-pseudo-critical-edges-in-minimum-spanning-tree
    graph-connectivity-with-threshold`),
  'dp-1d': S(`climbing-stairs min-cost-climbing-stairs house-robber house-robber-ii coin-change perfect-squares combination-sum-iv
    longest-increasing-subsequence number-of-longest-increasing-subsequence maximum-product-subarray decode-ways word-break palindromic-substrings
    delete-and-earn longest-string-chain fibonacci-number knight-dialer russian-doll-envelopes longest-palindromic-substring
    longest-palindrome house-robber-iii integer-break`),
  'dp-2d': S(`partition-equal-subset-sum target-sum last-stone-weight-ii longest-common-subsequence edit-distance delete-operation-for-two-strings
    unique-paths unique-paths-ii minimum-path-sum maximal-square coin-change-ii interleaving-string best-time-to-buy-and-sell-stock-with-cooldown
    triangle ones-and-zeroes out-of-boundary-paths minimum-falling-path-sum longest-palindromic-subsequence`),
  greedy: S(`assign-cookies lemonade-change best-time-to-buy-and-sell-stock-ii jump-game jump-game-ii gas-station partition-labels candy
    car-pooling two-city-scheduling merge-triplets-to-form-target-triplet hand-of-straights increasing-triplet-subsequence
    divide-intervals-into-minimum-number-of-groups largest-number find-the-highest-altitude`),
  intervals: S(`merge-intervals insert-interval non-overlapping-intervals minimum-number-of-arrows-to-burst-balloons interval-list-intersections
    my-calendar-i my-calendar-ii`),
  'math-bits': S(`power-of-two power-of-four single-number single-number-ii number-of-1-bits counting-bits missing-number reverse-bits
    sum-of-two-integers happy-number count-primes add-digits add-binary add-strings add-to-array-form-of-integer plus-one pascals-triangle
    pascals-triangle-ii ugly-number reverse-integer powx-n multiply-strings integer-to-roman roman-to-integer convert-a-number-to-hexadecimal
    greatest-common-divisor-of-strings subtract-the-product-and-sum-of-digits-of-an-integer number-of-steps-to-reduce-a-number-to-zero
    calculate-money-in-leetcode-bank find-numbers-with-even-number-of-digits excel-sheet-column-title compare-version-numbers h-index
    rotate-function maximum-gap arranging-coins average-salary-excluding-the-minimum-and-maximum-salary self-dividing-numbers
    largest-3-same-digit-number-in-string base-7`),
  design: S(`design-hashset design-hashmap design-circular-queue lru-cache design-twitter insert-delete-getrandom-o1 design-parking-system
    design-an-ordered-stream design-underground-system design-browser-history design-linked-list design-authentication-manager
    seat-reservation-manager shuffle-an-array implement-magic-dictionary design-a-number-container-system`),
  simulation: S(`fizz-buzz palindrome-number string-compression longest-common-prefix count-and-say license-key-formatting
    length-of-last-word detect-capital rotate-string string-to-integer-atoi zigzag-conversion defanging-an-ip-address goal-parser-interpretation
    diagonal-traverse goat-latin sorting-the-sentence shuffle-string robot-return-to-origin uncommon-words-from-two-sentences
    walking-robot-simulation most-common-word count-the-number-of-consistent-strings count-items-matching-a-rule
    check-if-two-string-arrays-are-equivalent find-the-winner-of-the-circular-game exclusive-time-of-functions`),
  sorting: S(`sort-an-array height-checker relative-sort-array sort-colors sort-the-people sort-array-by-parity array-partition`),
  recursion: S(`k-th-symbol-in-grammar`),
  sql: S(`combine-two-tables employee-bonus queries-quality-and-percentage monthly-transactions-i department-top-three-salaries restaurant-growth
    customers-who-bought-all-products product-sales-analysis-iii rising-temperature game-play-analysis-iv last-person-to-fit-in-the-bus
    nth-highest-salary consecutive-numbers rank-scores`),
};
/** First listing wins when a slug appears twice, so the order of keys above is the tie-break. */
export const SLUG_PATTERN = (() => {
  const m = new Map();
  for (const [pat, slugs] of Object.entries(OVERRIDE_TABLE)) for (const s of slugs) if (!m.has(s)) m.set(s, pat);
  return m;
})();

/** Keyword rules for slugs that were not listed (new curriculum content). Order matters. */
const SLUG_RULES = [
  [/^design-|-iterator$|^lru|^implement-(queue|stack|trie)/, 'design'],
  [/trie|^word-search-ii/, 'tries'],
  [/linked-list|^list-|-list$|^reverse-nodes|^swap-nodes/, 'linked-list'],
  [/binary-search-tree|binary-tree|-bst|-trees?$|-trees?-|^tree-/, 'trees'],
  [/island|-graph|graph-|^course-schedule|-path-in-|network|-grid/, 'graphs'],
  [/parenthes|-stack/, 'stack'],
  [/interval|meeting-room|calendar/, 'intervals'],
  [/subsequence|-dp$|stairs|robber|knapsack|-coin|^coin-/, 'dp-1d'],
  [/subarray|substring|-window|window-/, 'sliding-window'],
  [/permutation|combination|subsets|^n-queens|-partition/, 'backtracking'],
  [/kth-|top-k|median-|-heap|priority/, 'heap'],
  [/sorted-array|search-|-search|rotated/, 'binary-search'],
  [/palindrome|two-sum-ii|container-with|-pointers/, 'two-pointers'],
  [/^sort-|-sort|^sorted-|^merge-sort/, 'sorting'],
  [/^power-of|^number-of-1-bits|-bits?$|^bit|^single-number|-xor|-binary$|-digits?$|prime|gcd|^sum-of|^count-(primes|numbers)/, 'math-bits'],
  [/matrix|anagram|duplicate|-sum$|frequency|^group-|-occurrences|hash|^valid-sudoku|-array$|array-/, 'arrays-hashing'],
  [/string|word|-char|letter|^roman-|^reverse-|^add-|zigzag|-simulat/, 'simulation'],
];

/** Stage / lesson-id rules used when the slug alone says nothing (e.g. Codeforces ids). */
const LESSON_RULES = [
  [/^ds\.linear\.monotonic|monotonic/, 'monotonic-stack'], [/^ds\.linear\.stack/, 'stack'], [/^ds\.linear\.(lists|dll|lru)/, 'linked-list'],
  [/^ds\.linear\.queue/, 'design'], [/^ds\.trees\.tries/, 'tries'], [/^ds\.trees/, 'trees'], [/^ds\.heap/, 'heap'],
  [/^ds\.(hash|analysis)/, 'arrays-hashing'], [/^ds\.sorting/, 'sorting'], [/^ds\.practice\.two-pointers/, 'two-pointers'],
  [/^ds\.practice\.sliding/, 'sliding-window'], [/^ds\.practice\.binary/, 'binary-search'], [/^ds\.disjoint/, 'union-find'],
  [/^ds\.graphs/, 'graphs'], [/^ds\.recursion/, 'recursion'], [/^alg\.(backtrack|search)/, 'backtracking'], [/^alg\.greedy\.intervals/, 'intervals'],
  [/^alg\.greedy/, 'greedy'], [/^alg\.dp\.(2d|grid|strings|knapsack)/, 'dp-2d'], [/^alg\.dp/, 'dp-1d'], [/^alg\.prefix/, 'arrays-hashing'],
  [/^alg\.(bits|math)/, 'math-bits'], [/^alg\.two-pointers/, 'sliding-window'], [/^alg\.binary/, 'binary-search'], [/^alg\.graph/, 'graphs'],
  [/^int\.set\.graphs/, 'graphs'], [/^int\.set\.trees/, 'trees'], [/^int\.set\.dp/, 'dp-2d'], [/^cpp/, 'simulation'],
  [/^sys\.(sql|index)/, 'sql'],
];

const slugOf = p => (Array.isArray(p) ? p[1] : p?.id ?? (typeof p === 'string' ? p.replace(/^[a-z]+:/, '') : ''));
const srcOf = p => (Array.isArray(p) ? p[0] : p?.src ?? (typeof p === 'string' && p.includes(':') ? p.split(':')[0] : 'lc'));

/**
 * Pattern id for a problem. `problem` is a plan tuple [src, id, name, idea], a {src, id} object or a
 * "lc:slug" key; `lesson` is the plan day / lesson (anything with an `id`), optional.
 */
export function patternOf(problem, lesson) {
  const slug = String(slugOf(problem) || '').toLowerCase();
  const hit = SLUG_PATTERN.get(slug);
  if (hit) return hit;
  if (srcOf(problem) === 'cf') return 'simulation';
  for (const [re, pat] of SLUG_RULES) if (re.test(slug)) return pat;
  const lid = lesson?.id || lesson?.lesson?.id || '';
  for (const [re, pat] of LESSON_RULES) if (re.test(lid)) return pat;
  return 'other';
}

/** Every (problem, day) pair in a plan, deduplicated by key, with its pattern. */
export function planProblems(plan) {
  const seen = new Map();
  (plan?.days || []).forEach((day, order) => {
    for (const p of day.problems || []) {
      const key = p[0] === 'lc' ? `lc:${String(p[1]).toLowerCase()}` : `${p[0]}:${p[1]}`;
      if (seen.has(key)) continue;
      seen.set(key, { key, src: p[0], id: p[1], name: p[2], idea: p[3], dayId: day.id, day: day.day, order, stageId: day.stageId, pattern: patternOf(p, day) });
    }
  });
  return [...seen.values()];
}
