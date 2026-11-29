// Progress store: one state object, synced to tracker/server.py (/api/state, rev + 409 merge),
// cached in localStorage when the server is unreachable. Preact components subscribe via useStore().
import { useEffect, useState } from 'preact/hooks';
import { DEFAULT_BLOCKS } from '../game/plan.js';
import { today } from '../game/dates.js';
import { blankPractice } from '../game/practice.js';

const LOCAL_KEY = 'rehlti-v6-local';
const OLD_LOCAL = ['study-tracker-v5-local'];
const OLD_V4 = 'study-tracker-v4';

export const blank = () => ({
  version: 6,
  settings: { start: null, blocks: { ...DEFAULT_BLOCKS }, theme: 'light', sound: 'soft', muted: true, early: null, pdfMode: 'single', pdfZoom: 1, pdfFilter: 'none', u: 0 },
  timer: null, days: {}, retry: {}, activity: {}, rewards: {}, annotations: {}, practice: blankPractice(), seen: { badges: {}, level: 1, u: 0 },
});

let state = blank(), rev = 0, online = false, dirty = false, saving = false, saveTimer = null;
const subs = new Set();
const emit = () => subs.forEach(f => f());

export const getState = () => state;
export const isOnline = () => online;

/** Upgrade any older shape (v5 from tracker/app.js) to v6. */
export function upgrade(x) {
  if (!x || typeof x !== 'object') return blank();
  const b = blank();
  const out = { ...b, ...x, version: 6 };
  out.settings = { ...b.settings, ...(x.settings || {}) };
  if (x.settings && 'dark' in x.settings && !x.settings.theme) out.settings.theme = x.settings.dark ? 'dark' : 'light';
  // Themes are now just light/dark: the old night/ink become dark, everything else (paper, sepia, unknown) becomes light.
  out.settings.theme = ['night', 'ink', 'dark'].includes(out.settings.theme) ? 'dark' : 'light';
  // He chose light: once, force it (themeReset marks it done) so a later explicit dark choice sticks.
  if (!out.settings.themeReset) { out.settings.theme = 'light'; out.settings.themeReset = 1; }
  out.seen = { ...b.seen, ...(x.seen || {}) };
  out.annotations = { ...(x.annotations || {}) };
  out.practice = { ...blankPractice(), ...(x.practice || {}) };
  for (const k of Object.keys(blankPractice())) out.practice[k] = { ...(out.practice[k] || {}) };
  for (const r of Object.values(out.retry || {})) r.attempts ||= [];
  return out;
}

const pick = (a, b) => ((b?.u || 0) > (a?.u || 0) ? b : a);
export function merge(remote, local) {
  if (!remote) return local;
  const out = upgrade(structuredClone(remote));
  out.settings = pick(out.settings, local.settings);
  out.timer = pick(out.timer, local.timer);
  out.seen = pick(out.seen, local.seen);
  for (const bag of ['days', 'retry', 'rewards', 'annotations']) {
    out[bag] ||= {};
    for (const k of new Set([...Object.keys(out[bag]), ...Object.keys(local[bag] || {})])) out[bag][k] = pick(out[bag][k], local[bag]?.[k]);
  }
  out.practice ||= blankPractice();
  for (const bag of Object.keys(blankPractice())) {
    out.practice[bag] ||= {};
    for (const k of new Set([...Object.keys(out.practice[bag]), ...Object.keys(local.practice?.[bag] || {})])) out.practice[bag][k] = pick(out.practice[bag][k], local.practice?.[bag]?.[k]);
  }
  for (const k of new Set([...Object.keys(out.activity || {}), ...Object.keys(local.activity || {})])) out.activity[k] = Math.max(out.activity?.[k] || 0, local.activity?.[k] || 0);
  return out;
}

/** Mutate state inside `fn`, stamp what changed, persist and notify. */
export function update(fn) {
  fn(state);
  persist();
  emit();
}
export const touch = o => { if (o) o.u = Date.now(); return o; };
export const dayState = n => (state.days[n] ||= { items: {}, read: {}, problems: {}, recall: {}, u: 0 });
export const markActive = () => { state.activity[today()] ??= 0; };

function persist() {
  dirty = true;
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); } catch { /* private mode */ }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(push, 450);
}

async function push() {
  if (!online || saving || !dirty) return;
  saving = true; dirty = false;
  try {
    const r = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rev, state }) });
    if (r.status === 409) { const cur = await r.json(); state = merge(cur.state, state); rev = cur.rev; dirty = true; emit(); }
    else if (r.ok) rev = (await r.json()).rev;
    else dirty = true;
  } catch { dirty = true; setOnline(false); }
  saving = false;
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
    if (doc.state?.version !== 6 && state.settings.start) { dirty = true; push(); }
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
  screen: 'journey', panel: 'notes', panelOpen: true, panelW: 420,
  pdfMode: 'single', pdfZoom: 1, pdfFilter: 'none', pdfTool: 'pan', pdfColor: 'gold', pdfSize: 'md', pdfStraight: false,
  pdfPencilOnly: false, pdfGuide: false, pdfStamp: 'important', pdfLastInk: 'highlight', pdfQuickTranslate: true,
};
export const ui = (() => { try { return { ...UI_DEFAULTS, ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch { return { ...UI_DEFAULTS }; } })();
export function setUi(patch) { Object.assign(ui, patch); try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* ignore */ } emit(); }
