import { describe, it, expect } from 'vitest';
import { writeupBlock, appendWriteup, saveWriteup } from './writeup.js';

const day = { day: 3, title: 'Arrays' };
const p = { title: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/', pattern: 'Hash Map' };
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };

describe('writeup', () => {
  it('builds the template with title, link, pattern and the four sections', () => {
    const b = writeupBlock(p);
    expect(b).toContain('## حل: Two Sum');
    expect(b).toContain('[Two Sum](https://leetcode.com/problems/two-sum/)');
    expect(b).toContain('- النمط: Hash Map');
    for (const h of ['### الفكرة', '### التعقيد', '### حالات حدّية', '### كنت هعمل إيه مختلف']) expect(b).toContain(h);
  });
  it('appends to an existing note, starts from the day template when empty, and skips duplicates', () => {
    const b = writeupBlock(p);
    expect(appendWriteup('# note\n\ntext', b, day).text).toBe('# note\n\ntext\n\n' + b);
    expect(appendWriteup('', b, day).text.startsWith('# يوم 3 — Arrays')).toBe(true);
    expect(appendWriteup('x\n' + b, b, day).added).toBe(false);
  });
  it('saves to the server note path, and keeps a local pending copy when offline', async () => {
    const puts = [];
    const ok = async (u, o) => (o ? (puts.push([u, JSON.parse(o.body).text]), { ok: true }) : { ok: true, json: async () => ({ exists: true, text: 'old' }) });
    const store = mem();
    expect(await saveWriteup('v1', day, p, ok, store)).toEqual({ saved: 'server' });
    expect(puts[0][0]).toBe('/api/notes/v1/3');
    expect(puts[0][1].startsWith('old\n\n## حل: Two Sum')).toBe(true);
    const down = async () => { throw Error('net'); };
    expect(await saveWriteup('v1', day, p, down, store)).toEqual({ saved: 'local' });
    expect(store.m.get('rehlti-note-v1-3')).toContain('## حل: Two Sum');
  });
});
