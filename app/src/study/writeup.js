// "اكتب الحل": append a solution write-up template to the day's note (same storage Notes uses:
// GET/PUT /api/notes/<vol>/<day> with a localStorage fallback that the editor picks up on open).
import { dayTemplate } from '../editor/template.js';

export const noteKey = (vol, day) => `rehlti-note-${vol}-${day}`;
export const noteUrl = (vol, day) => `/api/notes/${vol}/${day}`;

/** Markdown block. `p` = {title, url, pattern}; every section is left for the user to fill in. */
export function writeupBlock({ title, url, pattern }) {
  return [
    `## حل: ${title}`, '',
    url ? `- المسألة: [${title}](${url})` : `- المسألة: ${title}`,
    `- النمط: ${pattern || '—'}`, '',
    '### الفكرة', '', '', '### التعقيد', '', '- Time: ', '- Space: ', '', '### حالات حدّية', '', '- ', '',
    '### كنت هعمل إيه مختلف', '', '- ', '',
  ].join('\n');
}

/** Append `block` to the note text (or to a fresh day template). Appending the same problem twice is skipped. */
export function appendWriteup(existing, block, day) {
  const base = existing && existing.trim() ? existing : dayTemplate(day);
  const head = block.split('\n')[0];
  if (base.includes(head)) return { text: base, added: false };
  return { text: base.replace(/\s*$/, '\n\n') + block, added: true };
}

/** Load the day's note, append, save. Falls back to the local pending copy when the server is unreachable. */
export async function saveWriteup(vol, day, p, fetchFn = fetch, store = globalThis.localStorage) {
  let existing = null;
  try { existing = store?.getItem(noteKey(vol, day.day)) ?? null; } catch { /* ignore */ }
  if (existing == null) {
    try { const r = await fetchFn(noteUrl(vol, day.day)); if (r.ok) { const j = await r.json(); if (j.exists) existing = j.text; } } catch { /* offline */ }
  }
  const { text, added } = appendWriteup(existing, writeupBlock(p), day);
  if (!added) return { saved: 'exists' };
  try {
    const r = await fetchFn(noteUrl(vol, day.day), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!r.ok) throw Error();
    try { store?.removeItem(noteKey(vol, day.day)); } catch { /* ignore */ }
    return { saved: 'server' };
  } catch {
    try { store?.setItem(noteKey(vol, day.day), text); } catch { /* ignore */ }
    return { saved: 'local' };
  }
}
