// تمرّن extras: weakest patterns (+ detail), the 8-question pattern drill and the weekly review (mix + summary).
import { useState } from 'preact/hooks';
import { useStore } from '../sync/store.js';
import { act, PLAN } from '../lib/game.js';
import { today } from '../game/dates.js';
import { AR, Bx, mins } from '../lib/ui.jsx';
import { problemSummary } from '../game/practice.js';
import { patternName, planProblems } from '../game/patterns.js';
import { patternStats, weakestPatterns } from '../game/patternStats.js';
import { patternDrill, weeklyMix, weeklySummary, weekStartOf } from '../game/weekly.js';
import { pKey } from '../game/plan.js';
import { finishProblem } from '../game/views.js';
import { mistakeEntries } from '../game/mistakes.js';
import { Card, Button, ListSection, ListRow, Badge, EmptyState } from '../ui/index.js';
import { LEVELS, pUrl, PatternBadge, MistakePicker, MistakeList } from '../study/Problems.jsx';

const pct = x => Math.round(x * 100);
const probLabel = p => (p.src === 'cf' ? `CF ${p.id} — ` : '') + p.name;
const DRILL_N = 8;

/* ---------- weakest patterns ---------- */
export function WeakSection({ onOpen }) {
  const state = useStore(), weak = weakestPatterns(patternStats(state, PLAN), 3);
  if (!weak.length) return <ListSection header="نقاط ضعفك" footer="بنحدد نقاط ضعفك من محاولاتك وأخطائك. سجّل كام مسألة وهتظهر هنا.">
    <li class="row"><EmptyState icon="spark" title="لسه مفيش بيانات كفاية" text="حل كام مسألة وسجّل نتيجتها." /></li>
  </ListSection>;
  return <ListSection header="نقاط ضعفك" footer="الشريط الأطول = نمط محتاج تدريب أكتر. اضغط لتفاصيله.">
    {weak.map(w => {
      const v = pct(w.weakness);
      return <ListRow key={w.id} icon="target" tone={v >= 60 ? 'orange' : 'plain'} aria-label={`${patternName(w.id)}، مستوى الضعف ${v}%، افتح التفاصيل`}
        title={patternName(w.id)} chevron onClick={() => onOpen(w.id)} value={<span class="num">{AR(v)}%</span>}
        subtitle={<span class="pz-weak-sub"><span class="pz-bar" role="img" aria-label={`مستوى الضعف ${v}%`}><i class={v >= 60 ? 'hi' : ''} style={{ width: Math.max(6, v) + '%' }} /></span><span class="num">{AR(w.attempted)}/{AR(w.total)}</span></span>} />;
    })}
  </ListSection>;
}

export function PatternDetail({ id }) {
  const state = useStore(), s = patternStats(state, PLAN)[id];
  const done = new Map(problemSummary(state).map(p => [p.key, p]));
  const list = planProblems(PLAN).filter(p => p.pattern === id);
  return <>
    <h3 class="pz-detail-title"><Bx t={patternName(id)} /></h3>
    <ListSection header="إحصائيات">
      <ListRow title="جرّبت" value={<span class="num">{AR(s.attempted)} / {AR(s.total)}</span>} />
      <ListRow title="اتحلت" value={<span class="num">{AR(s.solved)}</span>} />
      <ListRow title="اتحلت لوحدك" value={<span class="num">{AR(s.solvedSolo)}</span>} />
      <ListRow title="محاولات بتلميح أو حل" value={<span class="num">{AR(pct(s.hintRate))}%</span>} />
      <ListRow title="أخطاء مسجلة" value={<span class="num">{AR(s.mistakes)}</span>} />
    </ListSection>
    {list.length ? <ListSection header="مسائل النمط">
      {list.map(p => { const d = done.get(p.key);
        return <ListRow key={p.key} href={pUrl(p.src, p.id)} icon={d?.solved ? 'check' : 'practice'} tone={d?.solved ? 'green' : 'plain'}
          title={probLabel(p)} subtitle={d ? (d.independent ? 'اتحلت لوحدك' : d.solved ? 'اتحلت' : 'جرّبتها ولسه') : 'لسه ما جرّبتهاش'}
          value={mistakeEntries(state, p.key).length ? <Badge tone="red">{AR(mistakeEntries(state, p.key).length)} خطأ</Badge> : null} />; })}
    </ListSection> : <EmptyState icon="practice" title="مفيش مسائل في الخطة لنمط ده" />}
  </>;
}

/* ---------- pattern drill ---------- */
export function DrillBody({ onClose }) {
  const state = useStore();
  const [qs, setQs] = useState(() => patternDrill(PLAN, state, DRILL_N, Date.now()));
  const [i, setI] = useState(0), [picked, setPicked] = useState(null), [answers, setAnswers] = useState([]);
  const restart = () => { setQs(patternDrill(PLAN, state, DRILL_N, Date.now())); setI(0); setPicked(null); setAnswers([]); };
  if (!qs.length) return <EmptyState icon="practice" title="مفيش أسئلة لسه" text="خلّص كام درس فيه مسائل وارجع للتمرين." action={<Button variant="tinted" onClick={onClose}>تمام</Button>} />;
  if (i >= qs.length) {
    const score = answers.filter(a => a.ok).length, missed = answers.filter(a => !a.ok);
    return <div class="pz-drill" data-testid="drill-result">
      <Card class="pz-score"><p class="pz-kicker">نتيجتك</p><p class="pz-big num" data-testid="drill-score">{AR(score)}<small>/{AR(qs.length)}</small></p>
        <p class="pz-sub">{score === qs.length ? 'ممتاز! عرفت كل الأنماط.' : score >= qs.length / 2 ? 'كويس، راجع الأنماط اللي غلطت فيها.' : 'محتاج تراجع الأنماط دي بتركيز أكتر.'}</p></Card>
      {missed.length > 0 && <ListSection header="اللي غلطت فيه">{missed.map(a => <ListRow key={a.q.key} href={pUrl(a.q.problem.src, a.q.problem.id)} title={probLabel(a.q.problem)} subtitle={`الصح: ${patternName(a.q.answer)}`} />)}</ListSection>}
      <div class="pz-actions"><Button variant="tinted" onClick={restart}>تمرين تاني</Button><Button onClick={onClose}>تمام</Button></div>
    </div>;
  }
  const q = qs[i], answered = picked != null, ok = picked === q.answer;
  const pick = id => { if (answered) return; setPicked(id); setAnswers(a => [...a, { q, ok: id === q.answer }]); };
  const next = () => { setI(i + 1); setPicked(null); };
  return <div class="pz-drill" data-testid="drill">
    <p class="pz-sub" aria-live="polite">سؤال <span class="num">{AR(i + 1)}</span> من <span class="num">{AR(qs.length)}</span></p>
    <div class="pz-meter" role="progressbar" aria-label="تقدم التمرين" aria-valuemin="0" aria-valuemax={qs.length} aria-valuenow={i}><i style={{ width: pct(i / qs.length) + '%' }} /></div>
    <Card class="pz-q"><p class="pz-kicker">المسألة دي بتتحل بأنهي نمط؟</p><h3 class="pz-h"><Bx t={probLabel(q.problem)} /></h3></Card>
    <div class="pz-choices" role="group" aria-label="اختار النمط">
      {q.options.map(id => <button type="button" key={id} class={'pz-choice' + (answered ? (id === q.answer ? ' right' : id === picked ? ' wrong' : '') : '')} aria-pressed={picked === id} aria-disabled={answered || undefined} onClick={() => pick(id)}><Bx t={patternName(id)} /></button>)}
    </div>
    <p class={'pz-feedback ' + (answered ? (ok ? 'ok' : 'bad') : '')} role="status">{answered ? (ok ? '✓ صح!' : <>✗ غلط — الصح: <Bx t={patternName(q.answer)} /></>) : ''}</p>
    {answered && <Button size="lg" block onClick={next}>{i + 1 >= qs.length ? 'شوف النتيجة' : 'السؤال اللي بعده'}</Button>}
  </div>;
}

/* ---------- weekly review ---------- */
function WeeklyRow({ p }) {
  const state = useStore(), key = pKey(p.src, p.id);
  const a = (state.days[p.day]?.problems?.[key]?.attempts || []).filter(x => !x.deleted).at(-1);
  const marked = a && a.at === today() ? a : null;
  const mark = (level, el) => act(st => {
    const d = (st.days[p.day] ||= { items: {}, read: {}, problems: {}, recall: {}, u: 0 });
    (d.problems ||= {})[key] ||= {};
    finishProblem(st, p.day, { src: p.src, id: p.id, name: p.name, key }, level, { accepted: level === 'solo' || level === 'hint' });
  }, el);
  const missed = marked && (marked.result === 'fail' || marked.result === 'solution' || !marked.accepted);
  return <li class="pz-review">
    <div class="pz-review-top">
      <a class="pz-name" href={pUrl(p.src, p.id)} target="_blank" rel="noopener noreferrer"><Bx t={probLabel(p)} /> ↗</a>
      {p.due && <Badge tone="orange">مستحقة</Badge>}
    </div>
    <div class="p-tags"><PatternBadge id={p.pattern} /></div>
    {marked ? <>
      <p class="pz-sub">{LEVELS[marked.result]?.i} اتسجّلت: {LEVELS[marked.result]?.t || marked.result}</p>
      {missed ? <MistakePicker key={marked.id} problemKey={p.key} /> : null}
      <MistakeList problemKey={p.key} />
    </> : <div class="pz-answers" role="group" aria-label={`نتيجة ${p.name}`}>
      {Object.entries(LEVELS).map(([k, v]) => <Button key={k} variant="tinted" size="sm" class={'lv ' + v.c} onClick={e => mark(k, e.currentTarget)}>{v.i} {v.t}</Button>)}
    </div>}
  </li>;
}

function WeeklySummary({ sum }) {
  return <Card class="pz-weekly" data-testid="weekly-summary" aria-label="ملخص الأسبوع">
    <dl class="pz-wk-grid">
      <div><dt>اتحلّت</dt><dd class="num">{AR(sum.solved)}</dd></div>
      <div><dt>الوقت</dt><dd class="num">{mins(sum.minutes)}</dd></div>
      <div><dt>أيام متتالية</dt><dd class="num">{AR(sum.streak)}</dd></div>
      <div><dt>مراجعات</dt><dd class="num">{AR(sum.dueCount)}</dd></div>
    </dl>
    {sum.weakPatterns.length > 0 ? <>
      <p class="pz-kicker">أضعف أنماطك</p>
      <div class="p-tags">{sum.weakPatterns.map(id => <PatternBadge key={id} id={id} />)}</div>
      {sum.focus.length > 0 && <p class="pz-sub">ركّز الأسبوع الجاي على: {sum.focus.map((f, i) => <span key={f.pattern}>{i ? '، ' : ''}<Bx t={f.ar} /></span>)}.</p>}
    </> : <p class="pz-sub">لسه مفيش نقاط ضعف واضحة. كمّل تدريب وهنحددها لك.</p>}
  </Card>;
}

export function WeeklyBody() {
  const state = useStore();
  const [mix] = useState(() => weeklyMix(state, PLAN)); // frozen on open so marking doesn't reshuffle the list
  const sum = weeklySummary(state, PLAN, weekStartOf(today()), Date.now());
  return <>
    <WeeklySummary sum={sum} />
    {mix.length ? <section class="list-section"><h2 class="list-header">مسائل الأسبوع ({AR(mix.length)})</h2>
      <p class="pz-sub pz-pad">مزيج من أنماط مختلفة، الأضعف والمستحق أولاً. افتح المسألة على LeetCode وسجّل نتيجتها.</p>
      <ul class="list">{mix.map(p => <WeeklyRow key={p.key} p={p} />)}</ul></section>
      : <EmptyState icon="practice" title="مفيش مسائل للأسبوع ده" text="خلّص كام درس فيه مسائل وهتظهر هنا." />}
  </>;
}
