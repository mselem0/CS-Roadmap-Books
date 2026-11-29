// 🗺️ Whole-plan roadmap (phases > chapters > days), the dated activity log, and the printable report.
import { render } from 'preact';
import { useStore, setUi, getState } from '../sync/store.js';
import { PLAN, PHASES } from '../lib/game.js';
import { roadmap, timeline } from '../game/roadmap.js';
import { today } from '../game/dates.js';
import { AR, mins, fmtDate } from '../lib/ui.jsx';

const GLYPH = { done: '✓', active: '◐', todo: '○' };
const dShort = d => fmtDate(d, { day: 'numeric', month: 'short' });
const plural = (n, one, many) => `${AR(n)} ${n === 1 ? one : many}`;

export function Probs({ p }) {
  if (!p || !p.total) return null;
  return <span class="rm-probs num" title="مسائل: لوحدك · بتلميح · بالحل">{p.solo > 0 && <i>💪{AR(p.solo)}</i>}{p.hint > 0 && <i>💡{AR(p.hint)}</i>}{p.solution > 0 && <i>📖{AR(p.solution)}</i>}</span>;
}

const Bar = ({ v }) => <span class="rm-bar" role="progressbar" aria-valuenow={v} aria-valuemin="0" aria-valuemax="100"><i style={{ width: v + '%' }} /></span>;

function Meta({ n }) {
  const bits = [];
  if (n.status === 'done' && n.doneAt) bits.push(<span key="d">اتقفل {dShort(n.doneAt)}</span>);
  else if (n.kind === 'day' && n.status !== 'done' && n.date && n.status === 'active') bits.push(<span key="d">متوقع {dShort(n.date)}</span>);
  if (n.minutes) bits.push(<span key="m" class="num">{mins(n.minutes)}</span>);
  if (n.quiz) bits.push(<span key="q" class="num">كويز {AR(n.quiz.score)}/{AR(n.quiz.total)}</span>);
  if (n.notesWords) bits.push(<span key="n" class="num">✍️ {AR(n.notesWords)} كلمة</span>);
  return <>{bits}<Probs p={n.problems} /></>;
}

function Row({ n, onClick }) {
  const inner = <>
    <span class={'rm-g ' + n.status} aria-hidden="true">{GLYPH[n.status]}</span>
    <span class="rm-t"><b><bdi>{n.title}</bdi></b><small class="faint rm-meta">{n.kind === 'day' && <span class="num">يوم {AR(n.day)}</span>}<Meta n={n} /></small></span>
    <span class="rm-p"><Bar v={n.percent} /><em class="num">{AR(n.percent)}٪</em></span>
  </>;
  return onClick ? <button class={'rm-row day ' + n.status} onClick={onClick}>{inner}</button> : <div class={'rm-row ' + n.status}>{inner}</div>;
}

function Unit({ u }) {
  if (!u.children.length) return <div class="rm-unit future"><Row n={u} /></div>;
  return <details class="rm-unit" open={u.status === 'active'}>
    <summary><Row n={u} /></summary>
    <div class="rm-days">{u.children.map(d => <Row key={d.id} n={d} onClick={() => setUi({ screen: 'study', viewDay: d.day, step: null })} />)}</div>
  </details>;
}

function Phase({ p, open }) {
  return <details class={'rm-phase card ' + p.status + (p.planned ? '' : ' future')} open={open}>
    <summary>
      <span class={'rm-g ' + p.status} aria-hidden="true">{GLYPH[p.status]}</span>
      <span class="rm-t"><b>المرحلة {AR(p.n)} — <bdi>{p.title}</bdi></b>
        <small class="faint rm-meta"><span>{plural(p.weeks, 'أسبوع', 'أسابيع')}</span><span class="num">{p.planned ? `${AR(p.doneDays)}/${AR(p.totalDays)} يوم` : `~${AR(p.estDays)} يوم`}</span>{p.minutes > 0 && <span class="num">{mins(p.minutes)}</span>}<Probs p={p.problems} /></small></span>
      <span class="rm-p"><Bar v={p.percent} /><em class="num">{AR(p.percent)}٪</em></span>
    </summary>
    {!p.planned && <p class="rm-note faint">{p.note}</p>}
    <div class="rm-units">{p.children.map(u => <Unit key={u.id} u={u} />)}</div>
  </details>;
}

function Hero({ r, onExport }) {
  return <div class="card rm-hero">
    <div class="row"><div><p class="eyebrow">الخطة كاملة</p><h2 class="rm-big num">يوم {AR(r.dayNo)} <small>من ~{AR(r.totalDays)}</small></h2></div><span class="spacer" /><button class="btn ghost" onClick={onExport}>🖨️ صدّر تقرير</button></div>
    <div class="rm-hero-bar"><Bar v={r.percent} /><b class="num">{AR(r.percent)}٪</b></div>
    <p class="faint rm-meta"><span class="num">{AR(r.doneDays)} يوم خلصان</span><span class="num">{mins(r.minutes)}</span><Probs p={r.problems} /></p>
  </div>;
}

export function exportReport() {
  const old = document.getElementById('print-root'); if (old) old.remove();
  const host = document.createElement('div'); host.id = 'print-root'; document.body.appendChild(host);
  render(<Report state={getState()} />, host);
  document.body.classList.add('printing-report');
  const clean = () => { document.body.classList.remove('printing-report'); render(null, host); host.remove(); window.removeEventListener('afterprint', clean); };
  window.addEventListener('afterprint', clean);
  setTimeout(() => window.print(), 50);
}

export function PlanView({ state }) {
  const r = roadmap(PLAN, PHASES, state, today());
  return <div class="rm">
    <Hero r={r} onExport={exportReport} />
    <div class="rm-list">{r.phases.map(p => <Phase key={p.id} p={p} open={p.n === r.currentPhase} />)}</div>
  </div>;
}

function Totals({ t, label }) {
  return <div class="tl-totals num"><b>{label}</b><span>{plural(t.activeDates, 'يوم نشاط', 'يوم نشاط')}</span>{t.daysDone > 0 && <span>{AR(t.daysDone)} محطة</span>}<span>{mins(t.minutes)}</span><Probs p={t.problems} /></div>;
}

function DateCard({ t }) {
  return <div class="card tl-card">
    <div class="row"><b>{fmtDate(t.date)}</b><span class="spacer" />{t.minutes > 0 && <span class="faint num">{mins(t.minutes)}</span>}</div>
    <ul class="tl-items">
      {t.days.map(d => <li key={'d' + d.day}><span class="rm-g done">✓</span><span>خلّصت يوم {AR(d.day)} — <bdi>{d.title}</bdi></span></li>)}
      {t.problems.total > 0 && <li><span class="tl-ic">🧩</span><span>{plural(t.problems.total, 'مسألة', 'مسائل')} <Probs p={t.problems} /></span></li>}
      {t.quizzes.map(q => <li key={'q' + q.day}><span class="tl-ic">📝</span><span class="num">كويز يوم {AR(q.day)}: {AR(q.score)}/{AR(q.total)}</span></li>)}
      {t.notes.map(n => <li key={'n' + n.day}><span class="tl-ic">✍️</span><span class="num">ملاحظات يوم {AR(n.day)}: {AR(n.words)} كلمة</span></li>)}
    </ul>
  </div>;
}

const monthName = k => fmtDate(k + '-15', { month: 'long', year: 'numeric' });

export function TimelineView({ state }) {
  const tl = timeline(PLAN, state);
  if (!tl.dates.length) return <div class="card rm-empty"><p>لسه مفيش نشاط متسجل.</p><p class="faint">أول يوم هتذاكره هيظهر هنا، بتاريخه ووقته ومسائله.</p></div>;
  return <div class="tl">
    <div class="tl-months">{tl.months.map(m => <div key={m.key} class="card flat"><Totals t={m} label={monthName(m.key)} /></div>)}</div>
    {tl.weeks.map(w => <section key={w.key} class="tl-week">
      <Totals t={w} label={`أسبوع ${dShort(w.from)} – ${dShort(w.to)}`} />
      {tl.dates.filter(d => d.date >= w.from && d.date <= w.to).map(t => <DateCard key={t.date} t={t} />)}
    </section>)}
  </div>;
}

/** Print-friendly summary: tree (phases > chapters) + timeline. Rendered only into #print-root. */
function Report({ state }) {
  const r = roadmap(PLAN, PHASES, state, today()), tl = timeline(PLAN, state);
  return <div class="pr">
    <h1>تقرير التقدم — {fmtDate(today())}</h1>
    <p>يوم <b class="num">{AR(r.dayNo)}</b> من ~<span class="num">{AR(r.totalDays)}</span> · <b class="num">{AR(r.percent)}٪</b> · <span class="num">{mins(r.minutes)}</span> · مسائل <span class="num">{AR(r.problems.total)}</span> (💪{AR(r.problems.solo)} 💡{AR(r.problems.hint)} 📖{AR(r.problems.solution)})</p>
    {r.phases.map(p => <section key={p.id}>
      <h2>{GLYPH[p.status]} المرحلة {AR(p.n)} — <bdi>{p.title}</bdi> <small class="num">{AR(p.percent)}٪ · {p.planned ? `${AR(p.doneDays)}/${AR(p.totalDays)} يوم` : `~${AR(p.estDays)} يوم`}</small></h2>
      <ul>{p.children.map(u => <li key={u.id}>{GLYPH[u.status]} <bdi>{u.title}</bdi> <small class="num">{u.planned === false ? '' : u.children.length ? `${AR(u.percent)}٪` : `~${AR(u.estDays)} يوم`}{u.doneAt ? ` · ${dShort(u.doneAt)}` : ''}{u.minutes ? ` · ${mins(u.minutes)}` : ''}{u.problems.total ? ` · 💪${AR(u.problems.solo)} 💡${AR(u.problems.hint)} 📖${AR(u.problems.solution)}` : ''}</small></li>)}</ul>
    </section>)}
    <h2>السجل</h2>
    {!tl.dates.length && <p>مفيش نشاط متسجل لسه.</p>}
    {tl.dates.map(t => <p key={t.date} class="pr-day"><b>{fmtDate(t.date)}</b> <span class="num">{t.minutes ? mins(t.minutes) : ''}</span>{t.days.map(d => <span key={d.day}> · ✓ يوم {AR(d.day)}</span>)}{t.problems.total > 0 && <span class="num"> · 🧩 {AR(t.problems.total)} (💪{AR(t.problems.solo)} 💡{AR(t.problems.hint)} 📖{AR(t.problems.solution)})</span>}{t.quizzes.map(q => <span key={q.day} class="num"> · 📝 {AR(q.score)}/{AR(q.total)}</span>)}</p>)}
  </div>;
}
