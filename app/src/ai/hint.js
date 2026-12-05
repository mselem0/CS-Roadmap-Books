// Pure hint-ladder helpers (no store/DOM imports so they stay unit-testable).
/** Socratic hint ladder. Level 5 is the full solution (needs an explicit confirm, counts as "شوفت الحل"). */
export const HINT_LEVELS = [
  { level: 1, name: 'اتجاه', desc: 'سؤال يوجّه تفكيرك' },
  { level: 2, name: 'الفكرة', desc: 'الـ pattern من غير كود' },
  { level: 3, name: 'خطوات', desc: 'خطوات بالكلام من غير كود' },
  { level: 4, name: 'مراجعة كودك', desc: 'مكان الغلطة وسببها', needsCode: true },
  { level: 5, name: 'الحل', desc: 'الحل الكامل', needsConfirm: true },
];
export const hintLevel = n => HINT_LEVELS[n - 1];
/** Next ladder level given the highest level already used (0 = none); null when the ladder is exhausted. */
export const nextHintLevel = used => (used >= HINT_LEVELS.length ? null : Math.max(0, used | 0) + 1);

/** Context for a mode:'hint' request. `level`/`hintLevel` select the prompt; level 5 is refused server-side without confirmSolution. */
export function hintContext(base, { problem, level, code = '', previousHints = [], confirm = false }) {
  const { src, id, name, idea, url } = problem || {};
  return {
    ...base, problem: { src, id, name, idea, url }, level, hintLevel: level, previousHints: previousHints.slice(-4),
    ...(level === 4 ? { code: code.slice(0, 6000) } : {}),
    ...(level === 5 ? { confirmSolution: confirm === true } : {}),
  };
}

export function hintRequestText(level, name) {
  const l = hintLevel(level);
  return level === 4 ? `راجع كودي للمسألة ${name} وقولي الغلطة فين.` : level === 5 ? `أنا متأكد، عايز الحل الكامل للمسألة ${name}.` : `محتاج تلميح (${l.name}) للمسألة ${name}.`;
}
