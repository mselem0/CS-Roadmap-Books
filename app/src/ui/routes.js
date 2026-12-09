// Pure routing helpers: the four tabs, hash <-> ui state, and migration of old `ui.screen` values.
export const TABS = [
  { id: 'today', label: 'اليوم', icon: 'today' },
  { id: 'plan', label: 'الخطة', icon: 'plan' },
  { id: 'practice', label: 'تمرّن', icon: 'practice' },
  { id: 'notes', label: 'نوتسي', icon: 'notes' },
];
export const TAB_IDS = TABS.map(t => t.id);
export const SCREEN_IDS = [...TAB_IDS, 'study'];

/** Old screen ids map forward: journey -> today, me -> today + the account sheet, anything unknown -> today. */
export function normalizeUiPatch(patch) {
  if (!patch || !('screen' in patch)) return patch;
  const out = { ...patch };
  // Choosing a stage without a session means the stage page itself: drop any stale session preview.
  if ('stage' in out && !('planDay' in out)) out.planDay = null;
  // A note editor belongs to the notes tab only; any other screen change closes it.
  if (!('noteDay' in out)) out.noteDay = null;
  if (out.screen === 'practice' && out.interview === false && !('lab' in out)) { out.lab = false; out.labCase = null; out.code = false; out.codeSlug = null; } // tapping the active practice tab pops to its root
  if (out.screen === 'me') { out.screen = 'today'; out.account = true; }
  else if (!SCREEN_IDS.includes(out.screen)) out.screen = 'today';
  return out;
}

const seg = s => { try { return decodeURIComponent(s); } catch { return s; } };
/** Push depth inside practice: 0 root, 1 FAANG readiness list, 2 a company page. */
export const interviewDepth = ui => (ui.interview ? (ui.company ? 2 : 1) : 0);
/** Push depth inside practice for the System Design lab: 0 root, 1 the lab, 2 a scale-ladder case. */
export const labDepth = ui => (ui.lab ? (ui.labCase ? 2 : 1) : 0);
/** Push depth inside practice for Code Studio: 0 root, 1 the studio, 2 a problem. */
export const codeDepth = ui => (ui.code ? (ui.codeSlug ? 2 : 1) : 0);
/** Push depth inside a tab: 0 root, 1 stage page, 2 session preview. */
export const planDepth = ui => (ui.stage ? (ui.planDay ? 2 : 1) : 0);

/** '#/plan/ds/ds-3' -> { screen: 'plan', stage: 'ds', planDay: 'ds-3', account: false }; null when the hash isn't ours. */
export function parseHash(hash = '') {
  const m = /^#?\/?([^/?#]*)(?:\/([^?#]*))?/.exec(hash);
  const name = m?.[1] ? seg(m[1]) : '', arg = m?.[2] || '';
  if (!name) return null;
  if (name === 'account') return { account: true };
  if (name === 'study') { const day = Number.parseInt(seg(arg), 10); return Number.isFinite(day) ? { screen: 'study', viewDay: day, account: false } : { screen: 'study', account: false }; }
  if (name === 'plan') {
    const [stage, day] = arg.split('/').map(x => seg(x));
    return { screen: 'plan', stage: stage || null, planDay: stage && day ? day : null, account: false };
  }
  if (name === 'notes') { const day = Number.parseInt(seg(arg), 10); return { screen: 'notes', noteDay: Number.isFinite(day) ? day : null, account: false }; }
  if (name === 'practice') {
    const [sub, company, extra] = arg.split('/').map(x => seg(x));
    const base = { screen: 'practice', interview: false, company: null, lab: false, labCase: null, code: false, codeSlug: null, account: false };
    if (sub === 'lab') return { ...base, lab: true, labCase: company === 'ladder' && extra ? extra : null };
    if (sub === 'code') return { ...base, code: true, codeSlug: company || null };
    return sub === 'interview' ? { ...base, interview: true, company: company || null } : base;
  }
  if (TAB_IDS.includes(name)) return { screen: name, account: false };
  return null;
}

/** Inverse of parseHash for the current ui state. */
export function formatHash(ui) {
  if (ui.account) return '#/account';
  switch (ui.screen) {
    case 'plan': return ui.stage ? '#/plan/' + encodeURIComponent(ui.stage) + (ui.planDay ? '/' + encodeURIComponent(ui.planDay) : '') : '#/plan';
    case 'practice': if (ui.code) return '#/practice/code' + (ui.codeSlug ? '/' + encodeURIComponent(ui.codeSlug) : ''); if (ui.lab) return '#/practice/lab' + (ui.labCase ? '/ladder/' + encodeURIComponent(ui.labCase) : ''); return ui.interview ? '#/practice/interview' + (ui.company ? '/' + encodeURIComponent(ui.company) : '') : '#/practice';
    case 'study': return ui.viewDay != null ? '#/study/' + ui.viewDay : '#/study';
    case 'notes': return ui.noteDay != null ? '#/notes/' + ui.noteDay : '#/notes';
    default: return '#/' + (TAB_IDS.includes(ui.screen) ? ui.screen : 'today');
  }
}
