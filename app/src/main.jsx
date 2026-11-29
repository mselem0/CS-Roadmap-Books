import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './styles/base.css';
import './styles/journey.css';
import './styles/study.css';
import './styles/screens.css';
import './styles/practice.css';
import { boot, useStore, ui, setUi, isOnline, update, touch, getState } from './sync/store.js';
import { PLAN, game, rewardCheck } from './lib/game.js';
import { AR, Icon, mmss } from './lib/ui.jsx';
import { timerLeft, timerActive, tickTimer } from './study/timer.js';
import { today } from './game/dates.js';
import { Journey } from './screens/Journey.jsx';
import { Study } from './screens/Study.jsx';
import { Notes } from './screens/Notes.jsx';
import { Me } from './screens/Me.jsx';
import { Practice } from './screens/Practice.jsx';

// Four places. Study is full-screen and is entered from the home call-to-action.
const NAV = [['journey', 'النهارده', 'map'], ['practice', 'تمرّن', 'target'], ['notes', 'نوتسي', 'notes'], ['me', 'أنا', 'trophy']];
const SCREENS = { journey: Journey, study: Study, practice: Practice, notes: Notes, me: Me };
const screenOf = id => (SCREENS[id] ? id : 'journey'); // old routes (more, mentor, achievements, progress, settings) fall back to home

function Setup() {
  const [d, setD] = useState(today());
  return (
    <div class="setup">
      <div class="setup-card card">
        <span class="seal-big display">ر</span>
        <p class="eyebrow">{PLAN.title}</p>
        <h1 class="display">قبل ما نمشي…</h1>
        <p class="muted">الرحلة ٥ مناطق، أولها قرية <bdi dir="ltr">C++</bdi>: {AR(PLAN.days.length)} محطة في ٧ أسابيع. كل يوم: قراءة، ومسائل، ومراجعة — وكل يوم بيقرّبك من آخر المرحلة.</p>
        <label class="field">هتبدأ إمتى؟<input type="date" value={d} onInput={e => setD(e.currentTarget.value)} /></label>
        <button class="btn seal lg wide" onClick={() => d && update(s => { s.settings.start = d; touch(s.settings); })}>ابدأ الرحلة</button>
      </div>
    </div>
  );
}

function TopBar({ state }) {
  const [, force] = useState(0);
  useEffect(() => { const id = setInterval(() => force(x => x + 1), 1000); return () => clearInterval(id); }, []);
  const t = state.timer, active = timerActive(t), left = active ? timerLeft(t) : 0, cur = screenOf(ui.screen);
  return (
    <header class="top"><div class="top-in">
      <button class="brand" onClick={() => setUi({ screen: 'journey' })} aria-label="رحلتي — النهارده"><span class="seal">ر</span><b>رحلتي</b></button>
      <nav class="nav" aria-label="الشاشات">{NAV.map(([id, label, icon]) => <button key={id} aria-current={cur === id ? 'page' : 'false'} onClick={() => setUi({ screen: id })}><Icon name={icon} size={18} />{label}</button>)}</nav>
      <div class="top-tools">
        {!isOnline() && <span class="offline-note" title="مش متصل بالسيرفر — التقدم محفوظ على الجهاز ده">أوفلاين</span>}
        {active && <button class={'timer-chip num' + (t.running ? '' : ' paused') + (left < 0 ? ' over' : '')} onClick={() => setUi({ screen: 'study', viewDay: t.day, step: t.step })} aria-label="التايمر">{left < 0 ? '+' : ''}{mmss(Math.abs(left))}</button>}
      </div>
    </div></header>
  );
}

function App() {
  const state = useStore();
  useEffect(() => { const id = setInterval(tickTimer, 1000); return () => clearInterval(id); }, []);
  useEffect(() => { document.documentElement.dataset.theme = state.settings.theme === 'dark' ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()); }, [state.settings.theme]);
  if (!state.settings.start) return <Setup />;
  const cur = screenOf(ui.screen), Screen = SCREENS[cur];
  return (
    <div class={'shell screen-' + cur}>
      {cur !== 'study' && <TopBar state={state} />}
      <main class="main" id="main"><Screen /></main>
      {cur !== 'study' && <nav class="tabbar" aria-label="الشاشات">{NAV.map(([id, label, icon]) => <button key={id} aria-current={cur === id ? 'page' : 'false'} onClick={() => setUi({ screen: id })}><Icon name={icon} />{label}</button>)}</nav>}
    </div>
  );
}

boot(PLAN).then(() => {
  // First run on existing progress: acknowledge what was already earned silently.
  const s = getState();
  if (!s.seen?.init) {
    const g = game(s);
    update(st => { st.seen = { init: true, level: g.level, badges: Object.fromEntries(g.badges.filter(b => b.earned).map(b => [b.id, 'before'])), rewards: {}, u: Date.now() }; });
  } else rewardCheck();
  render(<App />, document.getElementById('root'));
});
