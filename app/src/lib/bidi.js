// Pure tokenizer for bidi-safe text: finds Latin/code runs that must be isolated (LTR) inside an RTL paragraph.
// Punctuation such as a ":" after "C++" is NOT part of the run, so it keeps following the RTL flow ("C++ :cout" order is
// avoided because each Latin token is isolated on its own). "::" (std::vector) stays inside a run.
const RUN_STRICT = /(?:[A-Za-z0-9#*'"<(\[](?:[A-Za-z0-9+#/<>&.,'"\\_\-=*\[\](){}!? \u2014\u2013]|::)*[A-Za-z0-9+)\]'">*]|[A-Za-z])/g;

/** Split a string into [{ text, ltr }] segments. */
export function bidiSegments(str) {
  const s = String(str ?? ''), out = [];
  let p = 0;
  for (const m of s.matchAll(RUN_STRICT)) {
    if (m.index > p) out.push({ text: s.slice(p, m.index), ltr: false });
    out.push({ text: m[0], ltr: true });
    p = m.index + m[0].length;
  }
  if (p < s.length) out.push({ text: s.slice(p), ltr: false });
  return out;
}
