// 🏅 Achievements: title ladder, badge wall, your own real-world rewards, and unlocked themes/sounds.
import { useState } from 'preact/hooks';
import { useStore, touch, update } from '../sync/store.js';
import { game, act } from '../lib/game.js';
import { TITLES, REWARD_RULES, xpForLevel } from '../game/engine.js';
import { AR, Icon, play } from '../lib/ui.jsx';

function RewardForm({ onDone }) {
  const [title, setTitle] = useState(''), [type, setType] = useState('phase'), [value, setValue] = useState(10);
  const save = () => {
    if (!title.trim()) return;
    const id = 'r' + Date.now().toString(36);
    act(st => { st.rewards ||= {}; st.rewards[id] = { title: title.trim(), rule: { type, value: type === 'phase' ? 1 : Number(value) }, created: new Date().toISOString(), u: Date.now() }; });
    onDone();
  };
  return (
    <div class="reward-form">
      <label class="field">المكافأة<input class="input" placeholder="مثلًا: الكيبورد اللي نفسي فيه" value={title} onInput={e => setTitle(e.currentTarget.value)} /></label>
      <div class="row">
        <label class="field" style={{ flex: 1 }}>لما<select class="input" value={type} onChange={e => setType(e.currentTarget.value)}>{Object.entries(REWARD_RULES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        {type !== 'phase' && <label class="field" style={{ width: 110 }}>العدد<input class="input num" type="number" min="1" value={value} onInput={e => setValue(e.currentTarget.value)} /></label>}
      </div>
      <div class="row"><button class="btn seal" onClick={save}>ضيفها</button><button class="btn ghost" onClick={onDone}>إلغاء</button></div>
    </div>
  );
}

export function Achievements() {
  const state = useStore();
  const g = game(state);
  const [adding, setAdding] = useState(false);
  const earned = g.badges.filter(b => b.earned).length;
  const pct = (g.xp - g.levelFloor) / (g.levelNext - g.levelFloor) * 100;
  return (
    <div class="achievements">
      <section class="ach-hero card">
        <div class="medal"><span class="num">{AR(g.level)}</span></div>
        <div class="ach-hero-txt">
          <p class="eyebrow">لقبك دلوقتي</p>
          <h1 class="display">{g.title.name}</h1>
          <div class="lv-line"><div class="xp-track"><i style={{ width: pct + '%' }} /></div><span class="faint num">{AR(g.levelNext - g.xp)} XP للمستوى {AR(g.level + 1)}</span></div>
        </div>
        <ol class="ladder">{TITLES.map(t => <li key={t.name} class={g.level >= t.from ? 'on' : ''}><span>{t.name}</span><small class="num">مستوى {AR(t.from)}</small></li>)}</ol>
      </section>

      <section>
        <div class="sec-head"><h2>البادجات</h2><span class="faint num">{AR(earned)} من {AR(g.badges.length)}</span></div>
        <div class="badge-wall">{g.badges.map(b => (
          <div key={b.id} class={'badge' + (b.earned ? ' on' : '')} title={b.desc}>
            <span class="b-ico">{b.icon}</span><b>{b.name}</b><small>{b.desc}</small>
          </div>))}</div>
      </section>

      <section class="ach-cols">
        <div class="card">
          <div class="sec-head"><h2>مكافآتك الحقيقية</h2>{!adding && <button class="btn sm" onClick={() => setAdding(true)}><Icon name="plus" size={15} />ضيف</button>}</div>
          <p class="faint">حاجات حقيقية هتديها لنفسك. المرشد مش هينسى.</p>
          {adding && <RewardForm onDone={() => setAdding(false)} />}
          <ul class="rewards">{g.rewards.length === 0 && !adding && <li class="faint">لسه مفيش — ضيف أول مكافأة.</li>}
            {g.rewards.map(r => (
              <li key={r.id} class={r.earned ? 'earned' : ''}>
                <span class="r-ico">{r.earned ? '🎁' : '🔒'}</span>
                <div class="r-txt"><b>{r.title}</b><small class="faint">{REWARD_RULES[r.rule.type].label}{r.rule.type !== 'phase' ? ` ${AR(r.target)} ${REWARD_RULES[r.rule.type].unit}` : ''}</small>
                  {!r.earned && r.rule.type !== 'phase' && <div class="r-bar"><i style={{ width: Math.min(100, r.have / r.target * 100) + '%' }} /></div>}</div>
                {r.earned && !r.claimedAt && <button class="btn sm seal" onClick={() => act(st => { st.rewards[r.id].claimedAt = new Date().toISOString(); touch(st.rewards[r.id]); })}>خدتها ✓</button>}
                {r.claimedAt && <span class="chip">اتاخدت</span>}
                <button class="btn ghost icon" aria-label="امسح" onClick={() => confirm('أمسح المكافأة دي؟') && update(st => { st.rewards[r.id].deleted = true; touch(st.rewards[r.id]); })}><Icon name="close" size={15} /></button>
              </li>))}
          </ul>
        </div>
        <div class="card">
          <h2>اتفتحلك</h2>
          <p class="faint">بتتفتح مع المستويات.</p>
          <ul class="unlocks">{g.unlocks.map(u => {
            const active = (u.kind === 'theme' && state.settings.theme === u.id.split(':')[1]) || (u.kind === 'sound' && state.settings.sound === u.id.split(':')[1]);
            return (
              <li key={u.id} class={u.open ? '' : 'locked'}>
                <span class={'u-sw ' + u.id.replace(':', '-')} aria-hidden="true" />
                <div><b>{u.name}</b><small class="faint">{u.kind === 'theme' ? 'ثيم' : u.kind === 'sound' ? 'صوت' : 'شكل'} · مستوى {AR(u.level)}</small></div>
                <span class="spacer" />
                {u.open && u.kind !== 'map' && (active ? <span class="chip">شغال</span> : <button class="btn sm" onClick={() => { update(st => { if (u.kind === 'theme') st.settings.theme = u.id.split(':')[1]; else st.settings.sound = u.id.split(':')[1]; touch(st.settings); }); if (u.kind === 'sound') play(u.id.split(':')[1], 'up', false); }}>استخدمه</button>)}
                {!u.open && <span class="faint">🔒</span>}
              </li>);
          })}</ul>
        </div>
      </section>
    </div>
  );
}
