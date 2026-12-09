// The day's .md note: VS Code-style CodeMirror 6 Markdown + C++ editor with line numbers,
// fold gutter, raw syntax highlighting, drag-and-drop screenshots at cursor position, paste/file upload,
// Markdown preview mode, and autosave to My-Study-Notes/<Vol>/day-NN.md through the server.
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  EditorView, keymap, placeholder, drawSelection, highlightActiveLine,
  lineNumbers, highlightActiveLineGutter, dropCursor, ViewPlugin, Decoration, WidgetType,
} from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import {
  syntaxHighlighting, indentUnit,
  bracketMatching, foldGutter, indentOnInput, syntaxTree,
} from '@codemirror/language';
import { LANGS, highlight } from './cmShared.js';
import { AR } from '../lib/ui.jsx';
import { SegmentedControl, Button, EmptyState, Sheet } from '../ui/components.jsx';
import { lazyView } from '../ui/lazy.jsx';
import { normLang } from '../code/examples.js';
import { formatCodeBlock } from './formatCode.js';

const RunSheet = lazyView(() => import('../code/RunSheet.jsx').then(m => m.RunSheet), 'panel');

/** Fenced code blocks of the doc: [{from,to,lang}] where from..to is the code text between the fences. */
function codeBlocks(state) {
  const out = [];
  syntaxTree(state).iterate({ enter(node) {
    if (node.name !== 'FencedCode') return;
    const t = node.node.getChild('CodeText'), info = node.node.getChild('CodeInfo');
    out.push({ from: t ? t.from : node.to, to: t ? t.to : node.to, lang: info ? state.sliceDoc(info.from, info.to).trim() : '' });
    return false;
  } });
  return out;
}
const requestRun = (idx, mode) => window.dispatchEvent(new CustomEvent('note:run', { detail: { idx, mode } }));
class RunWidget extends WidgetType {
  constructor(idx) { super(); this.idx = idx; }
  eq(o) { return o.idx === this.idx; }
  toDOM() {
    const w = document.createElement('span'); w.className = 'cm-run-widget'; w.contentEditable = 'false';
    for (const [mode, label] of [['run', '▶ شغّل'], ['viz', '👁 تخيّل']]) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.mode = mode;
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', e => { e.preventDefault(); requestRun(this.idx, mode); });
      w.appendChild(b);
    }
    return w;
  }
  ignoreEvent() { return false; }
}
const runWidgets = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = this.build(v); }
  update(u) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(v) {
    const ranges = [];
    codeBlocks(v.state).forEach((b, idx) => {
      if (!normLang(b.lang)) return;
      if (b.from < 1) return;
      const fence = v.state.doc.lineAt(b.from - 1);
      ranges.push(Decoration.widget({ widget: new RunWidget(idx), side: 1 }).range(fence.to));
    });
    return Decoration.set(ranges, true);
  }
}, { decorations: v => v.decorations });

export const notesUrl = (vol, day) => `/api/notes/${vol}/${day}`;
const localKey = (vol, day) => `rehlti-note-${vol}-${day}`;
export const wordCount = s => (s.replace(/```[\s\S]*?```/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length;

const codeLineDeco = Decoration.line({ attributes: { dir: 'ltr', class: 'cm-codeblock-line' } });
const rtlLineDeco = Decoration.line({ attributes: { dir: 'rtl' } });
const ltrLineDeco = Decoration.line({ attributes: { dir: 'ltr' } });
const fencedCodeLtr = ViewPlugin.fromClass(class {
  constructor(v) { this.decorations = this.build(v); }
  update(u) { if (u.docChanged || u.viewportChanged) this.decorations = this.build(u.view); }
  build(v) {
    const out = [], seen = new Set();
    for (const { from, to } of v.visibleRanges) {
      syntaxTree(v.state).iterate({
        from, to,
        enter: node => {
          if (node.name !== 'FencedCode') return;
          const start = v.state.doc.lineAt(node.from).number;
          const end = v.state.doc.lineAt(node.to).number;
          for (let l = start; l <= end; l++) {
            const pos = v.state.doc.line(l).from;
            if (!seen.has(pos)) { seen.add(pos); out.push(codeLineDeco.range(pos)); }
          }
          return false;
        },
      });
    }
    // Every other line follows its first strong character, so "# عنوان" is RTL
    // (with the # on the right) while English/code prose stays LTR.
    const dirs = [];
    for (const { from, to } of v.visibleRanges) {
      for (let pos = from; pos <= to;) {
        const line = v.state.doc.lineAt(pos);
        if (!seen.has(line.from)) {
          const strong = /[\p{L}]/u.exec(line.text);
          const rtl = strong && /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(strong[0]);
          dirs.push((rtl ? rtlLineDeco : ltrLineDeco).range(line.from));
        }
        pos = line.to + 1;
      }
    }
    return Decoration.set(out.concat(dirs), true);
  }
}, { decorations: v => v.decorations });

function wrap(view, before, after = before) {
  const ch = view.state.changeByRange(r => {
    const text = view.state.sliceDoc(r.from, r.to);
    return {
      changes: { from: r.from, to: r.to, insert: before + text + after },
      range: { anchor: r.from + before.length, head: r.from + before.length + text.length },
    };
  });
  view.dispatch(ch);
  view.focus();
  return true;
}

function prefixLine(view, prefix) {
  const { from } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  view.dispatch({
    changes: { from: line.from, to: line.from, insert: prefix },
    selection: { anchor: from + prefix.length },
  });
  view.focus();
}

function formatNoteCode(view) {
  const { state } = view;
  const tree = syntaxTree(state);
  const cursor = state.selection.main.head;
  const blocks = [];

  tree.iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return;
      const textNode = node.node.getChild('CodeText');
      if (!textNode) return false;
      const infoNode = node.node.getChild('CodeInfo');
      const lang = infoNode ? state.sliceDoc(infoNode.from, infoNode.to).trim() : '';
      blocks.push({
        from: textNode.from,
        to: textNode.to,
        lang,
        containsCursor: cursor >= node.from && cursor <= node.to,
      });
      return false;
    },
  });

  if (!blocks.length) return false;
  const active = blocks.filter(b => b.containsCursor);
  const targets = active.length ? active : blocks;
  const changes = [];

  for (const b of targets) {
    const raw = state.sliceDoc(b.from, b.to);
    const formatted = formatCodeBlock(raw, b.lang);
    if (formatted !== raw) {
      changes.push({ from: b.from, to: b.to, insert: formatted });
    }
  }

  if (changes.length) view.dispatch({ changes });
  view.focus();
  return true;
}

async function toPngBlob(file) {
  if (file.type === 'image/png') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadImage(vol, day, fileOrBlob) {
  const blob = await toPngBlob(fileOrBlob);
  const r = await fetch(`/api/notes/${vol}/assets?day=${day}`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png' },
    body: blob,
  });
  if (!r.ok) throw new Error('upload');
  return r.json(); // {path, url}
}

/** Insert text at the cursor of the mounted editor (used by the crop tool and Gemini "add to notes"). */
let pendingInsert = '';
export function insertIntoNote(text) {
  const ev = new CustomEvent('note:insert', { detail: text, cancelable: true });
  if (window.dispatchEvent(ev)) pendingInsert += text;
}
export async function insertImageIntoNote(vol, day, blob) {
  const { path } = await uploadImage(vol, day, blob);
  insertIntoNote(`\n![](${path})\n`);
}

const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderPreviewHtml(src, resolveImage) {
  const inline = s => s
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, p) => `<span class="np-img"><img src="${esc(resolveImage(p))}" alt="${alt}" /></span>`)
    .replace(/`([^`]+)`/g, (_, c) => `<code dir="ltr">${c}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  const out = [];
  const parts = esc(src).split(/```(\w*)\n?([\s\S]*?)(?:```|$)/g);
  let blockIdx = 0;
  for (let i = 0; i < parts.length; i++) {
    if (i % 3 === 1) continue;
    if (i % 3 === 2) {
      const idx = blockIdx++;
      if (normLang(parts[i - 1])) out.push(`<div class="pv-run"><button type="button" data-run="${idx}" data-mode="run">▶ شغّل</button><button type="button" data-run="${idx}" data-mode="viz">👁 تخيّل</button></div>`);
      out.push(`<pre dir="ltr"><code>${parts[i].replace(/\n$/, '')}</code></pre>`);
      continue;
    }
    let list = null;
    for (const raw of parts[i].split('\n')) {
      const line = raw.trimEnd();
      const task = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/.exec(line);
      if (task) {
        if (!list) list = [];
        list.push(`<li class="np-task"><input type="checkbox" disabled ${task[1].toLowerCase() === 'x' ? 'checked' : ''} /> <span>${inline(task[2])}</span></li>`);
        continue;
      }
      const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
      if (li) {
        if (!list) list = [];
        list.push(`<li>${inline(li[1])}</li>`);
        continue;
      }
      if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
      const h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) out.push(`<h${h[1].length} dir="auto">${inline(h[2])}</h${h[1].length}>`);
      else if (/^&gt;\s?(.*)$/.test(line)) out.push(`<blockquote dir="auto">${inline(line.replace(/^&gt;\s?/, ''))}</blockquote>`);
      else if (/^---+$/.test(line.trim())) out.push('<hr />');
      else if (line.trim()) out.push(`<p dir="auto">${inline(line)}</p>`);
    }
    if (list) out.push(`<ul>${list.join('')}</ul>`);
  }
  return out.join('') || '<p class="faint">لسه فاضية — اكتب أي حاجة أو اسحب صورة هنا.</p>';
}

export function NoteEditor({ vol, day, template, legacy, onWords, compact }) {
  const host = useRef(null);
  const view = useRef(null);
  const fileIn = useRef(null);
  const timer = useRef(null);

  const [status, setStatus] = useState('…');
  const [words, setWords] = useState(0);
  const [mode, setMode] = useState('edit'); // 'edit' | 'preview'
  const [dirMode, setDirMode] = useState('ltr'); // 'ltr' (VS Code default) | 'rtl'
  const [dragOver, setDragOver] = useState(false);
  const [docText, setDocText] = useState('');
  const [runBlk, setRunBlk] = useState(null); // {idx, lang, text} block open in the run sheet
  const openRun = idx => {
    const v = view.current; if (!v) return;
    const b = codeBlocks(v.state)[idx]; if (!b) return;
    setRunBlk({ idx, lang: normLang(b.lang) || 'cpp', text: v.state.sliceDoc(b.from, b.to).replace(/\n$/, ''), k: Date.now() });
  };
  const saveRun = text => {
    const v = view.current, b = v && codeBlocks(v.state)[runBlk?.idx]; if (!b) return;
    v.dispatch({ changes: { from: b.from, to: b.to, insert: text + (v.state.sliceDoc(b.to - 1, b.to) === '\n' ? '\n' : '') } });
    setRunBlk(null);
  };
  useEffect(() => { const h = e => openRun(e.detail.idx); window.addEventListener('note:run', h); return () => window.removeEventListener('note:run', h); }, []);

  const resolveImage = p => (/^(https?:|\/)/.test(p) ? p : `/api/notes/${vol}/assets/${p.replace(/^assets\//, '')}`);

  const insertFilesAt = async (files, pos) => {
    const imgs = [...(files || [])].filter(f => f.type.startsWith('image/'));
    if (!imgs.length || !view.current) return;
    setStatus('بيرفع الصورة…');
    try {
      const md = [];
      for (const f of imgs) {
        const { path } = await uploadImage(vol, day, f);
        md.push(`![](${path})`);
      }
      const v = view.current;
      if (!v) return;
      const at = typeof pos === 'number' ? pos : v.state.selection.main.from;
      const insert = `\n${md.join('\n')}\n`;
      v.dispatch({
        changes: { from: at, to: at, insert },
        selection: { anchor: at + insert.length },
      });
      v.focus();
    } catch {
      setStatus('مقدرتش أرفع الصورة');
    }
  };

  useEffect(() => {
    let alive = true;
    const save = text => {
      try { localStorage.setItem(localKey(vol, day), text); } catch { /* ignore */ }
      clearTimeout(timer.current);
      setStatus('بيتحفظ…');
      timer.current = setTimeout(async () => {
        try {
          const r = await fetch(notesUrl(vol, day), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
          });
          if (!r.ok) throw Error();
          try { localStorage.removeItem(localKey(vol, day)); } catch { /* ignore */ }
          if (alive) setStatus('متحفظ ✓');
        } catch {
          if (alive) setStatus('متحفظ على الجهاز بس');
        }
      }, 700);
    };
    const report = (text, edited = true) => {
      const n = wordCount(text);
      setWords(n);
      setDocText(text);
      if (edited) onWords?.(n);
    };

    (async () => {
      let text = null;
      try {
        const r = await fetch(notesUrl(vol, day));
        if (r.ok) { const j = await r.json(); if (j.exists) text = j.text; }
      } catch { /* offline */ }
      const pending = (() => { try { return localStorage.getItem(localKey(vol, day)); } catch { return null; } })();
      if (pending != null) text = pending;
      if (text == null || (legacy && text === legacy)) text = template || '';
      if (!alive) return;

      view.current = new EditorView({
        parent: host.current,
        state: EditorState.create({
          doc: text,
          extensions: [
            lineNumbers(),
            highlightActiveLineGutter(),
            foldGutter(),
            history(),
            drawSelection(),
            dropCursor(),
            highlightActiveLine(),
            bracketMatching(),
            indentOnInput(),
            indentUnit.of('    '),
            markdown({ base: markdownLanguage, codeLanguages: LANGS }),
            syntaxHighlighting(highlight),
            fencedCodeLtr,
            runWidgets,
            EditorView.lineWrapping,
            EditorView.perLineTextDirection.of(true),
            placeholder('اكتب براحتك زي VS Code… (# عنوان، ```cpp للكود، واسحب أي سكرين شوت وارميه في المكان اللي يعجبك)'),
            keymap.of([
              { key: 'Mod-b', run: v => wrap(v, '**') },
              { key: 'Mod-i', run: v => wrap(v, '*') },
              { key: 'Mod-e', run: v => wrap(v, '`') },
              { key: 'Mod-k', run: v => wrap(v, '[', '](url)') },
              { key: 'Mod-Shift-c', run: v => wrap(v, '\n```cpp\n', '\n```\n') },
              { key: 'Shift-Alt-f', run: formatNoteCode },
              indentWithTab,
              ...defaultKeymap,
              ...historyKeymap,
            ]),
            EditorView.updateListener.of(u => {
              if (u.docChanged) {
                const s = u.state.doc.toString();
                save(s);
                report(s);
              }
            }),
            EditorView.domEventHandlers({
              paste: (e, v) => {
                const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
                if (!f) return false;
                e.preventDefault();
                insertFilesAt([f], v.state.selection.main.from);
                return true;
              },
              dragover: e => {
                if ([...(e.dataTransfer?.types || [])].includes('Files')) {
                  e.preventDefault();
                  setDragOver(true);
                }
              },
              dragleave: e => {
                if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false);
              },
              drop: (e, v) => {
                const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
                setDragOver(false);
                if (!files.length) return false;
                e.preventDefault();
                const pos = v.posAtCoords({ x: e.clientX, y: e.clientY });
                insertFilesAt(files, pos != null ? pos : v.state.selection.main.from);
                return true;
              },
            }),
          ],
        }),
      });

      if (pendingInsert) {
        const extra = pendingInsert;
        pendingInsert = '';
        const end = view.current.state.doc.length;
        view.current.dispatch({ changes: { from: end, insert: extra } });
      }
      const initial = view.current.state.doc.toString();
      report(initial, false);
      setStatus(initial === template ? 'ملف جديد' : 'متحفظ ✓');
      // Merely previewing a lesson must not create a note or study activity.
    })();

    const onInsert = e => {
      const v = view.current;
      if (!v) return;
      e.preventDefault();
      v.dispatch(v.state.replaceSelection(e.detail));
      v.focus();
    };
    window.addEventListener('note:insert', onInsert);
    return () => {
      alive = false;
      window.removeEventListener('note:insert', onInsert);
      view.current?.destroy();
      view.current = null;
    };
  }, [vol, day]);

  return (
    <div class={'note vscode' + (compact ? ' compact' : '')}>
      <div class="note-bar">
        <span class="mono faint" dir="ltr">day-{String(day).padStart(2, '0')}.md</span>
        <SegmentedControl items={[{ id: 'edit', label: 'محرر' }, { id: 'preview', label: 'معاينة' }]} value={mode} onChange={setMode} label="وضع المحرر" />
        <span class="spacer" />
        <span class="note-status num" role="status">{AR(words)} كلمة · {status}</span>
      </div>

      {mode === 'edit' && (
        <div class="note-tools" role="toolbar" aria-label="أدوات المحرر">
          <button type="button" class="nt-btn mono" onClick={() => view.current && prefixLine(view.current, '## ')} title="عنوان">H2</button>
          <button type="button" class="nt-btn" onClick={() => view.current && wrap(view.current, '**')} title="عريض (Cmd+B)"><b>B</b></button>
          <button type="button" class="nt-btn" onClick={() => view.current && wrap(view.current, '*')} title="مائل (Cmd+I)"><i>I</i></button>
          <button type="button" class="nt-btn mono" onClick={() => view.current && wrap(view.current, '`')} title="كود في السطر (Cmd+E)">{'</>'}</button>
          <button type="button" class="nt-btn mono" onClick={() => view.current && wrap(view.current, '\n```cpp\n', '\n```\n')} title="بلوك C++ (Cmd+Shift+C)"><bdi dir="ltr">C++</bdi></button>
          <button type="button" class="nt-btn" onClick={() => view.current && formatNoteCode(view.current)} title="تنسيق الكود وإصلاح علامات التنصيص (Shift+Alt+F)">تنسيق</button>
          <button type="button" class="nt-btn" onClick={() => view.current && prefixLine(view.current, '- ')} title="نقطة">•</button>
          <button type="button" class="nt-btn" onClick={() => view.current && prefixLine(view.current, '- [ ] ')} title="مهمة">☑</button>
          <span class="spacer" />
          <button
            type="button"
            class="nt-btn mono"
            onClick={() => setDirMode(d => (d === 'ltr' ? 'rtl' : 'ltr'))}
            title="اتجاه المحرر الأساسي (LTR للكود أو RTL للعربي)"
          >
            {dirMode.toUpperCase()}
          </button>
          <input
            ref={fileIn}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={e => {
              insertFilesAt(e.currentTarget.files);
              e.currentTarget.value = '';
            }}
          />
          <Button size="sm" variant="tinted" class="nt-img" onClick={() => fileIn.current?.click()} title="ارفع سكرين شوت أو اسحبه جوا المحرر" icon="plus">صورة</Button>
        </div>
      )}

      <div
        class={'note-host' + (dragOver ? ' drag-over' : '')}
        ref={host}
        dir={dirMode}
        hidden={mode !== 'edit'}
      />

      {mode === 'preview' && (
        docText.trim()
          ? <div class="note-preview" dir="rtl" onClick={e => { const b = e.target.closest?.('button[data-run]'); if (b) openRun(+b.dataset.run); }} dangerouslySetInnerHTML={{ __html: renderPreviewHtml(docText, resolveImage) }} />
          : <div class="note-preview"><EmptyState icon="notes" title="النوتس فاضية" text="اكتب أي حاجة في المحرر وهتظهر هنا." action={<Button variant="tinted" size="sm" onClick={() => setMode('edit')}>ارجع للمحرر</Button>} /></div>
      )}
      <Sheet open={!!runBlk} onClose={() => setRunBlk(null)} title="شغّل الكود" detents={['full']}>
        {runBlk && <RunSheet key={runBlk.k} lang={runBlk.lang} text={runBlk.text} onSave={saveRun} onClose={() => setRunBlk(null)} />}
      </Sheet>
    </div>
  );
}
