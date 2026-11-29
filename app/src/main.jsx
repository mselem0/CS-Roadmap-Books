import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './styles/base.css';
import './styles/journey.css';
import './styles/study.css';
import './styles/screens.css';
import './styles/roadmap.css';
import { boot, useStore, ui, setUi, isOnline, update, touch, getState } from './sync/store.js';
import { PLAN, game, rewardCheck } from './lib/game.js';
import { AR, Icon, mmss, toast } from './lib/ui.jsx';
import { timerLeft, timerActive, tickTimer } from './study/timer.js';
import { today } from './game/dates.js';
import { Journey } from './screens/Journey.jsx';
import { Study } from './screens/Study.jsx';
import { Mentor } from './screens/Mentor.jsx';
import { Notes } from './screens/Notes.jsx';
import { Achievements } from './screens/Achievements.jsx';
import { Progress } from './screens/Progress.jsx';
import { Settings } from './screens/Settings.jsx';

const NAV = [
  ['journey', 'الرحلة', 'map'], ['study', 'ذاكر', 'study'], ['mentor', 'المرشد', 'mentor'],
  ['notes', 'النوتس', 'notes'], ['achievements', 'الإنجازات', 'trophy'], ['progress', 'التقدم', 'chart'],
];
const MOBILE_NAV = ['journey', 'study', 'mentor', 'notes', 'achievements'];
const SCREENS = { journey: Journey, study: Study, mentor: Mentor, notes: Notes, achievements: Achievements, progress: Progress };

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

function TopBar({ state, onSettings }) {
  const g = game(state);
  const [, force] = useState(0);
  const [net, setNet] = useState(null);
  useEffect(() => { const id = setInterval(() => force(x => x + 1), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    const loadNet = () => fetch('/api/net').then(r => r.ok ? r.json() : null).then(d => d?.url && setNet(d)).catch(() => {});
    loadNet();
    window.addEventListener('focus', loadNet);
    return () => window.removeEventListener('focus', loadNet);
  }, []);
  const copyNet = async () => {
    if (!net?.url) return;
    try { await navigator.clipboard?.writeText(net.url); } catch { /* ignore */ }
    toast('📱', 'اتنسخ لينك الموبايل والآيباد', net.url);
  };
  const t = state.timer, active = timerActive(t), left = active ? timerLeft(t) : 0;
  const pct = (g.xp - g.levelFloor) / (g.levelNext - g.levelFloor) * 100;
  return (
    <header class="top"><div class="top-in">
      <button class="brand" onClick={() => setUi({ screen: 'journey' })} aria-label="رحلتي — الرئيسية"><span class="seal">ر</span><b>رحلتي</b></button>
      <nav class="nav" aria-label="الشاشات">{NAV.map(([id, label, icon]) => <button key={id} aria-current={ui.screen === id ? 'page' : 'false'} onClick={() => setUi({ screen: id })}><Icon name={icon} size={18} />{label}</button>)}</nav>
      <div class="top-tools">
        {net?.url && <button class="net-pill mono hide-sm" dir="ltr" onClick={copyNet} title={`انسخ لينك الموبايل والآيباد: ${net.url}`}><span>📱 {net.ip}:{net.port}</span><Icon name="copy" size={13} /></button>}
        {active && <button class={'timer-chip num' + (t.running ? '' : ' paused') + (left < 0 ? ' over' : '')} onClick={() => setUi({ screen: 'study', viewDay: t.day, step: t.step })} aria-label="التايمر">{left < 0 ? '+' : ''}{mmss(Math.abs(left))}</button>}
        <span class="stat-mini hide-sm" title="أيام ورا بعض"><Icon name="flame" size={17} style={{ color: 'var(--seal)' }} /><span class="num">{AR(g.streak.current)}</span></span>
        <button class="xp-pill" onClick={() => setUi({ screen: 'achievements' })} aria-label={`المستوى ${g.level}، ${g.xp} XP`}>
          <span class="bar hide-sm"><i style={{ width: pct + '%' }} /></span><span class="num faint hide-sm" style={{ fontSize: 12 }}>{AR(g.xp)} XP</span><span class="lv num">{AR(g.level)}</span>
        </button>
        <span class={'sync-dot' + (isOnline() ? '' : ' off')} title={isOnline() ? 'متزامن مع الماك' : 'مش متصل بالسيرفر — التقدم محفوظ على الجهاز ده'} />
        <button class="btn ghost icon" onClick={onSettings} aria-label="الإعدادات"><Icon name="gear" /></button>
      </div>
    </div></header>
  );
}

function App() {
  const state = useStore();
  const [settings, setSettings] = useState(false);
  useEffect(() => { const id = setInterval(tickTimer, 1000); return () => clearInterval(id); }, []);
  useEffect(() => { document.documentElement.dataset.theme = state.settings.theme || 'paper'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()); }, [state.settings.theme]);
  if (!state.settings.start) return <Setup />;
  const Screen = SCREENS[ui.screen] || Journey;
  return (
    <div class={'shell screen-' + ui.screen}>
      {ui.screen !== 'study' && <TopBar state={state} onSettings={() => setSettings(true)} />}
      <main class="main" id="main"><Screen /></main>
      {ui.screen !== 'study' && <nav class="tabbar" aria-label="الشاشات">{NAV.filter(([id]) => MOBILE_NAV.includes(id)).map(([id, label, icon]) => <button key={id} aria-current={ui.screen === id ? 'page' : 'false'} onClick={() => setUi({ screen: id })}><Icon name={icon} />{label}</button>)}</nav>}
      {settings && <Settings onClose={() => setSettings(false)} />}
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
