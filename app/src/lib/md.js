// Tiny, safe Markdown → HTML for chat bubbles (escape first, then a few constructs).
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function inline(s) {
  return s
    .replace(/`([^`]+)`/g, (_, c) => `<code dir="ltr">${c}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
export function mdToHtml(src = '') {
  const out = [], parts = esc(src).split(/```(\w*)\n?([\s\S]*?)(?:```|$)/g);
  for (let i = 0; i < parts.length; i++) {
    if (i % 3 === 1) continue;
    if (i % 3 === 2) { out.push(`<pre dir="ltr"><code>${parts[i].replace(/\n$/, '')}</code></pre>`); continue; }
    let list = null;
    for (const raw of parts[i].split('\n')) {
      const line = raw.trimEnd();
      const li = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
      if (li) { if (!list) { list = []; } list.push(`<li>${inline(li[1])}</li>`); continue; }
      if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
      const h = /^(#{1,4})\s+(.*)$/.exec(line);
      if (h) out.push(`<p class="md-h"><b>${inline(h[2])}</b></p>`);
      else if (line.trim()) out.push(`<p dir="auto">${inline(line)}</p>`);
    }
    if (list) out.push(`<ul>${list.join('')}</ul>`);
  }
  return out.join('');
}
