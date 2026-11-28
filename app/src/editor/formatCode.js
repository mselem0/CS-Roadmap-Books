const INDENT = '    ';
const NON_BRACE_LANGS = new Set(['py', 'python', 'sql', 'yaml', 'yml', 'md', 'markdown', 'bash', 'sh', 'zsh']);

export function normalizeSmartQuotes(text) {
  return String(text)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
}

function scanBraces(line, inBlockComment) {
  let delta = 0;
  let i = 0;
  let comment = inBlockComment;
  let quote = '';

  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1];

    if (comment) {
      if (ch === '*' && next === '/') {
        comment = false;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = '';
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') break;
    if (ch === '/' && next === '*') {
      comment = true;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === '{') delta += 1;
    else if (ch === '}') delta -= 1;
    i += 1;
  }

  return { delta, inBlockComment: comment };
}

function countLeadingClosers(trimmed) {
  let count = 0;
  while (count < trimmed.length && trimmed[count] === '}') count += 1;
  return count;
}

export function formatCodeBlock(code, lang = '') {
  const normalized = normalizeSmartQuotes(code);
  const tag = String(lang || '').trim().toLowerCase();
  const lines = normalized.split('\n');

  if (NON_BRACE_LANGS.has(tag)) {
    return lines.map(l => l.replace(/[ \t]+$/g, '')).join('\n');
  }

  let depth = 0;
  let inBlockComment = false;
  const out = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    const leadingClosers = countLeadingClosers(trimmed);
    const isAccessOrCase = /^(public|private|protected)\s*:|^(case\b.*|default)\s*:/.test(trimmed);
    let lineDepth = Math.max(0, depth - leadingClosers);
    if (leadingClosers === 0 && isAccessOrCase && lineDepth > 0) lineDepth -= 1;

    out.push(INDENT.repeat(lineDepth) + trimmed);

    const scan = scanBraces(trimmed, inBlockComment);
    inBlockComment = scan.inBlockComment;
    depth = Math.max(0, depth + scan.delta);
  }

  return out.join('\n');
}
