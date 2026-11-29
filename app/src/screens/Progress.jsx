// 📊 Progress: plan calendar, activity heatmap, and the problem log.
import { useState } from 'preact/hooks';
import { useStore, setUi } from '../sync/store.js';
import { PLAN, game, sched } from '../lib/game.js';
import { currentDay, dayDone, dayProgress, planSpan, dayProblems } from '../game/plan.js';
import { addDays, today, parse } from '../game/dates.js';
import { AR, Bx, mins, fmtDate } from '../lib/ui.jsx';
import { LEVELS, pUrl } from '../study/Problems.jsx';
import { PlanView, TimelineView } from './Roadmap.jsx';

const KIND_GLYPH = { study: '📖', practice: '🧩', review: '🎥', project: '🛠️' };

function Calendar({ state }) {
  const span = planSpan(PLAN), cur = currentDay(PLAN, state), t = today(), freezes = new Set(game(state).streak.used), S = sched(state);
  const byNum = new Map(PLAN.days.map(d => [d.day, d]));
  const cells = [];
  for (let n = 1; n <= span; n++) {
    const date = S.dates[n], d = byNum.get(n), m = state.activity[date];
    const done = d && dayDone(d, state.days[n], state.settings.blocks);
    const cls = ['cell', !d && 'rest', done && 'done', cur && d?.day === cur.day && 'cur', date === t && 'today', freezes.has(date) && 'froze'].filter(Boolean).join(' ');
    const [a, b] = d ? dayProgress(d, state.days[n], state.settings.blocks) : [0, 0];
    cells.push(<button key={n} class={cls} disabled={!d} onClick={() => setUi({ screen: 'study', viewDay: n, step: null })} aria-label={`${fmtDate(date)}: ${d ? d.title : 'راحة'}`}>
      <span class="c-d num">{AR(parse(date).getDate())}</span><span class="c-k">{d ? KIND_GLYPH[d.kind] : freezes.has(date) ? '❄️' : '·'}</span>{m > 0 && <span class="c-m num">{AR(m)}د</span>}{d && b > 0 && !done && <i class="c-bar" style={{ '--p': `${a / b * 100}%` }} />}
    </button>);
  }
  const heads = Array.from({ length: 7 }, (_, i) => 'يوم ' + AR(i + 1));
  return <div class="card cal"><div class="cal-head">{heads.map(h => <span key={h}>{h}</span>)}</div><div class="cal-grid">{cells}</div>
    <div class="legend"><span class="lgd done">خلصان</span><span class="lgd cur">يومك</span><span class="lgd froze">❄️ إنقاذ</span></div></div>;
}

function Heatmap({ state }) {
  const end = today(), weeks = 20, start = addDays(end, -(weeks * 7) + 1), act = state.activity;
  const max = Math.max(60, ...Object.values(act));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => { const d = addDays(start, i), m = act[d]; const lvl = m === undefined ? 0 : m === 0 ? 1 : Math.min(4, 1 + Math.ceil(m / max * 3)); return <i key={d} class={'h' + lvl} title={`${fmtDate(d, { day: 'numeric', month: 'short' })}: ${m ? AR(m) + ' دقيقة' : m === 0 ? 'نشاط' : '—'}`} />; });
  return <div class="card"><h3>نشاطك — آخر {AR(weeks)} أسبوع</h3><div class="heat">{cells}</div><div class="heat-legend faint"><span>أقل</span><i class="h1" /><i class="h2" /><i class="h3" /><i class="h4" /><span>أكتر</span></div></div>;
}

function ProblemLog({ state }) {
  const [f, setF] = useState('all'), [q, setQ] = useState('');
  const t = today();
  const rows = PLAN.days.filter(d => d.problems).flatMap(d => dayProblems(d).map(p => ({ d, p, s: state.days[d.day]?.problems?.[p.key] || {}, r: state.retry[p.key] })));
  const list = rows.filter(({ p, s, r }) => (!q || `${p.name} ${p.id} ${p.idea}`.toLowerCase().includes(q.toLowerCase())) && (f === 'all' || (f === 'todo' && !s.level) || (f === 'due' && r && !r.cleared && r.due <= t) || f === s.level));
  const F = [['all', 'الكل'], ['todo', 'لسه'], ['solo', '💪'], ['hint', '💡'], ['solution', '📖'], ['due', '🔁 النهارده']];
  return (
    <div class="card plog">
      <div class="row"><h3>سجل المسائل</h3><span class="spacer" /><input class="input" type="search" placeholder="دوّر…" value={q} onInput={e => setQ(e.currentTarget.value)} /></div>
      <div class="seg">{F.map(([k, v]) => <button key={k} class={f === k ? 'on' : ''} onClick={() => setF(k)}>{v}</button>)}</div>
      <div class="table-wrap"><table><thead><tr><th>المسألة</th><th>إزاي</th><th class="hide-sm">الوقت</th><th>الإعادة</th><th /></tr></thead><tbody>
        {list.map(({ d, p, s, r }) => <tr key={p.key + d.day} class={s.level ? 'is-done' : ''}>
          <td><a href={pUrl(p.src, p.id)} target="_blank" rel="noopener"><bdi dir="ltr">{p.src === 'cf' ? `CF ${p.id} — ` : ''}{p.name}</bdi></a><small class="faint"><Bx t={p.idea} /></small></td>
          <td>{s.level ? <span class={'lvl ' + LEVELS[s.level].c}>{LEVELS[s.level].i} {LEVELS[s.level].t}</span> : <span class="faint">—</span>}</td>
          <td class="hide-sm num">{s.minutes ? mins(s.minutes) : '—'}</td>
          <td>{r && !r.cleared ? (r.due <= t ? <b class="due">النهارده</b> : fmtDate(r.due, { day: 'numeric', month: 'short' })) : r?.cleared ? '✓' : '—'}</td>
          <td><button class="link" onClick={() => setUi({ screen: 'study', viewDay: d.day, step: 'solve' })}>يوم {AR(d.day)}</button></td>
        </tr>)}
        {!list.length && <tr><td colspan="5" class="faint">مفيش.</td></tr>}
      </tbody></table></div>
    </div>
  );
}

const TABS = [['plan', 'الخطة كاملة'], ['log', 'السجل'], ['cal', 'الكالندر والمسائل']];

export function Progress() {
  const [tab, setTab] = useState('plan');
  const state = useStore(), g = game(state);
  const total = Object.values(state.activity).reduce((a, b) => a + b, 0);
  const S = sched(state);
  return (
    <div class="progress-screen">
      <header class="page-head"><div><p class="eyebrow">من {fmtDate(state.settings.start)}</p><h1 class="display">التقدم</h1></div></header>
      <div class="prog-tabs"><div class="seg" role="tablist">{TABS.map(([k, v]) => <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{v}</button>)}</div></div>
      {tab === 'plan' && <PlanView state={state} />}
      {tab === 'log' && <TimelineView state={state} />}
      {tab === 'cal' && <>
      <div class="kpis wide">
        <div><b class="num">{AR(g.counters.daysDone)}<small>/{AR(PLAN.days.length)}</small></b><span>محطة</span></div>
        <div><b class="num">{AR(g.counters.solved)}</b><span>مسألة · 💪{AR(g.counters.solo)} 💡{AR(g.counters.hint)} 📖{AR(g.counters.solution)}</span></div>
        <div><b class="num">{mins(total)}</b><span>وقت متسجل</span></div>
        <div><b class="num">🔥 {AR(g.streak.longest)}</b><span>أطول streak</span></div>
        <div><b class="num">{fmtDate(S.finish, { day: 'numeric', month: 'short' })}</b><span>ميعاد الخلصان المتوقع{S.shifted > 0 ? ` · اتأجلت ${AR(S.shifted)} يوم` : ''}</span></div>
      </div>
      <div class="prog-grid"><Calendar state={state} /><Heatmap state={state} /></div>
      <ProblemLog state={state} />
      </>}
    </div>
  );
}
