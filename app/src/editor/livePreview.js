// Obsidian-style live preview for CodeMirror 6: markdown marks are hidden on every line except
// the ones the cursor touches; headings/quotes/code blocks get line styles; images render inline.
import { ViewPlugin, Decoration, WidgetType } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';

const HIDE = new Set(['HeaderMark', 'EmphasisMark', 'CodeMark', 'LinkMark', 'QuoteMark', 'StrikethroughMark']);
const hidden = Decoration.replace({});
const line = cls => Decoration.line({ class: cls });

class ImageWidget extends WidgetType {
  constructor(src, alt) { super(); this.src = src; this.alt = alt; }
  eq(o) { return o.src === this.src; }
  toDOM() { const w = document.createElement('span'); w.className = 'cm-img'; const i = document.createElement('img'); i.src = this.src; i.alt = this.alt; w.appendChild(i); return w; }
}
class BulletWidget extends WidgetType { toDOM() { const s = document.createElement('span'); s.className = 'cm-bullet'; s.textContent = '•'; return s; } }
class CheckWidget extends WidgetType {
  constructor(on, pos) { super(); this.on = on; this.pos = pos; }
  eq(o) { return o.on === this.on && o.pos === this.pos; }
  toDOM(view) {
    const b = document.createElement('input'); b.type = 'checkbox'; b.checked = this.on; b.className = 'cm-task';
    b.onmousedown = e => { e.preventDefault(); view.dispatch({ changes: { from: this.pos, to: this.pos + 3, insert: this.on ? '[ ]' : '[x]' } }); };
    return b;
  }
  ignoreEvent() { return false; }
}

export function livePreview(resolveImage) {
  return ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = this.build(view); }
    update(u) { if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged) this.decorations = this.build(u.view); }
    build(view) {
      const { state } = view, active = new Set();
      if (view.hasFocus) for (const r of state.selection.ranges) {
        for (let l = state.doc.lineAt(r.from).number; l <= state.doc.lineAt(r.to).number; l++) active.add(l);
      }
      const marks = [];
      for (const { from, to } of view.visibleRanges) {
        syntaxTree(state).iterate({
          from, to,
          enter: node => {
            const n = node.name, ln = state.doc.lineAt(node.from).number;
            if (/^ATXHeading(\d)$/.test(n)) marks.push([state.doc.lineAt(node.from).from, null, line('cm-h cm-h' + n.slice(-1))]);
            else if (n === 'Blockquote') for (let l = ln; l <= state.doc.lineAt(node.to).number; l++) marks.push([state.doc.line(l).from, null, line('cm-quote')]);
            else if (n === 'FencedCode') {
              const last = state.doc.lineAt(node.to).number;
              for (let l = ln; l <= last; l++) marks.push([state.doc.line(l).from, null, line('cm-codeblock' + (l === ln ? ' cm-code-first' : '') + (l === last ? ' cm-code-last' : ''))]);
              if (!active.has(ln) && !active.has(last)) {
                // hide the ``` fences (keep the language tag visible as a small label)
                const f = state.doc.line(ln), lf = state.doc.line(last);
                const m = /^(\s*`{3,})/.exec(f.text); if (m) marks.push([f.from, f.from + m[1].length, hidden]);
                if (last !== ln && /^\s*`{3,}\s*$/.test(lf.text)) marks.push([lf.from, lf.to, hidden]);
              }
              return false;
            }
            else if (n === 'HorizontalRule' && !active.has(ln)) marks.push([state.doc.lineAt(node.from).from, null, line('cm-hr')]);
            if (active.has(ln)) return;
            if (HIDE.has(n)) {
              let end = node.to;
              if (n === 'HeaderMark' || n === 'QuoteMark') { while (end < state.doc.length && state.doc.sliceString(end, end + 1) === ' ') end++; }
              if (end > node.from) marks.push([node.from, end, hidden]);
            } else if (n === 'URL' && node.node.parent?.name === 'Link') marks.push([node.from, node.to, hidden]);
            else if (n === 'ListMark') {
              const t = state.doc.sliceString(node.from, node.to);
              if (t === '-' || t === '*' || t === '+') marks.push([node.from, node.to, Decoration.replace({ widget: new BulletWidget() })]);
            } else if (n === 'TaskMarker') {
              const t = state.doc.sliceString(node.from, node.to);
              marks.push([node.from, node.to, Decoration.replace({ widget: new CheckWidget(/x/i.test(t), node.from) })]);
            } else if (n === 'Image') {
              const text = state.doc.sliceString(node.from, node.to), m = /!\[([^\]]*)\]\(([^)\s]+)/.exec(text);
              if (m) marks.push([node.from, node.to, Decoration.replace({ widget: new ImageWidget(resolveImage(m[2]), m[1]) })]);
              return false;
            } else if (n === 'Emphasis') marks.push([node.from, node.to, Decoration.mark({ class: 'cm-em' })]);
            else if (n === 'StrongEmphasis') marks.push([node.from, node.to, Decoration.mark({ class: 'cm-strong' })]);
            else if (n === 'InlineCode') marks.push([node.from, node.to, Decoration.mark({ class: 'cm-inline-code' })]);
            else if (n === 'Link') marks.push([node.from, node.to, Decoration.mark({ class: 'cm-link' })]);
          },
        });
      }
      const seenLines = new Set();
      const ranges = [];
      for (const [f, t, deco] of marks) {
        if (t === null) { const k = f + ':' + deco.spec.class; if (seenLines.has(k)) continue; seenLines.add(k); ranges.push(deco.range(f)); }
        else ranges.push(deco.range(f, t));
      }
      try { return Decoration.set(ranges, true); } catch { return Decoration.none; }
    }
  }, { decorations: v => v.decorations });
}
