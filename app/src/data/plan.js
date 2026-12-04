import { CURRICULUM } from './curriculum.js';

// The v1 PDF and its numeric day IDs are immutable: existing notes and ink keep their anchors.
// v2 lessons are projected onto the same study interface, never into the archived PDF.
export function buildPlan(archive, curriculum = CURRICULUM) {
  const days = [], optionalDays = [];
  const numberFor = id => 1000 + [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0);
  curriculum.stages.forEach((stage, index) => {
    if (index === 0) days.push(...archive.days.map(d => auditLegacy(d, stage.id)));
    stage.lessons.forEach(lesson => {
      const day = {
      day: numberFor(lesson.id), id: lesson.id, stageId: stage.id, sourceVersion: curriculum.version,
      title: lesson.title, kind: 'lesson', lesson, problems: lesson.problems || [],
      extra: lesson.apply, recall: [lesson.recall],
      };
      (lesson.optional ? optionalDays : days).push(day);
    });
  });
  // Front-load the modern tools needed by later C++ exercises without changing legacy IDs.
  const supplements = days.filter(d => d.kind === 'lesson' && d.stageId === curriculum.stages[0].id);
  const ordered = days.filter(d => !supplements.includes(d));
  const after = {
    'cpp.stl': 4, 'cpp.files': 10, 'cpp.ownership': 25, 'cpp.multifile': 40,
    'cpp.move': 44, 'cpp.lambdas': 44, 'cpp.smartptr': 45, 'cpp.algorithms': 45, 'cpp.cmake': 45, 'cpp.debug': 45,
  };
  for (const lesson of supplements) {
    const anchor = ordered.findIndex(d => d.sourceVersion === 1 && d.day >= (after[lesson.id] || 40));
    // Lessons sharing an anchor keep their file order: skip past supplements already placed there.
    let at = anchor < 0 ? archive.days.length : anchor + 1;
    while (supplements.includes(ordered[at])) at++;
    ordered.splice(at, 0, lesson);
  }
  ordered.forEach((d, i) => { d.sequence = i + 1; d.week = Math.floor(i / 5) + 1; });
  return { ...archive, version: curriculum.version, days: ordered, optionalDays, curriculum };
}

const CORE = {
  1: ['4A', '617A'], 2: ['subtract-the-product-and-sum-of-digits-of-an-integer'],
  3: ['fizz-buzz', 'number-of-steps-to-reduce-a-number-to-zero'], 4: ['282A', '231A'],
  5: ['richest-customer-wealth', 'average-salary-excluding-the-minimum-and-maximum-salary'],
  8: ['fibonacci-number', 'find-numbers-with-even-number-of-digits'], 9: ['reverse-string', 'power-of-two'],
  11: ['design-parking-system'], 12: ['design-an-ordered-stream', 'shuffle-the-array'],
  19: ['valid-palindrome'], 22: ['110A'], 26: ['linked-list-cycle', 'remove-linked-list-elements'],
  29: ['41A'], 30: [], 32: [], 34: ['valid-parentheses'], 41: ['two-sum', 'group-anagrams'], 31: ['palindrome-linked-list'], 33: ['remove-all-adjacent-duplicates-in-string'],
  39: ['sort-array-by-increasing-frequency', 'group-anagrams'], 45: ['design-underground-system'],
  47: ['reverse-linked-list', 'two-sum', 'valid-parentheses'],
};
// The archive was written with Arabic-Indic digits; the app shows Latin 0-9 everywhere.
const latinDigits = v => typeof v === 'string' ? v.replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x660))
  : Array.isArray(v) ? v.map(latinDigits)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, latinDigits(x)])) : v;
function auditLegacy(raw, stageId) {
  const d = latinDigits(raw);
  const original = d.problems || d.redo || [];
  const ids = CORE[d.day] || original.slice(0, 2).map(p => p[1]);
  const core = original.filter(p => ids.includes(p[1]));
  return { ...d, id: `cpp-v1-${d.day}`, stageId, sourceVersion: 1,
    problems: core, redo: undefined, optionalProblems: original.filter(p => !ids.includes(p[1])), videoOptional: true,
    extra: d.extra || (!core.length && d.kind !== 'project' ? 'اكتب مثالًا صغيرًا يطبق موضوع الدرس، اختبر الحالات الحدية واشرح اختياراتك بدون مساعد.' : undefined),
    ...(d.day === 47 ? { checklist: ['ابنِ مشروع المكتبة من ملفات مستقلة مع اختبارات وحدود ملكية واضحة.', 'اشرح التعقيد والـ stack والـ heap وRAII، وصحح خطأ ذاكرة بالـ sanitizer.'] } : {}),
  };
}

export const stageFor = (plan, day) => plan.curriculum.stages.find(s => s.id === day?.stageId);
export function stageProgress(plan, state, isDone) {
  return plan.curriculum.stages.map(s => {
    const days = plan.days.filter(d => d.stageId === s.id);
    const completed = days.filter(d => isDone(d, state.days?.[d.day], state.settings?.blocks)).length;
    const checks = state.assessments?.[s.id]?.checks || {};
    const passed = !!state.assessments?.[s.id]?.evidence?.trim() && s.gate.every((_, i) => checks[i]);
    return { ...s, days, completed, passed, percent: Math.round(completed / days.length * 100) };
  });
}
