// Recall: write each answer from memory, grade yourself, optionally let Gemini grade you;
// plus a 5-question quiz generated from today's pages.
import { useEffect, useState } from 'preact/hooks';
import { useStore, touch } from '../sync/store.js';
import { act } from '../lib/game.js';
import { AR, Bx, Icon } from '../lib/ui.jsx';
import { aiJson, baseContext } from '../ai/api.js';
import { Check, pUrl } from './Problems.jsx';
import { today } from '../game/dates.js';
import { pagesText } from './Viewer.jsx';
import { PLAN } from '../lib/game.js';

const GRADES = { yes: 'فاهم', partly: 'نص نص', no: 'لأ' };
const VERDICT = { good: ['تمام', 'yes'], partial: ['ناقص حاجة', 'partly'], wrong: ['محتاج تراجع', 'no'] };

function Quiz({ day, onClose }) {
  const [qs, setQs] = useState(null), [err, setErr] = useState(null), [ans, setAns] = useState({}), [done, setDone] = useState(false);
  useEffect(() => {
    const pages = (day.readPages || []).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    pagesText(PLAN.pdf, pages).catch(() => '')
      .then(text => aiJson('quiz', baseContext({ dayNum: day.day, pageText: text })))
      .then(r => setQs(r.questions || []), e => setErr(e.message));
  }, []);
  const score = qs ? qs.filter((q, i) => ans[i] === q.answer).length : 0;
  const finish = e => { setDone(true); act(st => { const d = st.days[day.day] ||= {}; d.quiz = { score, total: qs.length, at: today() }; touch(d); }, e.currentTarget); };
  return (
    <div class="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="card quiz" role="dialog" aria-modal="true" aria-label="كويز">
        <div class="row"><h2 class="display">اختبرني</h2><span class="spacer" /><button class="btn ghost icon" onClick={onClose} aria-label="اقفل"><Icon name="close" /></button></div>
        {!qs && !err && <p class="muted">المرشد بيكتب أسئلة من صفحات النهارده…</p>}
        {err && <p class="chat-err">{err}</p>}
        {qs && qs.map((q, i) => (
          <fieldset class="qz" key={i}>
            <legend><Bx t={`${i + 1}. ${q.q}`} /></legend>
            {q.choices.map((c, j) => {
              const cls = done ? (j === q.answer ? ' right' : ans[i] === j ? ' wrong' : '') : (ans[i] === j ? ' picked' : '');
              return <button key={j} class={'qz-opt' + cls} disabled={done} onClick={() => setAns({ ...ans, [i]: j })}><Bx t={c} /></button>;
            })}
            {done && q.why && <p class="qz-why"><Bx t={q.why} /></p>}
          </fieldset>
        ))}
        {qs && !done && <button class="btn seal lg wide" disabled={Object.keys(ans).length < qs.length} onClick={finish}>صحّح</button>}
        {done && <p class="qz-score display">{AR(score)} / {AR(qs.length)}</p>}
      </div>
    </div>
  );
}

export function RecallStep({ day }) {
  const state = useStore();
  const s = state.days[day.day] || {};
  const [quiz, setQuiz] = useState(false), [grading, setGrading] = useState(false), [err, setErr] = useState(null);
  const setText = (i, v) => act(st => { const d = st.days[day.day] ||= {}; d.recall ||= {}; (d.recall[i] ||= {}).text = v; touch(d); });
  const setGrade = (i, g, el) => act(st => { const d = st.days[day.day] ||= {}; d.recall ||= {}; const r = (d.recall[i] ||= {}); r.grade = r.grade === g ? null : g; touch(d); }, el);
  async function aiGrade() {
    setGrading(true); setErr(null);
    try {
      const questions = day.recall || [], answers = questions.map((_, i) => s.recall?.[i]?.text || '');
      const r = await aiJson('grade', baseContext({ dayNum: day.day, questions, answers }));
      act(st => { const d = st.days[day.day] ||= {}; d.recall ||= {}; for (const it of r.items || []) { const x = (d.recall[it.index] ||= {}); x.ai = { verdict: it.verdict, feedback: it.feedback }; if (!x.grade && VERDICT[it.verdict]) x.grade = VERDICT[it.verdict][1]; } touch(d); });
    } catch (e) { setErr(e.message); }
    setGrading(false);
  }
  const answered = (day.recall || []).filter((_, i) => (s.recall?.[i]?.text || '').trim().length > 3).length;
  return (
    <div class="recall">
      {day.read && <div class="quiz-cta card flat"><div><b>اختبرني في صفحات النهارده</b><p class="faint">٥ أسئلة اختيار من متعدد يكتبها المرشد من نفس الصفحات. {s.quiz ? `آخر مرة: ${AR(s.quiz.score)}/${AR(s.quiz.total)}` : ''}</p></div><button class="btn" onClick={() => setQuiz(true)}><Icon name="spark" size={16} />ابدأ الكويز</button></div>}
      {(day.recall || []).map((q, i) => {
        const r = s.recall?.[i] || {};
        return (
          <article class={'qcard' + (r.grade ? ' g-' + r.grade : '')} key={i}>
            <h3><span class="q-n">{AR(i + 1)}</span><Bx t={q} /></h3>
            <textarea rows={3} dir="auto" placeholder="اكتب إجابتك من دماغك، من غير ما ترجع للكتاب…" value={r.text || ''} onInput={e => setText(i, e.currentTarget.value)} />
            {r.ai && <div class={'ai-fb ' + r.ai.verdict}><Icon name="mentor" size={15} /><span><b>{VERDICT[r.ai.verdict]?.[0]}</b> — <Bx t={r.ai.feedback} /></span></div>}
            <div class="row grades"><span class="faint">قيّم نفسك</span>{Object.entries(GRADES).map(([k, v]) => <button key={k} class={'btn sm grade ' + k + (r.grade === k ? ' on' : '')} onClick={e => setGrade(i, k, e.currentTarget)}>{v}</button>)}</div>
          </article>
        );
      })}
      {(day.recall || []).length > 0 && <div class="row"><button class="btn" disabled={grading || !answered} onClick={aiGrade}><Icon name="mentor" size={16} />{grading ? 'المرشد بيقرا…' : 'المرشد يصحّحلي'}</button>{err && <span class="chat-err">{err}</span>}</div>}
      {day.spaced && <Check day={day} id="sp">🔁 مسألة قديمة من غير ما تبص: <a href={pUrl(day.spaced[0], day.spaced[1])} target="_blank" rel="noopener"><bdi dir="ltr">{day.spaced[2]}</bdi> ↗</a></Check>}
      {(day.checklist || []).length > 0 && <><h3 class="sec">✅ Checkpoint</h3>{day.checklist.map((t, i) => <Check key={i} day={day} id={'ck' + i}><Bx t={t} /></Check>)}</>}
      {quiz && <Quiz day={day} onClose={() => setQuiz(false)} />}
    </div>
  );
}
