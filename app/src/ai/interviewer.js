// Pure helpers for the mock-interview flow (no network, no store).
export const END_PHRASE = "That's all my questions.";

/** Build the interviewer/grader context from a company object (+ the picked question). */
export function interviewContext(company, { question = '', kind = 'behavioral', level = 'L4', transcript } = {}) {
  const c = company || {};
  const ctx = {
    company: { id: c.id || '', name: c.name || '', levelName: c.levelName || c.levels?.[level] || '' },
    values: (c.values || []).map(v => ({ id: v.id, en: v.en, what: v.what })),
    question,
    level,
    kind,
  };
  if (transcript) ctx.transcript = transcript;
  return ctx;
}

/** True once the interviewer has signalled the end of the interview. */
export function isInterviewDone(text) {
  const norm = t => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  return norm(text).includes(norm(END_PHRASE).replace(/\.$/, ''));
}

/** Flatten [{role,text}] to "Interviewer: ...\nCandidate: ..." (role 'model' = interviewer). */
export function transcriptToText(transcript) {
  return (transcript || [])
    .filter(m => m && typeof m.text === 'string' && m.text.trim())
    .map(m => `${m.role === 'model' ? 'Interviewer' : 'Candidate'}: ${m.text.trim()}`)
    .join('\n');
}
