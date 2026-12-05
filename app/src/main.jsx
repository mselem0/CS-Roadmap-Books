import { render } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import './ui/index.js';
import './ui/base.css';
import './ui/viewer.css';
import './ui/study.css';
import { boot, useStore, ui, setUi, syncStatus, update, getState } from './sync/store.js';
import { PLAN, game } from './lib/game.js';
import { mmss } from './lib/ui.jsx';
import { timerLeft, timerActive, tickTimer } from './study/timer.js';
import { today } from './game/dates.js';
import { Plan } from './screens/Plan.jsx';
import { Today } from './screens/Today.jsx';
import { Sheet, TabBar, Sidebar, TimerPill, NavExtra, lazyView } from './ui/index.js';
import { TABS } from './ui/routes.js';
import { initRouter, openAccount, closeAccount } from './ui/router.js';
import { effectiveTheme } from './game/views.js';
import { Notes } from './screens/Notes.jsx';
import { Me } from './screens/Me.jsx';
import { Practice } from './screens/Practice.jsx';
import { Setup } from './screens/Setup.jsx';

const Study = lazyView(() => import('./screens/Study.jsx').then(m => m.Study), 'page');
const SCREENS = { today: Today, plan: Plan, practice: Practice, notes: Notes };

const applyTheme = theme => {
  const dark = effectiveTheme(theme, window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
};

/** Per-route scroll memory: leaving a page saves its scroll, coming back (tab or back button) restores it. */
const scrollAt = new Map();
let scrollKey = null;
if (typeof window !== 'undefined') window.addEventListener('scroll', () => { if (scrollKey != null) scrollAt.set(scrollKey, window.scrollY); }, { passive: true });
const routeKey = () => [ui.screen, ui.screen === 'plan' ? ui.stage : '', ui.screen === 'plan' ? ui.planDay : '', ui.screen === 'study' ? ui.viewDay : ''].join('/');

/** Running study timer as a pill; tapping returns to the timer's session step. */
function TimerChip() {
  const state = useStore(), [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(id); }, []);
  const t = state.timer;
  if (!timerActive(t)) return null;
  const left = timerLeft(t), over = left < 0, tone = !t.running ? 'paused' : over ? 'over' : '';
  const text = (over ? '+' : '') + mmss(Math.abs(left));
  return <TimerPill text={text} tone={tone} label={`المؤقت ${t.running ? 'شغال' : 'واقف'} · ${text}`} onClick={() => setUi({ screen: 'study', viewDay: t.day, step: t.step })} />;
}

function App() {
  const state = useStore();
  useEffect(() => { const id = setInterval(tickTimer, 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    applyTheme(state.settings.theme);
    if (state.settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)'), f = () => applyTheme('system');
    mq.addEventListener('change', f); return () => mq.removeEventListener('change', f);
  }, [state.settings.theme]);
  const rk = routeKey();
  useLayoutEffect(() => { scrollKey = null; window.scrollTo({ top: scrollAt.get(rk) || 0, left: 0, behavior: 'instant' }); scrollKey = rk; }, [rk]);
  if (!state.settings.start) return <Setup />;
  const pick = id => (id === cur && id === 'plan' ? setUi({ screen: id, stage: null, planDay: null }) : id === cur && id === 'practice' ? setUi({ screen: id, interview: false, company: null }) : setUi({ screen: id })); // tapping the active tab pops to its root
  const cur = SCREENS[ui.screen] || ui.screen === 'study' ? ui.screen : 'today';
  const account = <Sheet open={ui.account} onClose={closeAccount} title="حسابك"><div class="account-sheet"><Me /></div></Sheet>;
  if (cur === 'study') return <div class="shell screen-study"><main class="main" id="main"><Study /></main>{account}</div>;
  const Screen = SCREENS[cur];
  return (
    <div class={'app screen-' + cur}>
      <Sidebar tabs={TABS} current={cur} onSelect={pick} onAccount={openAccount} status={syncStatus()} timer={timerActive(state.timer) ? <TimerChip /> : null} />
      <div class="app-body">
        <NavExtra.Provider value={timerActive(state.timer) ? <TimerChip /> : null}><Screen /></NavExtra.Provider>
        <TabBar tabs={TABS} current={cur} onSelect={pick} />
      </div>
      {account}
    </div>
  );
}

boot(PLAN).then(() => {
  (window.requestIdleCallback || setTimeout)(() => Study.preload());
  initRouter();
  // First run on existing progress: acknowledge what was already earned silently.
  const s = getState();
  if (!s.seen?.init) {
    const g = game(s);
    update(st => { st.seen = { init: true, level: g.level, badges: Object.fromEntries(g.badges.filter(b => b.earned).map(b => [b.id, 'before'])), rewards: {}, u: Date.now() }; });
  }
  render(<App />, document.getElementById('root'));
});

// Offline PWA: the service worker lives next to index.html, so its scope follows the deploy base
// (/app/ on the local tracker, /CS-Roadmap-Books/app/ on GitHub Pages). Never registered in dev.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL;
  window.addEventListener('load', () => { navigator.serviceWorker.register(base + 'sw.js', { scope: base }).catch(() => {}); });
}
