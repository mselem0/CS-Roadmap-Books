// جاهز لشركات FAANG: company list (readiness), company page (loop, values, coverage, tips, sources, mocks), story bank + mock sheets.
import { useState } from 'preact/hooks';
import { useStore, setUi, ui } from '../sync/store.js';
import { PLAN } from '../lib/game.js';
import { COMPANIES, companyById } from '../data/companies.js';
import { readiness, coverage, storyList } from '../game/stories.js';
import { mockEntries } from '../game/practice.js';
import { AR, Bx, fmtDate } from '../lib/ui.jsx';
import { Page, Card, Button, ListSection, ListRow, ProgressRing, Badge, Sheet, EmptyState, BackButton, RouteView } from '../ui/index.js';
import { goBack, openAccount } from '../ui/router.js';
import { interviewDepth } from '../ui/routes.js';
import { StoryBank } from './StoryBank.jsx';
import { MockInterview, KINDS, SCORE_LABELS } from './MockInterview.jsx';
import '../ui/interview.css';

const PARTS = [['coding', 'Coding'], ['design', 'Design'], ['behavioral', 'Behavioral'], ['mocks', 'Mocks']];
const kindName = Object.fromEntries(KINDS);
const ringTone = n => (n >= 70 ? 'green' : n >= 40 ? 'orange' : undefined);

function PartBars({ parts }) {
  return <div class="iv-parts" role="list">{PARTS.map(([k, label]) => <div key={k} class="iv-part" role="listitem" aria-label={`${label} ${parts[k]}%`}>
    <span class="iv-part-l" dir="ltr">{label}</span><span class="iv-part-bar"><i style={{ width: parts[k] + '%' }} /></span><span class="iv-part-n num">{AR(parts[k])}</span></div>)}</div>;
}

/* ---------- list ---------- */
function CompanyList({ onBank }) {
  const state = useStore(), stories = storyList(state);
  return <Page title="جاهز لشركات FAANG" large leading={<BackButton label="تمرّن" onClick={() => goBack({ interview: false, company: null })} />} onAvatar={openAccount} data-testid="interview-list">
    <p class="pz-sub iv-intro"><Bx t="مدى جاهزيتك لمقابلات مستوى L4 / SDE II في كل شركة: كود، تصميم، سلوكي، ومقابلات تجريبية." /></p>
    <ListSection header="الشركات">
      {COMPANIES.map(c => { const r = readiness(state, PLAN, c.id);
        return <li key={c.id} class="row"><button type="button" class="row-hit iv-company" onClick={() => setUi({ company: c.id })} data-testid={`company-${c.id}`} aria-label={`${c.name}، جاهزية ${r.score}%`}>
          <ProgressRing value={r.score / 100} size={64} stroke={7} tone={ringTone(r.score)} label={`جاهزية ${c.name}`}><span class="num iv-ring">{AR(r.score)}</span></ProgressRing>
          <span class="iv-company-main"><b class="iv-company-name" dir="ltr">{c.name}</b><span class="iv-company-level" dir="ltr">{c.levelName}</span><PartBars parts={r.parts} /></span>
        </button></li>; })}
    </ListSection>
    <ListSection header="جهّز قصصك">
      <ListRow icon="user" tone="orange" title="بنك القصص" subtitle={stories.length ? `${stories.length} قصة` : 'ابدأ بقصتك الأولى'} chevron onClick={onBank} data-testid="open-bank" />
    </ListSection>
  </Page>;
}

/* ---------- company page ---------- */
function ValueRow({ v }) {
  const [open, setOpen] = useState(false);
  return <li class="iv-value">
    <button type="button" class="iv-value-head" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="value-toggle">
      <span class="iv-value-t"><b dir="ltr">{v.en}</b><span>{v.ar}</span></span><span class="iv-caret" aria-hidden="true">{open ? '▾' : '▸'}</span></button>
    {open && <div class="iv-value-body">
      <p><Bx t={v.what} /></p>
      <h5>إشارات قوية</h5><ul>{v.signals.map(x => <li key={x}><Bx t={x} /></li>)}</ul>
      <h5>أسئلة نموذجية</h5><ul class="ltr" dir="ltr">{v.sampleQs.map(x => <li key={x}>{x}</li>)}</ul>
      <h5>Red flags</h5><ul class="bad">{v.redFlags.map(x => <li key={x}><Bx t={x} /></li>)}</ul>
    </div>}
  </li>;
}

function Coverage({ company, state, onLink, onEdit }) {
  const cov = coverage(state, company.id), byId = Object.fromEntries(storyList(state).map(s => [s.id, s]));
  return <>
    <ListSection header={<>مصفوفة التغطية <Badge tone={cov.gaps.length ? 'orange' : 'green'}>{cov.gaps.length ? `${cov.gaps.length} فجوة` : 'كله مغطّى'}</Badge></>}
      footer={cov.overused.length ? 'فيه قصة مربوطة بأكتر من 4 قيم؛ وزّع قصصك أكتر.' : null}>
      {cov.rows.map(({ value, stories }) => <li key={value.id} class={'iv-cov' + (stories.length ? '' : ' gap')} data-testid={stories.length ? 'cov-row' : 'cov-gap'}>
        <div class="iv-cov-top"><span class="iv-cov-v"><b dir="ltr">{value.en}</b><small>{value.ar}</small></span>
          <Button variant={stories.length ? 'plain' : 'tinted'} size="sm" onClick={() => onLink(`${company.id}:${value.id}`)} data-testid="link-story-btn">{stories.length ? 'عدّل الربط' : 'اربط قصة'}</Button></div>
        {stories.length > 0 ? <div class="iv-chips wrap">{stories.map(id => <button key={id} type="button" class="chip-btn iv-storychip" dir="ltr" aria-pressed="true" onClick={() => onEdit(id)}>{byId[id]?.title || 'Untitled'}</button>)}</div>
          : <span class="iv-gap-note">مفيش قصة تجاوب على القيمة دي.</span>}
      </li>)}
    </ListSection>
  </>;
}

function CompanyPage({ id }) {
  const state = useStore(), company = companyById(id);
  const [sheet, setSheet] = useState(null); // { mock: {kind, question?} } | { bank: initial }
  if (!company) return <Page title="الشركة" large={false} leading={<BackButton label="الشركات" onClick={() => goBack({ company: null })} />}>
    <EmptyState icon="target" title="الشركة مش موجودة" action={<Button onClick={() => setUi({ company: null })}>رجوع للشركات</Button>} /></Page>;
  const r = readiness(state, PLAN, id), mocks = mockEntries(state).filter(m => m.company === id).slice(0, 5), close = () => setSheet(null);
  return <Page title={company.name} large leading={<BackButton label="الشركات" onClick={() => goBack({ company: null })} />} onAvatar={null} data-testid="company-page">
    <Card class="iv-hero">
      <ProgressRing value={r.score / 100} size={92} stroke={10} tone={ringTone(r.score)} label={`جاهزية ${company.name}`}><span class="num iv-ring big" data-testid="company-score">{AR(r.score)}<small>%</small></span></ProgressRing>
      <div class="iv-hero-main"><p class="iv-kicker">المستوى المستهدف</p><p class="iv-level" dir="ltr">{company.levelName}</p><PartBars parts={r.parts} /></div>
    </Card>
    <div class="iv-startgrid" role="group" aria-label="ابدأ مقابلة تجريبية">
      <Button icon="mic" onClick={() => setSheet({ mock: { kind: 'behavioral' } })} data-testid="start-behavioral">مقابلة سلوكية</Button>
      <Button icon="mic" variant="tinted" onClick={() => setSheet({ mock: { kind: 'design' } })} data-testid="start-design">System design</Button>
      <Button icon="mic" variant="tinted" onClick={() => setSheet({ mock: { kind: 'coding' } })} data-testid="start-coding">Coding</Button>
    </div>

    <ListSection header="مراحل المقابلة" footer={company.note}>
      {company.loop.map((x, i) => <li key={i} class="iv-step"><span class="iv-step-n num" aria-hidden="true">{AR(i + 1)}</span>
        <span class="iv-step-main"><b dir="ltr">{x.round}</b><span><Bx t={x.focus} /></span></span><Badge><span class="num">{AR(x.minutes)}</span> د</Badge></li>)}
    </ListSection>

    <ListSection header="القيم اللي هتتسأل عنها">{company.values.map(v => <ValueRow key={v.id} v={v} />)}</ListSection>

    <Coverage company={company} state={state} onLink={tag => setSheet({ bank: { link: tag } })} onEdit={sid => setSheet({ bank: { edit: sid } })} />

    <ListSection header="نصايح">{company.tips.map((t, i) => <li key={i} class="iv-tip"><Bx t={t} /></li>)}</ListSection>

    <ListSection header="مقابلاتك مع الشركة دي">
      {mocks.length === 0 ? <li class="row"><EmptyState icon="mic" title="لسه ما عملتش مقابلة هنا" text="ابدأ مقابلة تجريبية من الأزرار فوق وهتتسجل درجتها." /></li>
        : mocks.map(m => <ListRow key={m.id} leading={<span class="pz-res" aria-hidden="true">🎤</span>} title={kindName[m.type] || m.type}
          subtitle={<>{fmtDate(m.at, { day: 'numeric', month: 'long' })}{m.feedback?.question ? <span class="pz-note" dir="ltr">{m.feedback.question}</span> : null}</>}
          value={m.score ? <Badge tone={m.score >= 3 ? 'green' : m.score === 2 ? 'orange' : 'red'}><span class="num">{AR(m.score)}</span>/4 · {SCORE_LABELS[m.score]}</Badge> : null} data-testid="company-mock" />)}
    </ListSection>

    <ListSection header="مصادر" footer={<>اتراجعت في <span class="num">{company.verifiedOn}</span>. <span dir="ltr">Approximate:</span> تفاصيل الجولات تقريبية وبتتغير حسب الفريق؛ اتأكد من الريكروتر.</>}>
      {company.sources.map(s => <ListRow key={s.url} icon="read" title={<span dir="ltr">{s.title}</span>} subtitle={<span dir="ltr">{new URL(s.url).host}</span>} href={s.url} chevron />)}
    </ListSection>

    <Sheet open={Boolean(sheet?.mock)} onClose={close} title={sheet?.mock ? `${company.name} — ${kindName[sheet.mock.kind]}` : 'مقابلة'}>
      {sheet?.mock && <MockInterview companyId={id} kind={sheet.mock.kind} onExit={close} />}</Sheet>
    <Sheet open={Boolean(sheet?.bank)} onClose={close} title="بنك القصص">{sheet?.bank && <StoryBank initial={sheet.bank} />}</Sheet>
  </Page>;
}

/* ---------- screen ---------- */
export function Interview() {
  const [bank, setBankOpen] = useState(false);
  useStore();
  const depth = interviewDepth(ui);
  return <>
    <RouteView k={`iv/${ui.company || ''}`} depth={depth}>{ui.company ? <CompanyPage id={ui.company} /> : <CompanyList onBank={() => setBankOpen(true)} />}</RouteView>
    <Sheet open={bank} onClose={() => setBankOpen(false)} title="بنك القصص">{bank && <StoryBank />}</Sheet>
  </>;
}
