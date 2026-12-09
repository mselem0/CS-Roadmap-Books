// CodeMirror 6 editor for Code Studio: line numbers, breakpoint gutter, executing-line highlight, bracket matching.
// closeBrackets (@codemirror/autocomplete) and search are skipped: not direct dependencies.
import { useEffect, useRef } from 'preact/hooks';
import { EditorView, keymap, lineNumbers, drawSelection, gutter, GutterMarker, Decoration } from '@codemirror/view';
import { EditorState, StateField, StateEffect, Compartment, RangeSet } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { syntaxHighlighting, indentUnit, bracketMatching, indentOnInput } from '@codemirror/language';
import { highlight, langSupport } from '../editor/cmShared.js';
import './code.css';

const setLines = StateEffect.define();   // {active, prev}
const setBps = StateEffect.define();     // number[]
const execDeco = Decoration.line({ class: 'cm-exec-line' });
const prevDeco = Decoration.line({ class: 'cm-prev-line' });

const linesField = StateField.define({
  create: () => Decoration.none,
  update(d, tr) {
    d = d.map(tr.changes);
    for (const e of tr.effects) if (e.is(setLines)) {
      const { active, prev } = e.value, doc = tr.state.doc, out = [];
      const add = (n, deco) => { if (n >= 1 && n <= doc.lines) out.push(deco.range(doc.line(n).from)); };
      if (prev && prev !== active) add(prev, prevDeco);
      add(active, execDeco);
      d = Decoration.set(out, true);
    }
    return d;
  },
  provide: f => EditorView.decorations.from(f),
});

class Dot extends GutterMarker { toDOM() { const d = document.createElement('div'); d.className = 'cm-bp-dot'; return d; } }
class Hint extends GutterMarker { toDOM() { const d = document.createElement('div'); d.className = 'cm-bp-hint'; return d; } }
const dot = new Dot(), hint = new Hint();

const bpField = StateField.define({
  create: () => new Set(),
  update(s, tr) { for (const e of tr.effects) if (e.is(setBps)) return new Set(e.value); return s; },
});

export function CodeEditor({ value, lang = 'cpp', onChange, activeLine, prevLine, breakpoints = [], onToggleBreakpoint, readOnly = false, viewRef }) {
  const host = useRef(null), view = useRef(null);
  const cb = useRef({}); cb.current = { onChange, onToggleBreakpoint };
  const langC = useRef(new Compartment()), roC = useRef(new Compartment());

  useEffect(() => {
    const bpGutter = gutter({
      class: 'cm-bp-gutter',
      markers: v => { const s = v.state.field(bpField), out = []; for (const n of s) if (n <= v.state.doc.lines) out.push(dot.range(v.state.doc.line(n).from)); return RangeSet.of(out, true); },
      initialSpacer: () => dot,
      domEventHandlers: { mousedown: (v, line) => { cb.current.onToggleBreakpoint?.(v.state.doc.lineAt(line.from).number); return true; } },
    });
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value || '',
        extensions: [
          lineNumbers(), bpGutter, bpField, linesField, history(), drawSelection(), bracketMatching(), indentOnInput(),
          indentUnit.of('    '), EditorState.tabSize.of(4), syntaxHighlighting(highlight),
          keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
          langC.current.of(langSupport(lang)),
          roC.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
          EditorView.contentAttributes.of({ dir: 'ltr', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
          EditorView.updateListener.of(u => { if (u.docChanged) cb.current.onChange?.(u.state.doc.toString()); }),
        ],
      }),
    });
    view.current = v;
    if (viewRef) viewRef.current = v;
    return () => { v.destroy(); view.current = null; };
  }, []);

  useEffect(() => { const v = view.current; if (v && value != null && value !== v.state.doc.toString()) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } }); }, [value]);
  useEffect(() => { view.current?.dispatch({ effects: langC.current.reconfigure(langSupport(lang)) }); }, [lang]);
  useEffect(() => { view.current?.dispatch({ effects: roC.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]) }); }, [readOnly]);
  useEffect(() => { view.current?.dispatch({ effects: setLines.of({ active: activeLine, prev: prevLine }) }); }, [activeLine, prevLine]);
  useEffect(() => { view.current?.dispatch({ effects: setBps.of(breakpoints) }); }, [breakpoints.join(',')]);
  useEffect(() => {
    const v = view.current; if (!v || !activeLine || activeLine > v.state.doc.lines) return;
    v.dispatch({ effects: EditorView.scrollIntoView(v.state.doc.line(activeLine).from, { y: 'nearest', yMargin: 24 }) });
  }, [activeLine]);

  return <div class="ce" ref={host} />;
}

export const SYMBOLS = ['Tab', '{', '}', '[', ']', '(', ')', ';', '<', '>', '=', '&', '|', '!', '"', "'", ':', ',', '.', '+', '-', '*', '/', '%'];

/** iPhone helper bar; `view` is the EditorView (pass the editor's viewRef.current getter). Hidden on wide screens via CSS. */
export function SymbolBar({ getView }) {
  const ins = s => {
    const v = getView(); if (!v) return;
    const text = s === 'Tab' ? '    ' : s;
    v.dispatch(v.state.changeByRange(r => ({ changes: { from: r.from, to: r.to, insert: text }, range: { anchor: r.from + text.length } })));
    v.focus();
  };
  return <div class="ce-symbols" role="toolbar" aria-label="رموز">{SYMBOLS.map(s => <button key={s} type="button" class="ce-sym" onMouseDown={e => e.preventDefault()} onClick={() => ins(s)}>{s === 'Tab' ? '⇥' : s}</button>)}</div>;
}
