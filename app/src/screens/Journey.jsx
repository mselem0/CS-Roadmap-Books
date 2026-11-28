// Home: today's card, this week, and a quiet snapshot of the road ahead.
import { useStore, setUi, touch, ui } from '../sync/store.js';
import { PLAN, PHASES, game, sched, act } from '../lib/game.js';
import { currentDay, dayDone, dayProgress } from '../game/plan.js';
import { today, addDays } from '../game/dates.js';
import { AR, Bx, Icon, fmtDate, mins } from '../lib/ui.jsx';

const KIND_SHORT = { study: 'مذاكرة', practice: 'مسائل', review: 'مراجعة', project: 'مشروع' };
const PHASE_LABEL = ['C++', 'Data Structures', 'Algorithms', 'Design Patterns', 'System Design'];
const SHORT = { day: 'numeric', month: 'long' };

/** "النهارده" / "بكره" / the full date. */
function whenLabel(date) {
  const t = today();
  if (date === t) return 'النهارده';
  if (date === addDays(t, 1)) return 'بكره';
  return fmtDate(date);
}

function WelcomeBack({ state, S, cur }) {
  const dismissed = ui.welcomeDismissed;
  if (!cur || S.gap < 2 || dismissed === S.lastActive) return null;
  const idx = PLAN.days.indexOf(cur) + 1;
  return (
    <div class="welcome card flat" role="status">
      <p>رجعت بعد {AR(S.gap)} أيام 👋 — هنكمّل من يوم {AR(idx)} النهارده، وآخر المرحلة بقى {fmtDate(S.finish, SHORT)}</p>
      <button class="btn ghost sm" onClick={() => setUi({ welcomeDismissed: S.lastActive })} aria-label="إخفاء">تمام</button>
    </div>
  );
}

function WeekStrip({ state, S, cur }) {
  const week = cur ? cur.week : PLAN.days.at(-1).week;
  const first = (week - 1) * 7 + 1;
  return (
    <div class="card week-strip">
      <div class="ws-head"><span class="eyebrow">الأسبوع {AR(week)} من {AR(PLAN.days.at(-1).week)}</span><span class="faint ws-legend">دوس على أي يوم تفتحه</span></div>
      <ol class="ws-days">
        {Array.from({ length: 7 }, (_, i) => {
          const n = first + i, d = PLAN.days.find(x => x.day === n), date = S.dates[n];
          const wd = date ? fmtDate(date, { weekday: 'short' }) : '';
          if (!d) return <li key={n} class="ws rest"><span class="ws-dot">·</span><b>راحة</b><small class="faint">{wd}</small></li>;
          const done = dayDone(d, state.days[n], state.settings.blocks), isCur = cur && cur.day === n;
          return (
            <li key={n} class={'ws' + (done ? ' done' : '') + (isCur ? ' cur' : '')}>
              <button onClick={() => setUi({ screen: 'study', viewDay: isCur ? null : n, step: null })} aria-label={`يوم ${n}: ${d.title}`} title={d.title}>
                <span class="ws-dot">{done ? <Icon name="check" size={14} /> : AR(n)}</span>
                <b>{KIND_SHORT[d.kind]}</b>
                <small class="faint">{wd}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TodayCard({ state, S, cur }) {
  if (!cur) return <div class="card today-card"><p class="eyebrow">المرحلة الأولى</p><h2 class="display big">خلّصت المرحلة الأولى 🏁</h2><p class="muted">المجلد التاني (Data Structures) بيتبني دلوقتي. افتح الإنجازات وشوف اللي جمعته.</p></div>;
  const date = S.dates[cur.day], idx = PLAN.days.indexOf(cur) + 1, t = today();
  const prev = PLAN.days.filter(d => d.day < cur.day).at(-1);
  const restDay = date > t && prev && state.days[prev.day]?.doneAt === t && state.settings.early !== cur.day;
  const [a, b] = dayProgress(cur, state.days[cur.day], state.settings.blocks);
  const P = cur.problems || cur.redo || [];
  if (restDay) return (
    <div class="card today-card done">
      <p class="eyebrow">الأسبوع {AR(cur.week)} · يوم {AR(idx)} من {AR(PLAN.days.length)}</p>
      <h2 class="display big">خلصت النهارده ✓</h2>
      <div class="next-peek"><p class="eyebrow">{whenLabel(date)}</p><h3 class="today-title"><Bx t={cur.title} /></h3><p class="faint">{KIND_SHORT[cur.kind]}</p></div>
      <div class="row today-actions">
        <button class="btn" onClick={() => setUi({ screen: 'study', viewDay: null, step: null })}>شوف النهارده</button>
        <button class="btn ghost" onClick={() => { if (confirm('متأكد؟ الراحة جزء من الخطة — بس لو فايق ومتحمس، يلا.')) act(st => { st.settings.early = cur.day; touch(st.settings); }); }}>ابدأ بكره دلوقتي</button>
      </div>
    </div>
  );
  return (
    <div class="card today-card">
      <div class="row"><span class="eyebrow">الأسبوع {AR(cur.week)} · يوم {AR(idx)} من {AR(PLAN.days.length)}</span><span class="spacer" /><span class="chip">{whenLabel(date)}</span></div>
      <h2 class="today-title"><Bx t={cur.title} /></h2>
      <ul class="today-list">
        {cur.read && <li><Icon name="read" /><span>اقرا {AR(cur.read[0].to - cur.read[0].from + 1)} صفحة من <bdi dir="ltr">{cur.read[0].book === 'lafore' ? 'Lafore' : 'Modern C++'}</bdi></span></li>}
        {P.length > 0 && <li><Icon name="solve" /><span>{AR(P.length)} {cur.kind === 'review' ? 'مسائل تحلها تاني' : 'مسائل'}</span></li>}
        {cur.recall?.length > 0 && <li><Icon name="recall" /><span>{AR(cur.recall.length)} أسئلة مراجعة</span></li>}
        {cur.video && <li><Icon name="video" /><span>فيديو الأسبوع</span></li>}
        {cur.project && <li><Icon name="build" /><span>المشروع</span></li>}
      </ul>
      <div class="progress-line"><i style={{ width: `${b ? a / b * 100 : 0}%` }} /></div>
      <button class="btn seal lg wide" onClick={() => setUi({ screen: 'study', viewDay: null, step: null })}>{a ? 'كمّل مذاكرة' : 'يلا نذاكر'}</button>
    </div>
  );
}

function Phases({ S, cur, doneN }) {
  const list = PHASES?.phases || [];
  const pct = Math.min(100, doneN / PLAN.days.length * 100);
  const idx = cur ? PLAN.days.indexOf(cur) + 1 : PLAN.days.length;
  return (
    <div class="card flat phases">
      <p class="eyebrow">المراحل</p>
      <ol class="ph-strip">
        {list.map((p, i) => (
          <li key={p.n || i} class={'ph' + (i === 0 ? ' on' : ' locked')} title={p.title}>
            <i class="ph-bar"><b style={{ width: i === 0 ? pct + '%' : '0%' }} /></i>
            <span dir="ltr">{PHASE_LABEL[i] || p.title}</span>
          </li>
        ))}
      </ol>
      <p class="faint ph-cap">المرحلة {AR(1)} من {AR(list.length || 5)} · يوم {AR(idx)} من {AR(PLAN.days.length)} · الخلصان المتوقع {fmtDate(S.finish, SHORT)}</p>
    </div>
  );
}

function Stats({ g, totalMin }) {
  return (
    <div class="card flat stats">
      <div class="st-level"><span class="num">مستوى {AR(g.level)}</span><b>{g.title.name}</b></div>
      <div class="xp-track"><i style={{ width: `${(g.xp - g.levelFloor) / (g.levelNext - g.levelFloor) * 100}%` }} /></div>
      <small class="faint num">{AR(g.xp)} XP · {AR(g.levelNext - g.xp)} للمستوى الجاي</small>
      <div class="trio">
        <div><Icon name="flame" /><b class="num">{AR(g.streak.current)}</b><small>أيام ورا بعض</small></div>
        <div><Icon name="snow" /><b class="num">{AR(g.streak.freezes)}</b><small>إنقاذ</small></div>
        <div><Icon name="chart" /><b class="num">{mins(totalMin)}</b><small>مذاكرة</small></div>
      </div>
    </div>
  );
}

function NextUp({ g }) {
  // The 2 closest unearned badges with a measurable gap.
  const c = g.counters, s = g.streak;
  const gaps = [
    ['solved-10', 10 - c.solved, 'مسألة'], ['solved-50', 50 - c.solved, 'مسألة'], ['solo-10', 10 - c.solo, 'مسألة لوحدك'],
    ['streak-7', 7 - s.longest, 'يوم ورا بعض'], ['streak-30', 30 - s.longest, 'يوم ورا بعض'], ['notes-10', 10 - c.notesDays, 'يوم نوتس'],
  ].map(([id, left, unit]) => ({ b: g.badges.find(x => x.id === id), left, unit })).filter(x => !x.b.earned && x.left > 0).sort((a, b) => a.left - b.left).slice(0, 2);
  if (!gaps.length) return null;
  return <div class="card flat next-up"><p class="eyebrow">قربت من</p>{gaps.map(x => <div class="nu" key={x.b.id}><span class="nu-ico">{x.b.icon}</span><div><b>{x.b.name}</b><small class="muted">باقي {AR(x.left)} {x.unit}</small></div></div>)}</div>;
}

export function Journey() {
  const state = useStore();
  const g = game(state), S = sched(state);
  const cur = currentDay(PLAN, state);
  const totalMin = Object.values(state.activity).reduce((a, b) => a + b, 0);
  const doneN = PLAN.days.filter(d => dayDone(d, state.days[d.day], state.settings.blocks)).length;
  return (
    <div class="journey">
      <section class="j-main">
        <WelcomeBack state={state} S={S} cur={cur} />
        <TodayCard state={state} S={S} cur={cur} />
        <WeekStrip state={state} S={S} cur={cur} />
      </section>
      <aside class="j-side">
        <Stats g={g} totalMin={totalMin} />
        <Phases S={S} cur={cur} doneN={doneN} />
        <NextUp g={g} />
      </aside>
    </div>
  );
}
