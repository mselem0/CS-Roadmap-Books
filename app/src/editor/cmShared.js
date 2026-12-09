// Shared CodeMirror 6 bits: CSS-variable based highlight style (light/dark via tokens) and the language map.
import { LanguageDescription, HighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { cpp } from '@codemirror/lang-cpp';
import { javascript } from '@codemirror/lang-javascript';
import { sql } from '@codemirror/lang-sql';
import { php } from '@codemirror/lang-php';
import { python } from '@codemirror/lang-python';

export const LANGS = [
  LanguageDescription.of({ name: 'cpp', alias: ['c++', 'c', 'cc', 'h', 'hpp'], support: cpp() }),
  LanguageDescription.of({ name: 'javascript', alias: ['js', 'ts', 'json'], support: javascript() }),
  LanguageDescription.of({ name: 'sql', alias: ['mysql'], support: sql() }),
  LanguageDescription.of({ name: 'php', support: php() }),
  LanguageDescription.of({ name: 'python', alias: ['py'], support: python() }),
];

export const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.modifier, t.operatorKeyword], color: 'var(--tint)' },
  { tag: [t.typeName, t.className, t.standard(t.typeName)], color: 'var(--blue)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--tint)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--orange)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--label-3)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: 'var(--label)', fontWeight: '700' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--tint)', fontWeight: '700' },
  { tag: t.heading, color: 'var(--tint)', fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.monospace, fontFamily: '"JetBrains Mono", monospace', color: 'var(--blue)' },
  { tag: [t.link, t.url], color: 'var(--blue)', textDecoration: 'underline' },
  { tag: t.quote, color: 'var(--label-2)', fontStyle: 'italic' },
  { tag: t.list, color: 'var(--orange)', fontWeight: '700' },
]);

/** Language support for the Code Studio editor. */
export const langSupport = lang => (lang === 'python' ? python() : cpp());
