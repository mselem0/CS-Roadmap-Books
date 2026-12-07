// End-of-mock design review: AI critique merged with the local rules, the design simulated at a target QPS, then "اكسر تصميمي".
// Offline or any AI failure leaves just the local critique. Everything the learner produces is handed to onPersist for saving with the mock.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Canvas } from './Canvas.jsx';
import { checkDesign } from './rules.js';
import { mergeIssues, toHighlights, runAtQps, pickChaos, nodeName, KIND_AR } from './review.js';
import { critiqueDesign } from '../../ai/api.js';
import { Bx, Badge, Button } from '../../ui/index.js';
import { Field } from '../../ui/extra.jsx';
import { AR } from '../../lib/ui.jsx';

const pct = v => Math.round((v || 0) * 100);
const Tile = ({ label, children, tone }) => <div class={'lab-tile' + (tone ? ' ' + tone : '')}><dt>{label}</dt><dd>{children}</dd></div>;

function Tiles({ g, m, tid }) {
  const bn = m.bottleneck ? nodeName(g, m.bottleneck) : null;
  return <dl class="lab-metrics iv-tiles" data-testid={tid}>
    <Tile label="p99" tone={m.p99 > 500 ? 'bad' : m.p99 > 200 ? 'warn' : ''}><span class="num" data-testid={tid + '-p99'}>{AR(Math.round(m.p99))}</span> <small>ms</small></Tile>
    <Tile label="الأخطاء" tone={m.errorRate > 0.05 ? 'bad' : m.errorRate > 0.01 ? 'warn' : ''}><span class="num" data-testid={tid + '-err'}>{AR(pct(m.errorRate))}%</span></Tile>
    <Tile label="عنق الزجاجة"><span data-testid={tid + '-bn'}>{bn ? <Bx t={bn} /> : 'مفيش'}</span></Tile>
    <Tile label="الإنتاجية"><span class="num">{AR(Math.round(m.throughput))}</span> <small>/s</small></Tile>
  </dl>;
}

export function DesignReview({ graph, question, transcript, onAsk, onPersist }) {
  const [qps, setQps] = useState(10000), [ai, setAi] = useState({ status: 'loading' });
  const [chaos, setChaos] = useState(null), [answer, setAnswer] = useState(''), [saved, setSaved] = useState(false), [reply, setReply] = useState(null);
  const persist = useRef(onPersist); persist.current = onPersist;

  useEffect(() => {
    let live = true;
    critiqueDesign({ question, transcript, graph, targetQps: 10000 }).then(out => {
      if (!live) return;
      const c = { issues: Array.isArray(out?.issues) ? out.issues : [], strengths: Array.isArray(out?.strengths) ? out.strengths : [], followups: Array.isArray(out?.followups) ? out.followups : [] };
      setAi({ status: 'ok', ...c }); persist.current?.({ critique: { strengths: c.strengths.slice(0, 6), followups: c.followups.slice(0, 6) } });
    }).catch(() => live && setAi({ status: 'offline' }));
    return () => { live = false; };
  }, []);

  const run = useMemo(() => runAtQps(graph, qps), [graph, qps]);
  const issues = useMemo(() => mergeIssues(graph, checkDesign(run.graph, run.metrics), ai.status === 'ok' ? ai.issues : []), [run, ai]);
  const hl = useMemo(() => toHighlights(issues), [issues]);
  const hit = useMemo(() => (chaos ? runAtQps(graph, qps, chaos.chaos) : null), [chaos, graph, qps]);

  const breakIt = () => { setChaos(pickChaos(graph, Math.random())); setAnswer(''); setSaved(false); setReply(null); };
  const submit = async ask => {
    const t = answer.trim(); if (!t) return;
    setSaved(true); persist.current?.({ chaos: { ar: chaos.ar, answer: t } });
    if (ask && onAsk) {
      setReply({ status: 'busy' });
      try { setReply({ status: 'ok', text: await onAsk(`Chaos test: ${chaos.en}. My response: ${t}`) }); } catch { setReply({ status: 'fail' }); }
    }
  };

  return <section class="iv-review" aria-label="مراجعة التصميم" data-testid="design-review">
    <h3 class="iv-h">مراجعة تصميمك</h3>
    <div class="lab-stage iv-stage"><Canvas graph={graph} readOnly metrics={run.metrics} highlights={hl} killed={chaos?.chaos.kill || []} label="رسمة التصميم" fitKey="review" /></div>

    <div class="iv-block" data-testid="review-issues">
      <h4>الملاحظات {ai.status === 'loading' && <span class="iv-spin sm" aria-hidden="true" />}</h4>
      {ai.status === 'offline' && <p class="pz-sub" data-testid="review-offline">مقدرتش أوصل للمراجعة الذكية، دي ملاحظات الفحص المحلي بس.</p>}
      {issues.length ? <ul class="iv-issues">{issues.map((i, k) => <li key={k} data-testid="review-issue"><Badge tone={i.kind === 'consistency' ? 'orange' : 'red'}>{KIND_AR[i.kind]}</Badge>
        <p>{i.nodeId && <b><Bx t={nodeName(graph, i.nodeId)} />: </b>}<Bx t={i.ar} /></p></li>)}</ul>
        : <p class="pz-sub">مفيش ملاحظات واضحة على الرسمة دي.</p>}
    </div>
    {ai.strengths?.length > 0 && <div class="iv-block good" data-testid="review-strengths"><h4>نقاط القوة</h4><ul>{ai.strengths.map((x, i) => <li key={i}><Bx t={x} /></li>)}</ul></div>}
    {ai.followups?.length > 0 && <div class="iv-block" data-testid="review-followups"><h4>أسئلة متابعة</h4><ul>{ai.followups.map((x, i) => <li key={i}><Bx t={x} /></li>)}</ul></div>}

    <div class="iv-block" data-testid="review-sim">
      <h4>تشغيل التصميم</h4>
      <label class="wgt-slider"><span>الحمل المستهدف <b class="num" data-testid="qps-val">{AR(qps.toLocaleString('en-US'))}</b> QPS</span>
        <input type="range" min="1000" max="50000" step="1000" value={qps} aria-label="الحمل المستهدف بالطلبات في الثانية" data-testid="qps-slider" onInput={e => setQps(+e.currentTarget.value)} /></label>
      <Tiles g={run.graph} m={run.metrics} tid="sim" />
    </div>

    <div class="iv-block" data-testid="review-chaos">
      <h4>اكسر تصميمي</h4>
      {!chaos && <p class="pz-sub">هنكسر حاجة في تصميمك عشوائي ونشوف الأثر.</p>}
      <Button variant={chaos ? 'tinted' : 'filled'} tone={chaos ? undefined : 'danger'} icon="bolt" onClick={breakIt} data-testid="chaos-go">{chaos ? 'اكسر حاجة تانية' : 'اكسر تصميمي'}</Button>
      {chaos && hit && <div class="iv-chaos" data-testid="chaos-result">
        <p class="iv-chaos-what" role="status"><Badge tone="red"><Bx t={chaos.ar} /></Badge></p>
        <p class="iv-cmp">قبل: <b class="num">{AR(Math.round(run.metrics.p99))}</b>ms · <b class="num">{AR(pct(run.metrics.errorRate))}%</b> أخطاء</p>
        <Tiles g={run.graph} m={hit.metrics} tid="chaos" />
        <Field label="هتتصرف إزاي؟" hint="اكتب بالعربي أو إنجليزي: اكتشاف، تخفيف، وإصلاح دائم.">
          <textarea class="fld-input" rows="3" value={answer} disabled={saved} data-testid="chaos-answer" onInput={e => setAnswer(e.currentTarget.value)} /></Field>
        {!saved ? <div class="iv-row"><Button onClick={() => submit(false)} disabled={!answer.trim()} data-testid="chaos-save">سجّل ردّي</Button>
          {onAsk && <Button variant="tinted" onClick={() => submit(true)} disabled={!answer.trim()} data-testid="chaos-ask">ابعته للانترفيور</Button>}</div>
          : <p class="iv-saved" data-testid="chaos-saved">✓ اتسجّل ردّك مع المقابلة</p>}
        {reply?.status === 'busy' && <p class="pz-sub" role="status">الانترفيور بيرد…</p>}
        {reply?.status === 'fail' && <p class="pz-sub" role="status">مقدرتش أوصل للانترفيور دلوقتي.</p>}
        {reply?.status === 'ok' && <div class="iv-msg bot ltr" dir="ltr" data-testid="chaos-reply"><span class="iv-who">Interviewer</span><p>{reply.text}</p></div>}
      </div>}
    </div>
  </section>;
}
