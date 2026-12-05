// Recall: write each answer from memory, grade yourself, optionally let Gemini grade you;
// plus a 5-question quiz generated from today's pages.
import { useEffect, useState } from 'preact/hooks';
import { useStore, touch } from '../sync/store.js';
import { act } from '../lib/game.js';
import { AR, Bx, Icon } from '../lib/ui.jsx';
import { aiJson, baseContext } from '../ai/api.js';
import { Button, Card, Sheet } from '../ui/index.js';
import { Check, pUrl } from './Problems.jsx';
import { today } from '../game/dates.js';
import { gradeRecall } from '../game/fsrs.js';
import { PLAN } from '../lib/game.js';

const GRADES = { yes: 'فاهم', partly: 'نص نص', no: 'لأ' };
const VERDICT = { good: ['تمام', 'yes'], partial: ['ناقص حاجة', 'partly'], wrong: ['محتاج تراجع', 'no'] };

function Quiz({ day, onClose }) {
  const [qs, setQs] = useState(null), [err, setErr] = useState(null), [ans, setAns] = useState({}), [done, setDone] = useState(false);
  useEffect(() => {
    const pages = (day.readPages || []).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    import('./Viewer.jsx').then(m => m.pagesText(PLAN.pdf, pages)).catch(() => '')
      .then(text => aiJson('quiz', baseContext({ dayNum: day.day, pageText: text })))
      .then(r => setQs(r.questions || []), e => setErr(e.message));
  }, []);
  const score = qs ? qs.filter((q, i) => ans[i] === q.answer).length : 0;
  const finish = e => { setDone(true); act(st => { const d = st.days[day.day] ||= {}; d.quiz = { score, total: qs.length, at: today() }; touch(d); }, e.currentTarget); };
  return (
    <Sheet open onClose={onClose} title="كويز" detents={['full']}>
      <div class="quiz">
        {!qs && !err && <p class="muted">المرشد بيكتب أسئلة من صفحات النهارده…</p>}
        {err && <p class="chat-err">{err}</p>}
        {qs && qs.map((q, i) => (
          <fieldset class="qz" key={i}>
            <legend><Bx t={`${i + 1}. ${q.q}`} /></legend>
            {q.choices.map((c, j) => {
              const cls = done ? (j === q.answer ? ' right' : ans[i] === j ? ' wrong' : '') : (ans[i] === j ? ' picked' : '');
              return <button key={j} class={'qz-opt' + cls} disabled={done} aria-pressed={ans[i] === j} onClick={() => setAns({ ...ans, [i]: j })}><Bx t={c} /></button>;
            })}
            {done && q.why && <p class="qz-why"><Bx t={q.why} /></p>}
          </fieldset>
        ))}
        {qs && !done && <Button size="lg" block disabled={Object.keys(ans).length < qs.length} onClick={finish}>صحّح</Button>}
        {done && <p class="qz-score display">{AR(score)} / {AR(qs.length)}</p>}
      </div>
    </Sheet>
  );
}

export function RecallStep({ day }) {
  const state = useStore();
  const s = state.days[day.day] || {};
  const [quiz, setQuiz] = useState(false), [grading, setGrading] = useState(false), [err, setErr] = useState(null);
  const setText = (i, v) => act(st => { const d = st.days[day.day] ||= {}; d.recall ||= {}; (d.recall[i] ||= {}).text = v; touch(d); });
  const setGrade = (i, g, el) => act(st => { gradeRecall(st, day.day, i, st.days[day.day]?.recall?.[i]?.grade === g ? null : g, { date: today() }); }, el); // FSRS schedules the next review
  async function aiGrade() {
    setGrading(true); setErr(null);
    try {
      const questions = day.recall || [], answers = questions.map((_, i) => s.recall?.[i]?.text || '');
      const r = await aiJson('grade', baseContext({ dayNum: day.day, questions, answers }));
      act(st => { const d = st.days[day.day] ||= {}; d.recall ||= {}; for (const it of r.items || []) { const x = (d.recall[it.index] ||= {}); x.ai = { verdict: it.verdict, feedback: it.feedback }; if (!x.grade && VERDICT[it.verdict]) gradeRecall(st, day.day, it.index, VERDICT[it.verdict][1], { date: today() }); } touch(d); });
    } catch (e) { setErr(e.message); }
    setGrading(false);
  }
  const answered = (day.recall || []).filter((_, i) => (s.recall?.[i]?.text || '').trim().length > 3).length;
  return (
    <div class="recall">
      {day.read && <Card class="quiz-cta"><div><b>اختبرني في صفحات النهارده</b><p class="faint">5 أسئلة اختيار من متعدد يكتبها المرشد من نفس الصفحات. {s.quiz ? `آخر مرة: ${AR(s.quiz.score)}/${AR(s.quiz.total)}` : ''}</p></div><Button variant="tinted" icon="spark" onClick={() => setQuiz(true)}>ابدأ الكويز</Button></Card>}
      {(day.recall || []).map((q, i) => {
        const r = s.recall?.[i] || {};
        return (
          <Card as="article" class={'qcard' + (r.grade ? ' g-' + r.grade : '')} key={i}>
            <h3><span class="q-n">{AR(i + 1)}</span><Bx t={q} /></h3>
            <textarea rows={3} dir="auto" placeholder="اكتب إجابتك من دماغك، من غير ما ترجع للكتاب…" value={r.text || ''} onInput={e => setText(i, e.currentTarget.value)} />
            {r.ai && <div class={'ai-fb ' + r.ai.verdict}><Icon name="mentor" size={15} /><span><b>{VERDICT[r.ai.verdict]?.[0]}</b> — <Bx t={r.ai.feedback} /></span></div>}
            <div class="row grades"><span class="faint">قيّم نفسك</span>{Object.entries(GRADES).map(([k, v]) => <Button key={k} size="sm" variant={r.grade === k ? 'filled' : 'tinted'} class={'grade ' + k + (r.grade === k ? ' on' : '')} aria-pressed={r.grade === k} onClick={e => setGrade(i, k, e.currentTarget)}>{v}</Button>)}</div>
          </Card>
        );
      })}
      {(day.recall || []).length > 0 && <div class="row"><Button variant="tinted" icon="mentor" disabled={grading || !answered} onClick={aiGrade}>{grading ? 'المرشد بيقرا…' : 'المرشد يصحّحلي'}</Button>{err && <span class="chat-err">{err}</span>}</div>}
      {day.kind === 'lesson' && <Card class="session-close"><b>اقفل الجلسة</b><p class="faint">سجّل دليل التطبيق في نوتسك، واكتب أصعب نقطة وأول خطوة للجلسة الجاية.</p><Check day={day} id="close">وثّقت الدليل والخطوة الجاية</Check></Card>}
      {day.spaced && <Check day={day} id="sp">🔁 مسألة قديمة من غير ما تبص: <a href={pUrl(day.spaced[0], day.spaced[1])} target="_blank" rel="noopener"><Bx t={day.spaced[2]} /> ↗</a></Check>}
      {(day.checklist || []).length > 0 && <><h3 class="sec">✅ Checkpoint</h3>{day.checklist.map((t, i) => <Check key={i} day={day} id={'ck' + i}><Bx t={t} /></Check>)}</>}
      {quiz && <Quiz day={day} onClose={() => setQuiz(false)} />}
    </div>
  );
}
