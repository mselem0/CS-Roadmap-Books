// Progress store: one state object, synced to tracker/server.py (/api/state, rev + 409 merge),
// cached in localStorage when the server is unreachable. Preact components subscribe via useStore().
import { useEffect, useState } from 'preact/hooks';
import { DEFAULT_BLOCKS } from '../game/plan.js';
import { today } from '../game/dates.js';
import { blankPractice } from '../game/practice.js';
import { migrateLegacyStories } from '../game/stories.js';
import { cardFromLegacy } from '../game/fsrs-core.js';
import { normalizeUiPatch } from '../ui/routes.js';

const LOCAL_KEY = 'rehlti-v6-local';
const OLD_LOCAL = ['study-tracker-v5-local'];
const OLD_V4 = 'study-tracker-v4';

export const blank = () => ({
  version: 6,
  settings: { start: null, blocks: { ...DEFAULT_BLOCKS }, theme: 'system', themeReset: 1, sound: 'soft', muted: true, early: null, pdfMode: 'single', pdfZoom: 1, pdfFilter: 'none', u: 0 },
  curriculumVersion: 2, assessments: {}, mistakes: {}, cards: {}, lab: { designs: {} }, code: { files: {}, solutions: {} }, timer: null, days: {}, retry: {}, activity: {}, rewards: {}, annotations: {}, practice: blankPractice(), seen: { badges: {}, level: 1, u: 0 },
});

let state = blank(), rev = 0, online = false, dirty = false, saving = false, saveTimer = null;
let storageError = false, syncError = false;
const subs = new Set();
const emit = () => subs.forEach(f => f());

export const getState = () => state;
export const isOnline = () => online;
export const syncStatus = () => storageError ? 'تعذّر الحفظ على الجهاز — صدّر نسخة' : !online ? 'محفوظ على الجهاز · أوفلاين' : syncError ? 'تعذّرت المزامنة · هنعيد المحاولة' : saving || dirty ? 'جاري المزامنة…' : 'محفوظ ومتزامن';

/** Pre-FSRS review entries get a derived card (pure, so every device migrates identically; `u` is left alone). */
const withCard = e => (e && !e.card && e.due && !e.cleared && !e.deleted ? { ...e, card: cardFromLegacy(e) } : e);

/** Union of two mistake entry lists by id; a tombstone (`deleted`) or the later `u` wins. */
function mergeMistakes(a, b) {
  const byId = new Map();
  for (const m of [...(a?.entries || []), ...(b?.entries || [])]) {
    const old = byId.get(m.id);
    if (!old || (m.u || 0) > (old.u || 0) || (m.u === old.u && m.deleted)) byId.set(m.id, m);
  }
  return { entries: [...byId.values()].sort((x, y) => (x.u || 0) - (y.u || 0) || x.id.localeCompare(y.id)), u: Math.max(a?.u || 0, b?.u || 0) };
}

/** Upgrade any older shape (v5 from tracker/app.js) to v6. */
export function upgrade(x) {
  if (!x || typeof x !== 'object') return blank();
  const b = blank();
  const out = { ...b, ...x, version: 6 };
  out.settings = { ...b.settings, ...(x.settings || {}) };
  if (x.settings && 'dark' in x.settings && !x.settings.theme) out.settings.theme = x.settings.dark ? 'dark' : 'light';
  // Themes: system (default) | light | dark. Old night/ink become dark; paper/sepia/unknown become light.
  // `themeReset` marks the one-time legacy "he chose light" reset as done, so it never overrides a later choice.
  if (!x.settings?.themeReset && x.settings?.theme && x.settings.theme !== 'system') out.settings.theme = 'light';
  out.settings.themeReset = 1;
  const t = out.settings.theme;
  out.settings.theme = ['night', 'ink', 'dark'].includes(t) ? 'dark' : ['paper', 'sepia', 'light'].includes(t) ? 'light' : 'system';
  out.seen = { ...b.seen, ...(x.seen || {}) };
  out.annotations = { ...(x.annotations || {}) };
  out.assessments = { ...(x.assessments || {}) };
  out.curriculumVersion = 2;
  out.practice = { ...blankPractice(), ...(x.practice || {}) };
  for (const k of Object.keys(blankPractice())) out.practice[k] = { ...(out.practice[k] || {}) };
  out.retry = { ...(out.retry || {}) };
  for (const [k, r] of Object.entries(out.retry)) out.retry[k] = withCard({ ...r, attempts: r.attempts || [] });
  for (const [k, e] of Object.entries(out.practice.log)) out.practice.log[k] = withCard(e);
  migrateLegacyStories(out.practice);
  out.mistakes = { ...(x.mistakes || {}) };
  out.cards = { ...(x.cards || {}) };
  out.lab = { ...(x.lab || {}), designs: { ...(x.lab?.designs || {}) } };
  out.code = { ...(x.code || {}), files: { ...(x.code?.files || {}) }, solutions: { ...(x.code?.solutions || {}) } };
  return out;
}

const pick = (a, b) => ((b?.u || 0) > (a?.u || 0) ? b : a);
export function merge(remote, local) {
  if (!remote) return local;
  // A full reset starts a new progress generation. Stale devices must not resurrect
  // deleted entries or activity (whose normal merge deliberately keeps the maximum).
  if ((remote.progressReset || 0) !== (local.progressReset || 0)) {
    const winner = upgrade(structuredClone((local.progressReset || 0) > (remote.progressReset || 0) ? local : remote));
    // Ink is independent of study progress, including edits made by a stale device.
    for (const k of new Set([...Object.keys(remote.annotations || {}), ...Object.keys(local.annotations || {})])) winner.annotations[k] = pick(remote.annotations?.[k], local.annotations?.[k]);
    return winner;
  }
  const out = upgrade(structuredClone(remote));
  out.settings = pick(out.settings, local.settings);
  out.timer = pick(out.timer, local.timer);
  out.seen = pick(out.seen, local.seen);
  for (const bag of ['days', 'retry', 'rewards', 'annotations', 'assessments', 'cards']) {
    out[bag] ||= {};
    for (const k of new Set([...Object.keys(out[bag]), ...Object.keys(local[bag] || {})])) out[bag][k] = pick(out[bag][k], local[bag]?.[k]);
  }
  out.lab = { designs: { ...(out.lab?.designs || {}) } }; // saved sim designs: later `u` wins, a tombstone (`deleted`) wins ties
  for (const k of new Set([...Object.keys(out.lab.designs), ...Object.keys(local.lab?.designs || {})])) {
    const a = out.lab.designs[k], b = local.lab?.designs?.[k];
    out.lab.designs[k] = !a ? b : !b ? a : (b.u || 0) > (a.u || 0) || ((b.u || 0) === (a.u || 0) && b.deleted) ? b : a;
  }
  // Code Studio: files[id] and solutions[slug] merge exactly like lab.designs
  out.code = { files: { ...(out.code?.files || {}) }, solutions: { ...(out.code?.solutions || {}) } };
  for (const bag of ['files', 'solutions']) {
    for (const k of new Set([...Object.keys(out.code[bag]), ...Object.keys(local.code?.[bag] || {})])) {
      const a = out.code[bag][k], b = local.code?.[bag]?.[k];
      out.code[bag][k] = !a ? b : !b ? a : (b.u || 0) > (a.u || 0) || ((b.u || 0) === (a.u || 0) && b.deleted) ? b : a;
    }
  }
  out.mistakes ||= {};
  for (const k of new Set([...Object.keys(out.mistakes), ...Object.keys(local.mistakes || {})])) out.mistakes[k] = mergeMistakes(out.mistakes[k], local.mistakes?.[k]);
  out.practice ||= blankPractice();
  for (const bag of Object.keys(blankPractice())) {
    out.practice[bag] ||= {};
    for (const k of new Set([...Object.keys(out.practice[bag]), ...Object.keys(local.practice?.[bag] || {})])) out.practice[bag][k] = pick(out.practice[bag][k], local.practice?.[bag]?.[k]);
  }
  for (const k of new Set([...Object.keys(out.activity || {}), ...Object.keys(local.activity || {})])) out.activity[k] = Math.max(out.activity?.[k] || 0, local.activity?.[k] || 0);
  return out;
}

/** Clear completion evidence, retaining the day's actual study time and saved notes. */
export function clearDayProgress(st, n, now = Date.now()) {
  const old = st.days[n] || {};
  const stamp = Math.max(now, (old.u || 0) + 1);
  st.days[n] = { items: {}, read: {}, problems: {}, recall: {}, minutes: old.minutes || 0, notesWords: old.notesWords || 0, u: stamp };
  for (const k of Object.keys(old.problems || {})) {
    if (st.retry[k] && !Object.values(st.days).some(d => d.problems?.[k]?.level)) {
      st.retry[k] = { cleared: true, attempts: [], u: Math.max(stamp, (st.retry[k].u || 0) + 1) };
    }
  }
  if (st.timer?.day === +n) st.timer = { stopped: true, u: Math.max(stamp, (st.timer.u || 0) + 1) };
  if (st.settings.early === +n) { st.settings.early = null; st.settings.u = Math.max(stamp, (st.settings.u || 0) + 1); }
}

/** Reset tracking only; settings, external note files, annotations and reward definitions stay. */
export function clearProgress(st, now = Date.now()) {
  const stamp = Math.max(now, (st.progressReset || 0) + 1);
  st.progressReset = stamp;
  st.days = {}; st.retry = {}; st.activity = {}; st.mistakes = {}; st.cards = {}; st.practice = blankPractice();
  st.assessments = {};
  st.timer = { stopped: true, u: stamp };
  st.seen = { init: true, badges: {}, rewards: {}, level: 1, u: stamp };
  st.settings.early = null; st.settings.u = Math.max(stamp, (st.settings.u || 0) + 1);
}

/** A restore is a new generation too, so stale clients cannot overwrite restored evidence. */
export function restoreProgress(st, backup, now = Date.now()) {
  const restored = upgrade(structuredClone(backup));
  restored.progressReset = Math.max(now, (st.progressReset || 0) + 1, (backup.progressReset || 0) + 1);
  restored.annotations = { ...restored.annotations, ...st.annotations };
  restored.settings = { ...st.settings, start: restored.settings.start || st.settings.start, weekdays: restored.settings.weekdays || st.settings.weekdays, u: restored.progressReset };
  restored.timer = { stopped: true, u: restored.progressReset };
  Object.assign(st, restored);
}

/** Mutate state inside `fn`, stamp what changed, persist and notify. */
export function update(fn) {
  fn(state);
  persist();
  emit();
}
// Code Studio write helpers: text is capped at 50 KB per field so a paste can't bloat the synced state.
export const MAX_CODE_TEXT = 50 * 1024;
const capText = t => (typeof t === 'string' && t.length > MAX_CODE_TEXT ? t.slice(0, MAX_CODE_TEXT) : t);
export function capCodeFile(f) { return { ...f, text: capText(f.text ?? ''), ...(f.stdin != null ? { stdin: capText(f.stdin) } : {}) }; }
export function capSolution(sol) {
  const text = {}; for (const [k, v] of Object.entries(sol.text || {})) text[k] = capText(v);
  return { ...sol, text };
}
export const saveCodeFile = (f, now = Date.now()) => update(st => { st.code.files[f.id] = { ...capCodeFile(f), u: now }; });
export const deleteCodeFile = (id, now = Date.now()) => update(st => { const f = st.code.files[id]; st.code.files[id] = { ...(f || { id }), id, text: '', u: now, deleted: true }; });
export const saveSolution = (slug, sol, now = Date.now()) => update(st => { st.code.solutions[slug] = { ...capSolution(sol), u: now }; });
export const touch = o => { if (o) o.u = Date.now(); return o; };
export const dayState = n => (state.days[n] ||= { items: {}, read: {}, problems: {}, recall: {}, u: 0 });
export const markActive = () => { state.activity[today()] ??= 0; };

function persist() {
  dirty = true;
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); storageError = false; } catch { storageError = true; }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(push, 450);
}

async function push() {
  if (!online || saving || !dirty) return;
  saving = true; dirty = false;
  emit();
  try {
    const r = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rev, state }) });
    if (r.status === 409) { const cur = await r.json(); state = merge(cur.state, state); rev = cur.rev; dirty = true; emit(); }
    else if (r.ok) { rev = (await r.json()).rev; syncError = false; }
    else { dirty = true; syncError = true; }
  } catch { dirty = true; syncError = true; setOnline(false); }
  saving = false;
  emit();
  if (dirty) saveTimer = setTimeout(push, 900);
}

export async function pull() {
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) throw Error();
    const doc = await r.json();
    setOnline(true);
    if (doc.rev !== rev) { state = merge(doc.state, state); rev = doc.rev; emit(); }
    if (dirty) push();
  } catch { setOnline(false); }
}
function setOnline(v) { if (online !== v) { online = v; emit(); } }

function migrateV4(plan) {
  try {
    const old = JSON.parse(localStorage.getItem(OLD_V4) || 'null');
    if (!old?.daily?.start) return;
    state.settings.start = old.daily.start; touch(state.settings);
    for (const [k, when] of Object.entries(old.daily.done || {})) {
      const [n, id] = k.split('|'), d = dayState(n);
      if (id.startsWith('p:')) { const [, src, pid] = id.split(':'); d.problems[`${src}:${pid}`] = { level: 'solo', minutes: null, at: when }; }
      else if (id.startsWith('r')) d.read.done = true;
      else if (id === 'recall') (plan.days.find(x => x.day === +n)?.recall || []).forEach((_, i) => { d.recall[i] = { text: '', grade: 'yes' }; });
      else d.items[id] = when;
      state.activity[when] ??= 0; touch(d);
    }
  } catch { /* nothing to migrate */ }
}

export async function boot(plan) {
  try {
    const cached = JSON.parse(localStorage.getItem(LOCAL_KEY) || OLD_LOCAL.map(k => localStorage.getItem(k)).find(Boolean) || 'null');
    if (cached) state = upgrade(cached);
  } catch { /* ignore */ }
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) throw Error();
    const doc = await r.json(); online = true; rev = doc.rev;
    if (doc.state) state = merge(upgrade(doc.state), state);
    else if (!state.settings.start) migrateV4(plan);
    if (state.settings.start && JSON.stringify(doc.state) !== JSON.stringify(state)) { dirty = true; push(); }
  } catch { online = false; if (!state.settings.start) migrateV4(plan); }
  emit();
  setInterval(pull, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  window.addEventListener('focus', pull);
}

export function useStore() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(x => x + 1); subs.add(f); return () => subs.delete(f); }, []);
  return state;
}

// Device-local UI prefs (not synced): current screen, panel width, etc.
const UI_KEY = 'rehlti-ui';
const UI_DEFAULTS = {
  screen: 'today', account: false, panel: 'notes', panelOpen: true, panelW: 420,
  pdfMode: 'single', pdfZoom: 1, pdfFilter: 'none', pdfTool: 'pan', pdfColor: 'gold', pdfSize: 'md', pdfStraight: false,
  pdfPencilOnly: false, pdfGuide: false, pdfStamp: 'important', pdfLastInk: 'highlight', pdfQuickTranslate: true,
};
export const ui = (() => { let u; try { u = { ...UI_DEFAULTS, ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch { u = { ...UI_DEFAULTS }; } return { ...u, ...normalizeUiPatch({ screen: u.screen }), account: false, noteDay: null }; })();
const uiListeners = new Set();
/** Subscribe to ui changes (used by the hash router). */
export const onUi = fn => { uiListeners.add(fn); return () => uiListeners.delete(fn); };
export function setUi(patch) {
  Object.assign(ui, normalizeUiPatch(patch));
  try { localStorage.setItem(UI_KEY, JSON.stringify({ ...ui, account: false })); } catch { /* ignore */ }
  uiListeners.forEach(f => f());
  emit();
}
