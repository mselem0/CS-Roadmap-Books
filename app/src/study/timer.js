// Block timer (Read 90 / Solve 60 / Recall 30 by default). Lives in synced state so it follows
// you between devices; minutes are committed to state.activity[date] and the day's total.
import { getState, update, touch, dayState } from '../sync/store.js';
import { today } from '../game/dates.js';
import { steps } from '../game/plan.js';
import { BY_NUM } from '../lib/game.js';
import { play } from '../lib/ui.jsx';
import { showBlockEnd } from './notify.js';

export const timerActive = t => Boolean(t && !t.stopped && t.day);
export const timerElapsed = t => (t ? t.acc + (t.running ? Date.now() - t.startedAt : 0) : 0);
export const timerLeft = t => t.blockMs - timerElapsed(t);

function commit(st) {
  const t = st.timer; if (!t) return 0;
  const ms = timerElapsed(t), m = Math.floor(ms / 60000);
  if (m > 0) {
    st.activity[today()] = (st.activity[today()] || 0) + m;
    const d = (st.days[t.day] ||= { items: {}, read: {}, problems: {}, recall: {} }); d.minutes = (d.minutes || 0) + m; touch(d);
  }
  return m;
}

export function startTimer(day, stepId) {
  const d = BY_NUM.get(day), st = steps(d, getState().settings.blocks).find(s => s.id === stepId);
  update(s => {
    if (timerActive(s.timer) && s.timer.running) commit(s);
    s.timer = { day, step: stepId, blockMs: st.min * 60000, acc: 0, startedAt: Date.now(), running: true, alerted: false, u: Date.now() };
    s.activity[today()] ??= 0;
  });
}
export function toggleTimer() {
  update(s => {
    const t = s.timer; if (!timerActive(t)) return;
    if (t.running) { const m = commit(s); t.acc = timerElapsed(t) - m * 60000; t.blockMs -= m * 60000; t.running = false; }
    else { t.startedAt = Date.now(); t.running = true; }
    touch(t);
  });
}
export function stopTimer() {
  update(s => { if (timerActive(s.timer) && s.timer.running) commit(s); s.timer = { stopped: true, u: Date.now() }; });
}
export function extendTimer(min = 10) {
  update(s => { if (!timerActive(s.timer)) return; s.timer.blockMs += min * 60000; s.timer.alerted = false; touch(s.timer); });
}

let onBlockEnd = null;
export const setBlockEndHandler = fn => { onBlockEnd = fn; };
/** Called every second by the top bar: fires the block-end chime + prompt once. */
export function tickTimer() {
  const s = getState(), t = s.timer;
  if (!timerActive(t) || !t.running || t.alerted || timerLeft(t) > 0) return;
  update(st => { st.timer.alerted = true; touch(st.timer); });
  play(s.settings.sound, 'up', s.settings.muted);
  const d = BY_NUM.get(t.day), list = steps(d, s.settings.blocks), i = list.findIndex(x => x.id === t.step);
  const info = { day: t.day, step: list[i], next: list[i + 1] || null };
  onBlockEnd?.(info);
  if (info.step) showBlockEnd(info, s.settings, import.meta.env?.BASE_URL || '/');
}

export { dayState };
