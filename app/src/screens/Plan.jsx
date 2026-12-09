// Plan tab: stages list -> stage page (sessions by week / sources / mastery) -> session preview. A push stack on the hash router.
import { useState } from 'preact/hooks';
import { useStore, update, ui, setUi } from '../sync/store.js';
import { PLAN } from '../lib/game.js';
import { planView, stageSessions, sessionInfo, searchPlan, editAssessment } from '../game/views.js';
import { AR, Bx, Icon, fmtDate, mins } from '../lib/ui.jsx';
import { Page, Card, Button, ListSection, ListRow, ProgressRing, Badge, EmptyState, SegmentedControl, SearchField, BackButton, RouteView, Frac } from '../ui/index.js';
import { WidgetHost } from '../lab/widgets/WidgetHost.jsx';
import { Menu } from '../ui/extra.jsx';
import { goBack, openAccount } from '../ui/router.js';
import { planDepth } from '../ui/routes.js';
import '../ui/plan.css';

const study = (day, step = null) => setUi({ screen: 'study', viewDay: day.day, step });
const openDay = day => setUi({ stage: day.stageId, planDay: day.id });
const weekLabel = g => {
  if (!g.from) return `الأسبوع ${AR(g.week)}`;
  const d = x => fmtDate(x, { day: 'numeric' }), m = fmtDate(g.to, { month: 'long' });
  return `الأسبوع ${AR(g.week)} · ${g.from === g.to ? d(g.from) : d(g.from) + '–' + d(g.to)} ${m}`;
};
const sessionSub = (r, extra) => [extra, r.date ? fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) : null, !r.done && r.progress[0] ? <Frac a={AR(r.progress[0])} b={AR(r.progress[1])} /> : null];

function SessionRow({ day, done, progress, date, current, optional, subtitle }) {
  const r = { done, progress: progress || [0, 0], date };
  return <ListRow hitClass={'plan-day' + (current ? ' current' : '') + (done ? ' complete' : '')} data-day={day.day} data-optional={optional ? 'true' : undefined}
    leading={<span class={'day-no num' + (done ? ' done' : '')}>{done ? <Icon name="check" size={16} /> : day.sequence ? AR(day.sequence) : '—'}</span>}
    title={<Bx t={day.title} />} subtitle={subtitle || sessionSub(r, optional ? 'توسعة اختيارية' : null)}
    value={current && !done ? <Badge tone="tint">الحالية</Badge> : null} chevron onClick={() => openDay(day)} />;
}

/* ---------------------------------------------------------------- root */
function Root({ state }) {
  const [q, setQ] = useState('');
  const v = planView(PLAN, state, {});
  const { stages, current, completed, total, passedStages, focusDay, focusDone, dates } = v;
  const res = q.trim() ? searchPlan(PLAN, state, q) : null;
  const fs = focusDay && stages.find(s => s.id === focusDay.stageId);
  return <Page title="الخطة" onAvatar={openAccount} data-testid="plan">
    <SearchField value={q} onInput={setQ} placeholder="ابحث في الدروس والمصادر" data-testid="plan-search" />
    {res ? (res.count ? res.groups.map(g => <ListSection key={g.stage.id} header={<Bx t={g.stage.title} />}>
      {g.lessons.map(d => <SessionRow key={d.id} day={d} optional={d.optional} done={false} date={dates[d.day]} subtitle={[d.optional ? 'توسعة اختيارية' : d.sequence ? `الجلسة ${AR(d.sequence)}` : null, dates[d.day] ? fmtDate(dates[d.day], { day: 'numeric', month: 'short' }) : null]} />)}
      {g.sources.map(s => <ListRow key={s.title} icon="read" tone="plain" title={<Bx t={s.title} />} subtitle={['مصدر', s.scope]} chevron onClick={() => setUi({ stage: g.stage.id, planDay: null, planTab: 'sources' })} />)}
    </ListSection>) : <EmptyState icon="search" title="مفيش نتيجة" text="جرّب كلمة تانية بالعربي أو الإنجليزي." action={<Button variant="tinted" onClick={() => setQ('')}>مسح البحث</Button>} />) : <>
      <Card class="plan-summary" aria-label="ملخص التقدم">
        <div><b class="num">{AR(completed)}</b><small>من {AR(total)} جلسة</small></div>
        <div><b class="num">{AR(passedStages)}</b><small>من {AR(stages.length)} مراحل اجتزتها</small></div>
        <ProgressRing value={total ? completed / total : 0} size={56} stroke={7} label="تقدم الخطة"><span class="ring-mini num">{AR(Math.round(total ? completed / total * 100 : 0))}%</span></ProgressRing>
      </Card>
      {focusDay && <Card class="plan-current" data-testid="current-session" aria-label="جلستك الحالية">
        <p class="hero-kicker">{focusDone ? 'مراجعة جلسة مكتملة' : 'جلستك الحالية'}{fs ? ' · ' : ''}{fs && <Bx t={fs.title} />}</p>
        <h2><Bx t={focusDay.title} /></h2>
        <p class="plan-current-meta"><Frac a={AR(focusDay.sequence)} b={AR(total)} /> · {dates[focusDay.day] ? fmtDate(dates[focusDay.day]) : ''}</p>
        <Button icon="play" block onClick={() => study(focusDay)}>{focusDone ? 'راجع الجلسة' : 'ابدأ الجلسة'}</Button>
      </Card>}
      <div data-testid="plan-stage-nav"><ListSection header="المراحل">
        {stages.map((s, i) => <ListRow key={s.id} data-stage={s.id} leading={<ProgressRing value={s.percent / 100} size={40} stroke={5} tone={s.passed ? 'green' : undefined} label={'تقدم المرحلة ' + (i + 1)}><span class="ring-mini num">{AR(i + 1)}</span></ProgressRing>}
          title={<Bx t={s.title} />} subtitle={[`${AR(s.completed)} من ${AR(s.days.length)} جلسة`, s.id === current?.stageId ? 'مرحلتك الحالية' : null]}
          value={s.passed ? <Badge tone="green">اجتزتها</Badge> : null} chevron onClick={() => setUi({ stage: s.id, planDay: null, planTab: 'sessions' })} />)}
      </ListSection></div>
      <p class="plan-note">15 ساعة أسبوعيًا من غير ديدلاين. التواريخ تقديرية وتتحرك مع تقدمك.</p>
    </>}
  </Page>;
}

/* ---------------------------------------------------------------- stage */
function Gate({ stage, state }) {
  const a = state.assessments?.[stage.id] || {};
  const set = fn => update(st => { editAssessment(st, stage.id, fn); });
  return <section class="mastery-gate" aria-label="اختبار الإتقان">
    <p class="gate-lede">{stage.passed ? 'اجتزت اختبار الإتقان بتقييمك.' : 'نفّذه من غير AI أو حل جاهز، وسجّل دليلًا ترجع له. المشاهدة وحدها مش إتقان.'}</p>
    <label class="field gate-evidence">دليل الاختبار أو رابط المشروع ونتيجتك
      <textarea rows="4" dir="auto" value={a.evidence || ''} placeholder="التاريخ، رابط الكود، الحالات اللي اختبرتها…" onInput={e => { const value = e.currentTarget.value; set(x => { x.evidence = value; if (!value.trim()) x.checks = {}; }); }} /></label>
    <ul class="list gate-list">{stage.gate.map((text, i) => <li class="row" key={i}><label class="row-hit gate-check"><input type="checkbox" checked={Boolean(a.checks?.[i])} disabled={!a.evidence?.trim()} onChange={e => { const c = e.currentTarget.checked; set(x => { x.checks ||= {}; x.checks[i] = c; }); }} /><span class="row-main"><span class="row-title"><Bx t={text} /></span></span></label></li>)}</ul>
    <p class="list-footer">اكتب الدليل الأول عشان تفعّل المعايير. التقييم يدوي ومسؤوليتك، وتقدر تلغيه وتعيد الاختبار.</p>
  </section>;
}

function Sources({ stage }) {
  return <ListSection header="ما الذي تغطيه المرحلة ولماذا هذه المراجع؟"><li class="row sources-wrap">{stage.sources.map(s => <details class="source" key={s.title}>
    <summary><span class="row-main"><span class="row-title"><Bx t={s.title} /></span><span class="row-sub"><Bx t={s.scope} /></span></span><Icon name="chevron" size={16} class="row-chev" /></summary>
    <div class="source-body"><p><b>سبب الاختيار</b><br /><Bx t={s.why} /></p>{s.skip && <p class="muted"><b>المؤجل أو الاختياري</b><br /><Bx t={s.skip} /></p>}{s.url && <a class="btn-ui tinted sm" href={s.url} target="_blank" rel="noopener noreferrer">فتح المصدر</a>}</div>
  </details>)}</li></ListSection>;
}

const FILTERS = [{ id: 'all', label: 'كل الجلسات' }, { id: 'remaining', label: 'المتبقية' }, { id: 'completed', label: 'المكتملة' }];

function StagePage({ state }) {
  const [tab, setTab] = useState(ui.planTab || 'sessions'), [status, setStatus] = useState('all');
  const r = stageSessions(PLAN, state, { stageId: ui.stage, status });
  if (!r) return <Page title="الخطة" large={false} leading={<BackButton label="الخطة" onClick={() => goBack({ stage: null, planDay: null })} />}><EmptyState icon="map" title="المرحلة مش موجودة" action={<Button onClick={() => setUi({ stage: null, planDay: null })}>رجوع للخطة</Button>} /></Page>;
  const { stage } = r;
  return <Page title={<Bx t={stage.title} />} onAvatar={null} leading={<BackButton label="الخطة" onClick={() => goBack({ stage: null, planDay: null })} />} data-testid="stage-content">
    <Card class="stage-head"><div class="stage-head-copy"><small>المرحلة {AR(r.stageIndex + 1)} من {AR(r.stageCount)}</small><p><Bx t={stage.goal} /></p>{stage.passed && <Badge tone="green">اجتزت الإتقان</Badge>}</div>
      <ProgressRing value={stage.percent / 100} size={64} stroke={7} tone={stage.passed ? 'green' : undefined} label="تقدم المرحلة"><span class="ring-mini num">{AR(stage.percent)}%</span></ProgressRing></Card>
    <p class="stage-count"><bdi dir="rtl">{AR(stage.completed)} من {AR(stage.days.length)} جلسة</bdi></p>
    <SegmentedControl label="محتوى المرحلة" value={tab} onChange={setTab} items={[{ id: 'sessions', label: 'الجلسات' }, { id: 'sources', label: 'المصادر' }, { id: 'gate', label: 'الإتقان' }]} />
    {tab === 'sessions' && <>
      <div class="stage-filter"><span class="stage-filter-label">عرض</span><Menu label="تصفية الجلسات" text={FILTERS.find(f => f.id === status).label} items={FILTERS.map(f => ({ label: f.label, checked: status === f.id, onClick: () => setStatus(f.id) }))} /></div>
      <div data-testid="session-list" class="session-groups">
        {r.groups.map(g => <ListSection key={g.week} class="week-group" header={weekLabel(g)}>{g.rows.map(x => <SessionRow key={x.day.id} {...x} />)}</ListSection>)}
        {r.shown === 0 && <EmptyState icon="check" title="مفيش جلسات هنا" text="غيّر التصفية لعرض باقي الجلسات." />}
      </div>
      {r.optional.length > 0 && <ListSection header="توسعات اختيارية" footer="لا تدخل في تقدم الخطة.">{r.optional.map(o => <SessionRow key={o.day.id} day={o.day} done={o.done} optional />)}</ListSection>}
    </>}
    {tab === 'sources' && <Sources stage={stage} />}
    {tab === 'gate' && <Gate stage={stage} state={state} />}
  </Page>;
}

/* ---------------------------------------------------------------- session */
const Block = ({ title, children }) => children ? <ListSection header={title}><li class="row"><div class="row-hit static block-text"><span class="block-body"><Bx t={children} /></span></div></li></ListSection> : null;

function SessionPage({ state }) {
  const i = sessionInfo(PLAN, state, ui.planDay);
  const back = () => goBack({ planDay: null });
  if (!i) return <Page title="الجلسة" large={false} leading={<BackButton label="المرحلة" onClick={back} />}><EmptyState icon="map" title="الجلسة مش موجودة" action={<Button onClick={() => setUi({ planDay: null })}>رجوع</Button>} /></Page>;
  const { day } = i;
  return <Page title={i.optional ? 'توسعة اختيارية' : `الجلسة ${AR(day.sequence)}`} large={false} leading={<BackButton label={i.stage?.title || 'المرحلة'} onClick={back} />} data-testid="session-preview">
    <header class="session-head">
      <p class="hero-kicker"><Bx t={i.stage?.title} />{i.date && <> · <bdi dir="rtl">{fmtDate(i.date, { weekday: 'long', day: 'numeric', month: 'long' })}</bdi></>}</p>
      <h1><Bx t={day.title} /></h1>
      {i.goal && <p class="session-goal"><Bx t={i.goal} /></p>}
      <p class="hero-meta">{i.done ? <Badge tone="green">أنهيت المهام</Badge> : i.progress[0] > 0 ? <Badge tone="tint">{AR(i.progress[0])} من {AR(i.progress[1])} مهام</Badge> : null}</p>
      <Button size="lg" block icon="play" onClick={() => study(day)}>{i.done ? 'راجع الجلسة' : i.progress[0] > 0 ? 'كمّل الجلسة' : 'ابدأ الجلسة'}</Button>
    </header>
    {i.focus.length > 0 && <ListSection header="ركّز على">{i.focus.map((f, k) => <ListRow key={k} icon="target" tone="plain" title={<Bx t={f} />} />)}</ListSection>}
    <Block title="افهم" children={i.learn} />
    {i.widget && <WidgetHost id={i.widget} />}
    <Block title="طبّق" children={i.apply} />
    {i.recall.length > 0 && <ListSection header="راجع من دماغك">{i.recall.map((q, k) => <ListRow key={k} icon="recall" tone="plain" title={<Bx t={q} />} />)}</ListSection>}
    <Block title="دليل الإنجاز" children={i.evidence} />
    {i.resources.length > 0 && <ListSection header="المصادر">{i.resources.map(r => <ListRow key={r.title} href={r.url || undefined} icon={r.url ? 'video' : 'read'} tone="plain" title={<Bx t={r.title} />} subtitle={[r.why, r.minutes ? mins(r.minutes) : null]} trailing={r.url ? <Icon name="arrow" size={16} class="row-chev" /> : null} />)}</ListSection>}
    {i.problems.length > 0 && <ListSection header="المسائل">{i.problems.map(p => <ListRow key={p.key} href={p.url} icon="solve" tone="plain" title={<Bx t={(p.src === 'cf' ? 'CF ' + p.id + ' — ' : '') + p.name} />} subtitle={[p.idea]} trailing={<>{p.src === 'lc' && <span role="button" tabindex={0} class="cs-codebtn cs-codebtn-in" aria-label="افتح في المحرر" title="افتح في المحرر" onClick={e => { e.preventDefault(); e.stopPropagation(); setUi({ screen: 'practice', interview: false, lab: false, code: true, codeSlug: p.id }); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setUi({ screen: 'practice', interview: false, lab: false, code: true, codeSlug: p.id }); } }}>{'</>'}</span>}<Icon name="arrow" size={16} class="row-chev" /></>} />)}</ListSection>}
    {(i.prev || i.next) && <ListSection>
      {i.next && <ListRow data-testid="session-next" icon="plan" tone="plain" title="الجلسة التالية" subtitle={[<Bx t={i.next.title} />]} chevron onClick={() => openDay(i.next)} />}
      {i.prev && <ListRow data-testid="session-prev" icon="redo" tone="plain" title="الجلسة السابقة" subtitle={[<Bx t={i.prev.title} />]} chevron onClick={() => openDay(i.prev)} />}
    </ListSection>}
  </Page>;
}

export function Plan() {
  const state = useStore(), depth = planDepth(ui);
  return <RouteView k={`${ui.stage || ''}/${ui.planDay || ''}`} depth={depth}>
    {depth === 0 ? <Root state={state} /> : depth === 1 ? <StagePage key={ui.stage} state={state} /> : <SessionPage state={state} />}
  </RouteView>;
}
