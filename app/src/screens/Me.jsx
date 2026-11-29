// أنا: level and badges, one bar per phase, and the settings — all in one calm page.
import { useEffect, useState } from 'preact/hooks';
import { useStore, update, touch, getState } from '../sync/store.js';
import { PLAN, PHASES, game } from '../lib/game.js';
import { roadmap } from '../game/roadmap.js';
import { today } from '../game/dates.js';
import { aiStatus } from '../ai/api.js';
import { AR, Icon, play, toast } from '../lib/ui.jsx';

const setSetting = fn => update(st => { fn(st.settings); touch(st.settings); });

function Level({ g }) {
  const pct = Math.max(0, Math.min(100, (g.xp - g.levelFloor) / (g.levelNext - g.levelFloor) * 100));
  return (
    <section class="card ach-hero">
      <div class="medal"><span class="num">{AR(g.level)}</span></div>
      <div class="ach-hero-txt">
        <p class="eyebrow">لقبك دلوقتي</p>
        <h1 class="display">{g.title.name}</h1>
        <div class="lv-line"><div class="xp-track"><i style={{ width: pct + '%' }} /></div><span class="faint num">{AR(g.levelNext - g.xp)} XP للمستوى {AR(g.level + 1)}</span></div>
      </div>
    </section>
  );
}

function Badges({ g }) {
  const [all, setAll] = useState(false);
  const earned = g.badges.filter(b => b.earned), locked = g.badges.filter(b => !b.earned);
  const shown = all ? g.badges : [...earned, ...locked.slice(0, 3)];
  return (
    <section>
      <div class="sec-head"><h2>البادجات</h2><span class="faint num">{AR(earned.length)} من {AR(g.badges.length)}</span></div>
      <div class="badge-wall">{shown.map(b => (
        <div key={b.id} class={'badge' + (b.earned ? ' on' : '')} title={b.desc}><span class="b-ico">{b.icon}</span><b>{b.name}</b><small>{b.desc}</small></div>))}</div>
      {locked.length > 3 && <button class="btn ghost sm" style={{ marginTop: 'var(--s-3)' }} aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'اعرض اللي معاك والجاي بس' : `شوف كل البادجات (${AR(g.badges.length)})`}</button>}
    </section>
  );
}

function PhaseBars({ state }) {
  const R = roadmap(PLAN, PHASES, state, today());
  return (
    <section class="card">
      <div class="sec-head tight"><h2>تقدمك</h2><span class="faint num">{AR(R.percent)}٪ من الرحلة</span></div>
      <ul class="phase-bars">{R.phases.map(p => (
        <li key={p.id}>
          <div class="pb-head"><span>المرحلة {AR(p.n)} · <bdi>{p.title}</bdi></span><b class="num">{AR(p.percent)}٪</b></div>
          <div class="bar-track" role="progressbar" aria-valuenow={p.percent} aria-valuemax={100}><i style={{ width: p.percent + '%' }} /></div>
        </li>))}
      </ul>
    </section>
  );
}

function Settings({ state }) {
  const s = state.settings, [net, setNet] = useState(null), [ai, setAi] = useState(null);
  const [key, setKey] = useState(''), [model, setModel] = useState(''), [msg, setMsg] = useState('');
  const [blocks, setBlocks] = useState({ ...s.blocks });
  useEffect(() => {
    fetch('/api/net').then(r => (r.ok ? r.json() : null)).then(d => d?.url && setNet(d)).catch(() => {});
    aiStatus().then(x => { setAi(x); setModel(x.model || ''); }).catch(() => {});
  }, []);
  const setBlock = (k, v) => {
    const nb = { ...blocks, [k]: v }; setBlocks(nb);
    if (Object.values(nb).every(x => x >= 5 && x <= 240)) setSetting(st => { st.blocks = { read: +nb.read, solve: +nb.solve, recall: +nb.recall }; });
  };
  const saveAi = async () => {
    const body = {}; if (key.trim()) body.apiKey = key.trim(); if (model.trim()) body.model = model.trim();
    try { const r = await fetch('/api/ai/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setKey(''); setAi(await aiStatus()); setMsg('اتحفظ ✓'); } catch (e) { setMsg(e.message || 'مقدرتش أحفظ.'); }
  };
  const exportJson = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' })); a.download = `rehlti-${new Date().toLocaleDateString('en-CA')}.json`; a.click(); };
  const copyNet = async () => { try { await navigator.clipboard?.writeText(net.url); } catch { /* ignore */ } toast('📱', 'اتنسخ اللينك', net.url); };
  return (
    <section class="card me-settings">
      <h2>الإعدادات</h2>
      <div class="set-row"><span>الشكل</span>
        <div class="seg" role="group">{[['light', 'فاتح'], ['dark', 'غامق']].map(([k, v]) => <button key={k} class={s.theme === k ? 'on' : ''} aria-pressed={s.theme === k} onClick={() => setSetting(st => { st.theme = k; })}>{v}</button>)}</div>
      </div>
      <div class="set-row"><span>الأصوات</span>
        <label class="check"><input type="checkbox" checked={!s.muted} onChange={e => { const on = e.currentTarget.checked; setSetting(st => { st.muted = !on; }); if (on) play(s.sound, 'up', false); }} /><span>الأصوات {s.muted ? 'مقفولة' : 'شغالة'}</span></label>
      </div>
      <label class="field">تاريخ البداية<input type="date" value={s.start || ''} onChange={e => e.currentTarget.value && setSetting(st => { st.start = e.currentTarget.value; })} /></label>
      <div class="row">{[['read', 'قراءة'], ['solve', 'مسائل'], ['recall', 'مراجعة']].map(([k, l]) => <label key={k} class="field blk">{l} (دقيقة)<input class="num" type="number" min="5" max="240" value={blocks[k]} onInput={e => setBlock(k, e.currentTarget.value)} /></label>)}</div>
      <details class="adv"><summary>متقدم</summary>
      <h3>المرشد (Gemini)</h3>
      <p class="faint">{ai ? (ai.configured ? `شغال · ${ai.model || ''}` : 'محتاج مفتاح.') : '…'} المفتاح بيتحفظ على الماك بس.</p>
      <label class="field">API key<input type="password" autocomplete="off" dir="ltr" placeholder={ai?.configured ? '•••••••• (اكتب جديد لو عايز تغيّره)' : 'AIza…'} value={key} onInput={e => setKey(e.currentTarget.value)} /></label>
      <label class="field">الموديل<input dir="ltr" value={model} onInput={e => setModel(e.currentTarget.value)} /></label>
      <div class="row"><button class="btn" onClick={saveAi}>حفظ المرشد</button>{msg && <span class="faint">{msg}</span>}</div>
      </details>
      <h3>نسخة احتياطية والموبايل</h3>
      <p class="faint">التقدم محفوظ في <code dir="ltr">tracker-data/progress.json</code> على الماك ومعاه نسخة كل يوم.</p>
      <div class="row"><button class="btn" onClick={exportJson}>صدّر التقدم JSON</button>{net?.url && <button class="btn" onClick={copyNet}><Icon name="copy" size={16} />لينك الموبايل <bdi class="mono" dir="ltr">{net.ip}:{net.port}</bdi></button>}</div>
    </section>
  );
}

export function Me() {
  const state = useStore(), g = game(state);
  return (
    <div class="me-stack col-narrow">
      <Level g={g} />
      <Badges g={g} />
      <PhaseBars state={state} />
      <Settings state={state} />
    </div>
  );
}
