// Problem cards: start → live timer → finish as 💪 solo / 💡 hint / 📖 solution, with spaced retries
// and a 3-step Gemini hint ladder that never reveals the full solution.
import { useEffect, useState } from 'preact/hooks';
import { useStore, touch } from '../sync/store.js';
import { act } from '../lib/game.js';
import { AR, Bx, mmss, mins } from '../lib/ui.jsx';
import { addDays, today } from '../game/dates.js';
import { dayProblems } from '../game/plan.js';
import { REVIEW_STEPS, RESULTS, applyReview, reviewQueue, deletePlanAttempt } from '../game/practice.js';
import { chat, baseContext } from '../ai/api.js';
import { mdToHtml } from '../lib/md.js';
import { Button, Card } from '../ui/index.js';
import { Field } from '../ui/extra.jsx';
import { startProblem, finishProblem, resetProblem } from '../game/views.js';

export const LEVELS = { solo: { t: 'لوحدي', i: '💪', c: 'solo' }, hint: { t: 'بـ hint', i: '💡', c: 'hint' }, solution: { t: 'شفت الحل', i: '📖', c: 'sol' }, fail: { t: 'ما وصلتش', i: '🔁', c: 'sol' } };
const RETRY = REVIEW_STEPS;
export const pUrl = (src, id) => src === 'lc' ? `https://leetcode.com/problems/${id}/` : `https://codeforces.com/problemset/problem/${id.slice(0, -1)}/${id.slice(-1)}`;
const pName = (src, id, name) => (src === 'cf' ? `CF ${id} — ` : '') + name;

function useTick(on) { const [, f] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => f(x => x + 1), 1000); return () => clearInterval(t); }, [on]); }

function HintLadder({ day, p }) {
  const [hints, setHints] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const next = hints.length + 1;
  async function more() {
    setBusy(true); setErr(null);
    let text = '';
    try {
      await chat({ mode: 'hint', messages: [{ role: 'user', text: `محتاج hint رقم ${next} للمسألة ${pName(p.src, p.id, p.name)}` }],
        context: baseContext({ dayNum: day.day, problem: { src: p.src, id: p.id, name: p.name, idea: p.idea, url: pUrl(p.src, p.id) }, hintLevel: next, previousHints: hints }),
        onText: (_, full) => { text = full; setHints(h => [...h.slice(0, next - 1), full]); } });
      act(st => { const d = st.days[day.day] ||= {}; d.hintsAsked = (d.hintsAsked || 0) + 1; touch(d); });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div class="hint-ladder">
      {hints.map((h, i) => <div class="hint" key={i}><span class="hint-n">{AR(i + 1)}</span><div dangerouslySetInnerHTML={{ __html: mdToHtml(h) }} /></div>)}
      {err && <p class="chat-err">{err}</p>}
      {next <= 3 && <Button variant="plain" size="sm" icon="spark" disabled={busy} onClick={more}>{busy ? 'بيفكر…' : hints.length ? `hint أعمق (${AR(next)}/3)` : 'hint من المرشد'}</Button>}
    </div>
  );
}

export function ProblemCard({ day, p }) {
  const state = useStore();
  const s = state.days[day.day]?.problems?.[p.key] || {};
  const running = s.startedAt && !s.level;
  useTick(running);
  const [hint, setHint] = useState(false);
  const [accepted, setAccepted] = useState(false), [aiHelp, setAiHelp] = useState(false);
  const [submission, setSubmission] = useState(''), [complexity, setComplexity] = useState('');
  const elapsed = running ? Date.now() - s.startedAt : 0;
  const start = () => {
    setAccepted(false); setAiHelp(false); setSubmission(''); setComplexity('');
    act(st => startProblem(st, day.day, p));
  };
  const finish = (level, el) => act(st => { finishProblem(st, day.day, p, level, { accepted, aiHelp, submission, complexity }); }, el);
  const reset = () => act(st => resetProblem(st, day.day, p.key));
  return (
    <Card as="article" class={'pcard' + (s.level ? ' done' : '') + (running ? ' running' : '') + (elapsed > 40 * 60000 ? ' hint-ok' : '')}>
      <div class="p-top"><a class="p-name" href={pUrl(p.src, p.id)} target="_blank" rel="noopener"><bdi dir="ltr">{pName(p.src, p.id, p.name)}</bdi> <span aria-hidden="true">↗</span></a><span class={'src ' + p.src}>{p.src === 'lc' ? 'LeetCode' : 'Codeforces'}</span></div>
      {p.idea && <p class="p-idea"><Bx t={p.idea} /></p>}
      <div class="p-act">
        {s.level ? <><span class={'lvl ' + LEVELS[s.level].c}>{LEVELS[s.level].i} {LEVELS[s.level].t}{s.minutes ? ' · ' + mins(s.minutes) : ''}</span><span class="spacer" /><Button variant="plain" size="sm" onClick={reset}>تعديل</Button></>
          : running ? <>
            <span class="p-clock num">{mmss(elapsed)}</span>
            {elapsed > 40 * 60000 && <span class="p-hint-ok"><Bx t={"عدّى 40 دقيقة — مسموح hint"} /></span>}
            <div class="p-attempt-details">
              <label class="check"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.currentTarget.checked)} /><span>وصلت لقبول المنصة (تسجيل ذاتي)</span></label>
              <label class="check"><input type="checkbox" checked={aiHelp} onChange={e => setAiHelp(e.currentTarget.checked)} /><span><Bx t={"استخدمت مساعدة AI"} /></span></label>
              <Field label="رابط الإرسال (اختياري)"><input dir="ltr" type="url" value={submission} onInput={e => setSubmission(e.currentTarget.value)} placeholder="https://leetcode.com/submissions/..." /></Field>
              <Field label="التعقيد (اختياري)"><input dir="auto" value={complexity} onInput={e => setComplexity(e.currentTarget.value)} placeholder="O(n) time · O(1) space" /></Field>
            </div>
            <div class="p-finish"><span class="faint">سجّل النتيجة</span>{Object.entries(LEVELS).map(([k, v]) => <Button key={k} variant="tinted" size="sm" class={'lv ' + v.c} onClick={e => finish(k, e.currentTarget)}>{v.i} {v.t}</Button>)}</div>
            <Button variant="plain" size="sm" onClick={reset}>إلغاء</Button>
            <Button variant={hint ? 'tinted' : 'plain'} size="sm" icon="spark" aria-pressed={hint} onClick={() => setHint(!hint)}>hint</Button>
          </> : <Button size="sm" icon="play" onClick={start}>ابدأ</Button>}
      </div>
      {running && hint && <HintLadder day={day} p={p} />}
      {s.attempts?.some(a => !a.deleted) && <details class="attempt-history"><summary>سجل المحاولات ({AR(s.attempts.filter(a => !a.deleted).length)})</summary>{s.attempts.filter(a => !a.deleted).map(a => <div class="attempt-row" key={a.id}><span>{a.at} · {LEVELS[a.result]?.t || a.result} · {a.accepted ? 'قبول مسجّل' : 'بدون قبول'}{a.aiHelp ? ' · بمساعدة AI' : ''}{a.complexity && <small dir="auto">{a.complexity}</small>}{a.submission && <a href={a.submission} target="_blank" rel="noopener noreferrer">رابط الإرسال ↗</a>}</span><Button variant="plain" tone="danger" size="sm" aria-label={'احذف محاولة ' + p.name} onClick={() => { if (confirm('حذف تسجيل المحاولة دي؟ تقدر تحل وتسجل محاولة جديدة.')) act(st => deletePlanAttempt(st, day.day, p.key, a.id)); }}>احذف</Button></div>)}</details>}
    </Card>
  );
}

/** Re-solve card for anything in the review queue: a plan problem (state.retry) or a logged one (state.practice.log). */
export function RetryCard({ r }) {
  const [accepted, setAccepted] = useState(false), [aiHelp, setAiHelp] = useState(false);
  const solve = (level, el) => act(st => {
    const bag = r.kind === 'log' ? st.practice.log : st.retry, x = bag[r.key];
    if (x) bag[r.key] = { ...applyReview(x, level, today(), Date.now(), { accepted: accepted && level !== 'fail', aiHelp }), u: Date.now() };
  }, el);
  const defer = el => act(st => {
    const bag = r.kind === 'log' ? st.practice.log : st.retry, x = bag[r.key];
    if (x) { x.due = addDays(today(), 1); x.u = Date.now(); touch(x); }
  }, el);
  const url = r.url || (r.src ? pUrl(r.src, r.id) : '');
  const title = r.src ? pName(r.src, r.id, r.name) : r.name;
  const was = LEVELS[r.level] || RESULTS[r.level] || RESULTS.fail;
  return (
    <Card as="article" class="pcard retry">
      <div class="p-top">{url ? <a class="p-name" href={url} target="_blank" rel="noopener"><bdi dir="ltr">{title}</bdi> ↗</a> : <span class="p-name"><bdi dir="ltr">{title}</bdi></span>}<span class={'lvl ' + was.c}>آخر مرة: {was.t}</span></div>
      <label class="check"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.currentTarget.checked)} /><span>وصلت لقبول المنصة في المراجعة (تسجيل ذاتي)</span></label>
      <label class="check"><input type="checkbox" checked={aiHelp} onChange={e => setAiHelp(e.currentTarget.checked)} /><span><Bx t={"استخدمت مساعدة AI في المراجعة"} /></span></label>
      <div class="p-act"><span class="faint">حليتها تاني إزاي؟</span>{Object.entries(RESULTS).map(([k, v]) => <Button key={k} variant="tinted" size="sm" class={'lv ' + v.c} onClick={e => solve(k, e.currentTarget)}>{v.i} {k === 'hint' ? 'بـ hint' : v.t}</Button>)}<Button variant="plain" size="sm" onClick={e => defer(e.currentTarget)}>أجّل لبكرة</Button></div>
    </Card>
  );
}

export function Check({ day, id, children, sub }) {
  const state = useStore();
  const on = Boolean(state.days[day.day]?.items?.[id]);
  return (
    <label class={'check' + (on ? ' on' : '')}>
      <input type="checkbox" checked={on} onChange={e => { const el = e.currentTarget; act(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.items ||= {}; if (el.checked) d.items[id] = today(); else delete d.items[id]; touch(d); }, el); }} />
      <span>{children}{sub && <small>{sub}</small>}</span>
    </label>
  );
}

export function SolveStep({ day }) {
  const state = useStore();
  const due = reviewQueue(state, today());
  return (
    <div class="solve">
      <p class="lede">حاول كل مسألة 25–40 دقيقة لوحدك. بعد ما تخلص، اقرا أحسن حل وقارن — ده نص التعلّم.</p>
      <div class="pgrid">{dayProblems(day).map(p => <ProblemCard key={p.key} day={day} p={p} />)}</div>
      {day.exercises && <Check day={day} id="ex" sub="التمارين اللي عليها * إجابتها في المجلد بعد صفحة المسائل">✍️ تمارين الكتاب: <Bx t={day.exercises} /></Check>}
      {day.extra && <Check day={day} id="extra">🛠️ كود بإيدك: <Bx t={day.extra} /></Check>}
      {due.length > 0 && <><h3 class="sec">🔁 رجعتلك — ميعادها النهارده ({AR(due.length)})</h3><p class="faint">ابدأ بثلاث مراجعات كحد أقصى ضمن وقت التطبيق. الباقي محفوظ في «تمرّن» وتقدر تأجله.</p><div class="pgrid">{due.slice(0,3).map(r => <RetryCard key={r.kind + r.key} r={r} />)}</div></>}
    </div>
  );
}
