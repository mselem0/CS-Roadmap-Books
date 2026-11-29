// النهارده: one greeting, one big card for today, one line of context, two tiles, one small level bar.
import { useStore, setUi, touch } from '../sync/store.js';
import { PLAN, PHASES, game, sched, act } from '../lib/game.js';
import { currentDay, dayProgress } from '../game/plan.js';
import { roadmap } from '../game/roadmap.js';
import { today, addDays } from '../game/dates.js';
import { AR, Bx, Icon, fmtDate } from '../lib/ui.jsx';
import { practiceInfo } from './Practice.jsx';

/** "النهارده" / "بكره" / the full date. */
function whenLabel(date) {
  const t = today();
  if (date === t) return 'النهارده';
  if (date === addDays(t, 1)) return 'بكره';
  return fmtDate(date);
}

/** One plain sentence; if he was away it says so instead of a banner. */
function greeting(S, cur) {
  if (cur && S.gap >= 2) return `رجعت بعد ${AR(S.gap)} أيام — ولا يهمك، هنكمّل من يوم ${AR(PLAN.days.indexOf(cur) + 1)}.`;
  const h = new Date().getHours();
  return h < 5 ? 'سهران؟ يلا نبدأ بهدوء.' : h < 12 ? 'صباح الخير. يلا نبدأ.' : h < 18 ? 'أهلاً بيك. يلا نبدأ.' : 'مساء الخير. يلا نبدأ.';
}

function TodayCard({ state, S, cur }) {
  if (!cur) return <section class="card today-card"><h2 class="today-title">خلّصت المرحلة الأولى 🏁</h2><p class="muted">المرحلة الجاية لسه بتتجهّز. شوف إنجازاتك في «أنا».</p></section>;
  const date = S.dates[cur.day], t = today();
  const prev = PLAN.days.filter(d => d.day < cur.day).at(-1);
  const restDay = date > t && prev && state.days[prev.day]?.doneAt === t && state.settings.early !== cur.day;
  const [a, b] = dayProgress(cur, state.days[cur.day], state.settings.blocks);
  const P = cur.problems || cur.redo || [];
  const go = () => setUi({ screen: 'study', viewDay: null, step: null });
  if (restDay) return (
    <section class="card today-card done">
      <h2 class="today-title">خلصت النهارده ✓</h2>
      <p class="muted">{whenLabel(date)}: <Bx t={cur.title} /></p>
      <button class="btn lg wide" onClick={go}>شوف النهارده</button>
      <button class="btn ghost wide" onClick={() => { if (confirm('متأكد؟ الراحة جزء من الخطة — بس لو فايق ومتحمس، يلا.')) act(st => { st.settings.early = cur.day; touch(st.settings); }); }}>ابدأ بكره دلوقتي</button>
    </section>
  );
  const lines = [
    cur.read && ['read', `اقرا ${AR(cur.read[0].to - cur.read[0].from + 1)} صفحة من ${cur.read[0].book === 'lafore' ? 'Lafore' : 'Modern C++'}`],
    P.length > 0 && ['solve', `${AR(P.length)} ${cur.kind === 'review' ? 'مسائل تحلها تاني' : 'مسائل'}`],
    cur.recall?.length > 0 && ['recall', `${AR(cur.recall.length)} أسئلة مراجعة`],
    !cur.read && !P.length && cur.video && ['video', 'فيديو الأسبوع'],
    !cur.read && !P.length && cur.project && ['build', 'المشروع'],
  ].filter(Boolean).slice(0, 3);
  return (
    <section class="card today-card">
      <p class="eyebrow">{whenLabel(date)}</p>
      <h2 class="today-title"><Bx t={cur.title} /></h2>
      <ul class="today-list">{lines.map(([ic, tx]) => <li key={tx}><Icon name={ic} /><span><Bx t={tx} /></span></li>)}</ul>
      {a > 0 && <div class="progress-line" role="progressbar" aria-valuenow={a} aria-valuemax={b}><i style={{ width: `${b ? a / b * 100 : 0}%` }} /></div>}
      <button class="btn seal lg wide go" onClick={go}>{a ? 'كمّل مذاكرة' : 'يلا نذاكر'}</button>
    </section>
  );
}

function Tiles({ state }) {
  const info = practiceInfo(state), due = info.queue.length, open = () => setUi({ screen: 'practice' });
  return (
    <div class="tiles">
      <button class={'card tile' + (due ? ' alert' : '')} onClick={open}>
        <Icon name="redo" size={22} /><span class="tile-t"><b>{due ? `راجع النهارده · ${AR(due)}` : 'مفيش مراجعة'}</b></span>
      </button>
      <button class="card tile" onClick={open}>
        <Icon name="target" size={22} /><span class="tile-t"><b class="num">مسائلك {AR(info.total)} من {AR(info.goal)}</b></span>
      </button>
    </div>
  );
}

function LevelBar({ g }) {
  const pct = Math.max(0, Math.min(100, (g.xp - g.levelFloor) / (g.levelNext - g.levelFloor) * 100));
  return (
    <button class="levelbar" onClick={() => setUi({ screen: 'me' })} aria-label="مستواك">
      <span class="lv num">{AR(g.level)}</span>
      <span class="lb-main"><span class="lb-t">{g.title.name}</span><span class="xp-track"><i style={{ width: pct + '%' }} /></span></span>
      <small class="faint num">{AR(g.levelNext - g.xp)} XP</small>
    </button>
  );
}

export function Journey() {
  const state = useStore(), g = game(state), S = sched(state), cur = currentDay(PLAN, state);
  const R = roadmap(PLAN, PHASES, state, today());
  const idx = cur ? PLAN.days.indexOf(cur) + 1 : PLAN.days.length;
  return (
    <div class="journey">
      <p class="greet">{greeting(S, cur)}</p>
      <TodayCard state={state} S={S} cur={cur} />
      <p class="dayline faint num">يوم {AR(idx)} من {AR(PLAN.days.length)}{R.currentPhase ? ` · المرحلة ${AR(R.currentPhase)}` : ''}</p>
      <Tiles state={state} />
      <LevelBar g={g} />
    </div>
  );
}
