// Back-of-envelope estimation drill: pick a kind (or mixed), answer 5 seeded questions as free text, get exact / close / off
// feedback with the reference steps, then a final score. Opened from the Lab, its section, and the sys.xu.estimation lesson.
import { useMemo, useState } from 'preact/hooks';
import { generate, grade, parseNumber, KINDS } from './gen.js';
import { Bx, Badge, Button, SegmentedControl } from '../../ui/index.js';
import { Field } from '../../ui/extra.jsx';
import { AR } from '../../lib/ui.jsx';
import '../../ui/estimate.css';

export const KIND_LABEL = { mixed: 'مختلط', qps: 'QPS', storage: 'تخزين', bandwidth: 'Bandwidth', cacheMem: 'ذاكرة الكاش', servers: 'سيرفرات' };
export const COUNT = 5;
const POINTS = { exact: 2, close: 1, off: 0 }, GRADE = { exact: ['دقيق', 'green'], close: ['قريب', 'orange'], off: ['بعيد', 'red'] };
const GRADE_HELP = { exact: 'جوّه ضعفين من الإجابة المرجعية.', close: 'في نفس رتبة الحجم تقريبًا (أقل من 10 أضعاف).', off: 'بعيد بأكتر من 10 أضعاف: راجع الخطوات.' };

/** Human-readable decimal number: 1,234 -> "1.23K", with an optional unit. */
export function human(n, unit = '') {
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n), [d, s] = abs >= 1e15 ? [1e15, 'P'] : abs >= 1e12 ? [1e12, 'T'] : abs >= 1e9 ? [1e9, 'B'] : abs >= 1e6 ? [1e6, 'M'] : abs >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${+(n / d).toPrecision(3)}${s}${unit ? ' ' + unit : ''}`;
}
const full = n => Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '';

/** The 5 questions of a session. Mixed cycles through every kind from a seeded offset so each session differs. */
export function buildSession(seed, kind) {
  const off = Math.abs([...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % KINDS.length;
  return Array.from({ length: COUNT }, (_, i) => generate(`${seed}:${i}`, kind === 'mixed' ? KINDS[(off + i) % KINDS.length] : kind));
}
export const scoreOf = results => results.reduce((s, r) => s + POINTS[r.grade], 0);

export function Estimate({ onExit }) {
  const [kind, setKind] = useState('mixed'), [run, setRun] = useState(null); // run: { seed, qs, i, results, raw, shown }
  const start = () => { const seed = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); setRun({ seed, qs: buildSession(seed, kind), i: 0, results: [], raw: '', shown: false }); };

  if (!run) return <div class="est" data-testid="est-pick">
    <p class="pz-sub">{AR(COUNT)} أسئلة تقدير سريعة بأرقام مختلفة كل مرة. اكتب إجابتك كنص حر، زي <Bx t="2M" /> أو <Bx t="3e6" /> أو <Bx t="500k" /> أو <Bx t="2TB" />.</p>
    <Field label="نوع الأسئلة"><div class="est-kinds" role="radiogroup" aria-label="نوع الأسئلة">
      {['mixed', ...KINDS].map(k => <button type="button" key={k} role="radio" aria-checked={kind === k} class={'est-kind' + (kind === k ? ' on' : '')} data-testid={'est-kind-' + k} onClick={() => setKind(k)}><Bx t={KIND_LABEL[k]} /></button>)}</div></Field>
    <Button size="lg" block icon="play" onClick={start} data-testid="est-start">ابدأ التمرين</Button>
    {onExit && <Button variant="plain" block onClick={onExit}>رجوع</Button>}
  </div>;

  const done = run.i >= COUNT, q = run.qs[run.i];
  if (done) {
    const score = scoreOf(run.results), max = COUNT * 2;
    return <div class="est" data-testid="est-final">
      <div class="est-score"><span class="est-score-n num" data-testid="est-score">{AR(score)}<small>/{AR(max)}</small></span>
        <div><h3 class="iv-h">{score >= 8 ? 'ممتاز، إحساسك بالأرقام قوي.' : score >= 5 ? 'كويس، كمّل تمرّن على الرتب.' : 'محتاج تمرّن أكتر على الأرقام المرجعية.'}</h3>
          <p class="pz-sub">دقيق = نقطتين، قريب = نقطة، بعيد = صفر.</p></div></div>
      <ol class="est-list">{run.results.map((r, k) => <li key={k} data-testid="est-row"><Badge tone={GRADE[r.grade][1]}>{GRADE[r.grade][0]}</Badge>
        <span class="est-li-t"><Bx t={`${KIND_LABEL[run.qs[k].kind]}: إجابتك ${human(r.value)} · المرجع ${human(run.qs[k].answer)}`} /></span></li>)}</ol>
      <Button size="lg" block onClick={start} data-testid="est-again">تمرين جديد</Button>
      <Button variant="tinted" block onClick={() => setRun(null)}>غيّر النوع</Button>
      {onExit && <Button variant="plain" block onClick={onExit}>خلصت</Button>}
    </div>;
  }

  const parsed = parseNumber(run.raw), ok = Number.isFinite(parsed) && parsed > 0;
  const check = e => { e?.preventDefault(); if (!ok || run.shown) return; setRun({ ...run, results: [...run.results, { raw: run.raw, value: parsed, grade: grade(q.answer, parsed) }], shown: true }); };
  const next = () => setRun({ ...run, i: run.i + 1, raw: '', shown: false });
  const g = run.shown ? run.results[run.i] : null;
  return <form class="est" onSubmit={check} data-testid="est-q">
    <div class="est-head"><Badge tone="tint"><Bx t={KIND_LABEL[q.kind]} /></Badge><span class="est-n" data-testid="est-n">سؤال <b class="num">{AR(run.i + 1)}</b> من <b class="num">{AR(COUNT)}</b></span></div>
    <p class="est-prompt" data-testid="est-prompt"><Bx t={q.prompt} /></p>
    <Field label="إجابتك" hint={<>الوحدة: <Bx t={q.unit} />. اكتب رقم أو اختصار.</>}>
      <input dir="ltr" class="fld-input est-input" inputMode="text" autocomplete="off" autocapitalize="off" spellcheck={false} value={run.raw} disabled={run.shown} data-testid="est-input" placeholder="e.g. 2M" onInput={e => setRun({ ...run, raw: e.currentTarget.value })} /></Field>
    {!run.shown && run.raw.trim() && <p class={'est-parsed' + (ok ? '' : ' bad')} role="status" data-testid="est-parsed">{ok ? <>فهمتها: <b class="num" dir="ltr">{full(parsed)}</b> <Bx t={q.unit} /></> : 'مش قادر أفهم الرقم. جرّب 2M أو 3e6 أو 500k.'}</p>}
    {!run.shown && <Button type="submit" size="lg" block disabled={!ok} data-testid="est-check">تحقّق</Button>}
    {g && <div class={'est-fb ' + g.grade} role="status" data-testid="est-feedback" data-grade={g.grade}>
      <p class="est-fb-h"><Badge tone={GRADE[g.grade][1]}>{GRADE[g.grade][0]}</Badge> <span>{GRADE_HELP[g.grade]}</span></p>
      <p class="est-ans">إجابتك: <b class="num" dir="ltr">{human(g.value)}</b> · المرجع: <b class="num" dir="ltr" data-testid="est-ref">{human(q.answer)}</b> <Bx t={q.unit} /></p>
      <h4>الحل خطوة بخطوة</h4><ol class="est-steps">{q.steps.map((s, k) => <li key={k}><Bx t={s} /></li>)}</ol>
      <Button size="lg" block onClick={next} data-testid="est-next">{run.i + 1 >= COUNT ? 'شوف النتيجة' : 'السؤال التالي'}</Button></div>}
  </form>;
}

/** Lesson widget (registry id `estimation`): the drill inside the same card chrome as the other lab widgets. */
export function EstimationPanel() {
  return <section class="wgt wgt-estimation" aria-label="تمرين التقدير" data-widget="estimation"><h3 class="wgt-title">تمرين: تقدير سريع بالأرقام</h3><Estimate /></section>;
}
