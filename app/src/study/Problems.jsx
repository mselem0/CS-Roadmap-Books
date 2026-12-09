// Problem cards: start → live timer → finish as 💪 solo / 💡 hint / 📖 solution, with spaced retries (FSRS),
// the mentor's 5-step hint ladder (opened in a sheet), a pattern badge and a quick "why did I fail?" mistake log.
import { useEffect, useState } from 'preact/hooks';
import { useStore, touch, setUi } from '../sync/store.js';
import { act, PLAN } from '../lib/game.js';
import { saveWriteup } from './writeup.js';
import { AR, Bx, mmss, mins, toast } from '../lib/ui.jsx';
import { addDays, today } from '../game/dates.js';
import { dayProblems } from '../game/plan.js';
import { RESULTS, applyReview, reviewQueue, deletePlanAttempt } from '../game/practice.js';
import { attemptLevelFromHint } from '../game/fsrs.js';
import { patternOf, patternName } from '../game/patterns.js';
import { CAUSES, causeLabel, logMistake, removeMistake, mistakeEntries } from '../game/mistakes.js';
import { baseContext } from '../ai/api.js';
import { Badge, Button, Card, Icon, Sheet, lazyView } from '../ui/index.js';
import { Field } from '../ui/extra.jsx';
import { startProblem, finishProblem, resetProblem } from '../game/views.js';
import '../ui/mistakes.css';

const Chat = lazyView(() => import('../ai/Chat.jsx').then(m => m.Chat), 'panel');

export const LEVELS = { solo: { t: 'لوحدي', i: '💪', c: 'solo' }, hint: { t: 'بـ hint', i: '💡', c: 'hint' }, solution: { t: 'شفت الحل', i: '📖', c: 'sol' }, fail: { t: 'ما وصلتش', i: '🔁', c: 'sol' } };
export const pUrl = (src, id) => src === 'lc' ? `https://leetcode.com/problems/${id}/` : `https://codeforces.com/problemset/problem/${id.slice(0, -1)}/${id.slice(-1)}`;
const pName = (src, id, name) => (src === 'cf' ? `CF ${id} — ` : '') + name;

function useTick(on) { const [, f] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => f(x => x + 1), 1000); return () => clearInterval(t); }, [on]); }

/** Pattern chip of a plan problem tuple. */
export const PatternBadge = ({ id }) => <Badge tone="tint"><Bx t={patternName(id)} /></Badge>;

/** Existing mistakes of a problem, each deletable (tombstoned). Renders nothing when there are none. */
export function MistakeList({ problemKey }) {
  const state = useStore(), list = mistakeEntries(state, problemKey);
  if (!list.length) return null;
  return <ul class="mk-list" aria-label="أخطاء سابقة في المسألة">{list.map(m => <li class="mk-item" key={m.id}>
    <span class="mk-text"><b>{causeLabel(m.cause)}</b>{m.note && <span class="mk-note" dir="auto">{m.note}</span>}</span>
    <button type="button" class="icon-btn plain" aria-label={`احذف سبب الخطأ: ${causeLabel(m.cause)}`} onClick={() => act(st => { removeMistake(st, problemKey, m.id); })}><Icon name="trash" size={18} /></button>
  </li>)}</ul>;
}

/** "ليه وقعت؟": cause chips + optional note -> logMistake. `onDone` fires after logging or dismissing. */
export function MistakePicker({ problemKey, onDone }) {
  const [cause, setCause] = useState(null), [note, setNote] = useState('');
  const save = e => { if (!cause) return; act(st => { logMistake(st, problemKey, { cause, note }); }, e.currentTarget); setCause(null); setNote(''); onDone?.(); };
  return <div class="mk-box" role="group" aria-label="ليه وقعت؟">
    <p class="mk-q">ليه وقعت؟</p>
    <div class="mk-chips">{CAUSES.map(c => <button type="button" key={c.id} class="mk-chip" aria-pressed={cause === c.id} onClick={() => setCause(cause === c.id ? null : c.id)}>{c.ar}</button>)}</div>
    {cause && <Field label="ملاحظة (اختياري)"><input dir="auto" maxLength={500} value={note} onInput={e => setNote(e.currentTarget.value)} placeholder="إيه اللي فاتك بالظبط؟" /></Field>}
    <div class="mk-actions"><Button size="sm" icon="check" disabled={!cause} onClick={save}>سجّل السبب</Button>{onDone && <Button size="sm" variant="plain" onClick={onDone}>مش دلوقتي</Button>}</div>
  </div>;
}

/** Mistake block shown under a problem that was just failed / solved with the solution / not accepted. */
function MistakePanel({ problemKey, ask }) {
  const [open, setOpen] = useState(true);
  return <div class="mk-panel">{ask && open && <MistakePicker problemKey={problemKey} onDone={() => setOpen(false)} />}<MistakeList problemKey={problemKey} /></div>;
}

/** The mentor (Chat with the 5-step ladder) in a sheet. `onHintUsed(level)` reports the highest level used. */
function MentorSheet({ day, p, open, onClose, onHintUsed }) {
  const problem = { key: p.key, src: p.src, id: p.id, name: p.name, idea: p.idea, url: pUrl(p.src, p.id) };
  return <Sheet open={open} onClose={onClose} title={`المرشد: ${p.name}`} detents={['full']}>
    <div class="pc-mentor"><Chat mode="chat" persistKey={`rehlti-chat-problem-${p.key}`} problem={problem} onHintUsed={(_, level) => onHintUsed(level)}
      intro="اطلب تلميح بالتدريج. مش هقولك الحل الكامل غير لو أكدت."
      getContext={() => baseContext({ dayNum: day.day })} /></div>
  </Sheet>;
}

export function ProblemCard({ day, p }) {
  const state = useStore();
  const s = state.days[day.day]?.problems?.[p.key] || {};
  const running = s.startedAt && !s.level;
  useTick(running);
  const [mentor, setMentor] = useState(false), [maxHint, setMaxHint] = useState(0), [pick, setPick] = useState(null);
  const [accepted, setAccepted] = useState(false), [aiHelp, setAiHelp] = useState(false);
  const [submission, setSubmission] = useState(''), [complexity, setComplexity] = useState('');
  const elapsed = running ? Date.now() - s.startedAt : 0;
  const pattern = patternOf([p.src, p.id, p.name, p.idea], day);
  const chosen = pick || attemptLevelFromHint(maxHint); // the ladder's max level preselects the result
  const missed = !running && !s.level && s.result && (s.result === 'fail' || s.result === 'solution' || !s.accepted);
  const start = () => {
    setAccepted(false); setAiHelp(false); setSubmission(''); setComplexity(''); setMaxHint(0); setPick(null);
    act(st => startProblem(st, day.day, p));
  };
  const finish = (level, el) => { act(st => { finishProblem(st, day.day, p, level, { accepted, aiHelp: aiHelp || maxHint >= 1, submission, complexity }); }, el); setMaxHint(0); setPick(null); };
  const writeup = async () => {
    const r = await saveWriteup(PLAN.id, day, { title: p.name, url: pUrl(p.src, p.id), pattern: patternName(pattern) });
    toast('✓', r.saved === 'exists' ? 'الحل مكتوب قبل كده' : 'اتضاف قالب الحل للنوتس', r.saved === 'local' ? 'محفوظ على الجهاز لحد ما السيرفر يرجع.' : 'كمّل كتابته في النوتس.');
    setUi({ screen: 'notes', noteDay: day.day });
  };
  const reset = () => { setMaxHint(0); setPick(null); act(st => resetProblem(st, day.day, p.key)); };
  return (
    <Card as="article" class={'pcard' + (s.level ? ' done' : '') + (running ? ' running' : '') + (elapsed > 40 * 60000 ? ' hint-ok' : '')}>
      <div class="p-top"><a class="p-name" href={pUrl(p.src, p.id)} target="_blank" rel="noopener"><Bx t={pName(p.src, p.id, p.name)} /> <span aria-hidden="true">↗</span></a><span class={'src ' + p.src}>{p.src === 'lc' ? 'LeetCode' : 'Codeforces'}</span></div>
      <div class="p-tags"><PatternBadge id={pattern} /></div>
      {p.idea && <p class="p-idea"><Bx t={p.idea} /></p>}
      <div class="p-act">
        {s.level ? <><span class={'lvl ' + LEVELS[s.level].c}>{LEVELS[s.level].i} {LEVELS[s.level].t}{s.minutes ? ' · ' + mins(s.minutes) : ''}</span><span class="spacer" />{p.src === 'lc' && <Button variant="tinted" size="sm" onClick={() => setUi({ screen: 'practice', interview: false, lab: false, code: true, codeSlug: p.id })}>افتح في المحرر</Button>}<Button variant="tinted" size="sm" icon="notes" onClick={writeup}>اكتب الحل</Button><Button variant="plain" size="sm" onClick={reset}>تعديل</Button></>
          : running ? <>
            <span class="p-clock num">{mmss(elapsed)}</span>
            {elapsed > 40 * 60000 && <span class="p-hint-ok"><Bx t={"عدّى 40 دقيقة — مسموح hint"} /></span>}
            <div class="p-attempt-details">
              <label class="check"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.currentTarget.checked)} /><span>وصلت لقبول المنصة (تسجيل ذاتي)</span></label>
              <label class="check"><input type="checkbox" checked={aiHelp} onChange={e => setAiHelp(e.currentTarget.checked)} /><span><Bx t={"استخدمت مساعدة AI"} /></span></label>
              <Field label="رابط الإرسال (اختياري)"><input dir="ltr" type="url" value={submission} onInput={e => setSubmission(e.currentTarget.value)} placeholder="https://leetcode.com/submissions/..." /></Field>
              <Field label="التعقيد (اختياري)"><input dir="auto" value={complexity} onInput={e => setComplexity(e.currentTarget.value)} placeholder="O(n) time · O(1) space" /></Field>
            </div>
            <div class="p-finish" role="group" aria-label="حليتها إزاي؟">
              <span class="faint">سجّل النتيجة{maxHint > 0 && <> · <Bx t={`أعلى تلميح: مستوى ${AR(maxHint)}`} /></>}</span>
              {Object.entries(LEVELS).map(([k, v]) => <Button key={k} variant="tinted" size="sm" class={'lv ' + v.c + (chosen === k ? ' on' : '')} aria-pressed={chosen === k} onClick={() => setPick(k)}>{v.i} {v.t}</Button>)}
              <Button size="sm" icon="check" onClick={e => finish(chosen, e.currentTarget)}>سجّل</Button>
            </div>
            <Button variant="plain" size="sm" onClick={reset}>إلغاء</Button>
            <Button variant="tinted" size="sm" icon="spark" onClick={() => setMentor(true)}>المرشد</Button>
            {p.src === 'lc' && <Button variant="tinted" size="sm" onClick={() => setUi({ screen: 'practice', interview: false, lab: false, code: true, codeSlug: p.id })}>افتح في المحرر</Button>}
          </> : <><Button size="sm" icon="play" onClick={start}>ابدأ</Button>{p.src === 'lc' && <Button variant="tinted" size="sm" onClick={() => setUi({ screen: 'practice', interview: false, lab: false, code: true, codeSlug: p.id })}>افتح في المحرر</Button>}</>}
      </div>
      {running && <MentorSheet day={day} p={p} open={mentor} onClose={() => setMentor(false)} onHintUsed={l => setMaxHint(m => Math.max(m, l))} />}
      {(missed || mistakeEntries(state, p.key).length > 0) && <MistakePanel key={s.attempts?.length || 0} problemKey={p.key} ask={missed} />}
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
      <div class="p-top">{url ? <a class="p-name" href={url} target="_blank" rel="noopener"><Bx t={title} /> ↗</a> : <span class="p-name"><Bx t={title} /></span>}<span class={'lvl ' + was.c}>آخر مرة: {was.t}</span></div>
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
