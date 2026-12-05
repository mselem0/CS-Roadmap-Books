// Merge a backup file from another device into the current progress (no server needed: sync through files).
// Pure: returns the merged state and a summary of what changed; the caller persists it.
import { merge, upgrade } from '../sync/store.js';
import { validateBackup } from './views.js';

const json = x => JSON.stringify(x ?? null);
const changed = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter(k => json(a?.[k]) !== json(b?.[k]));

/** Count what differs between two states: days, problems (plan attempts, retries, practice log), stories. */
export function summarizeMerge(before, after) {
  const days = changed(before.days, after.days);
  const problems = new Set();
  for (const n of days) for (const k of changed(before.days?.[n]?.problems, after.days?.[n]?.problems)) problems.add(`${n}|${k}`);
  for (const k of changed(before.retry, after.retry)) problems.add(`retry|${k}`);
  for (const k of changed(before.practice?.log, after.practice?.log)) problems.add(`log|${k}`);
  const stories = changed(before.practice?.stories, after.practice?.stories);
  const minutes = Object.keys(after.activity || {}).reduce((n, d) => n + Math.max(0, (after.activity[d] || 0) - (before.activity?.[d] || 0)), 0);
  return { days: days.length, problems: problems.size, stories: stories.length, minutes, total: days.length + problems.size + stories.length };
}

/**
 * `file` is raw parsed JSON from another device. Validates it, upgrades it, and merges it into `current`
 * with the store's own `merge` (newer `u` wins per entry). Settings and the running timer of this device
 * are kept: a backup never changes how this device is configured.
 */
export function mergeBackup(current, file, size = 0) {
  validateBackup(file, size);
  const merged = merge(upgrade(structuredClone(current)), upgrade(structuredClone(file)));
  merged.settings = current.settings;
  merged.timer = current.timer;
  return { merged, summary: summarizeMerge(current, merged) };
}

export const summaryText = s => (s.total || s.minutes
  ? `${s.days} يوم · ${s.problems} مسألة · ${s.stories} قصة${s.minutes ? ` · ${s.minutes} دقيقة إضافية` : ''}`
  : 'مفيش جديد — نسختك الحالية فيها كل اللي في الملف.');
