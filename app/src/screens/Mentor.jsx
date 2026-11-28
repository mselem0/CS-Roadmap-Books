// 🤖 The mentor: plan-aware chat, a daily/weekly coach card, and the weekly video outline.
import { useState } from 'preact/hooks';
import { useStore, ui, setUi } from '../sync/store.js';
import { PLAN, game } from '../lib/game.js';
import { Chat, useAiStatus, NoKey } from '../ai/Chat.jsx';
import { aiJson, baseContext, chat } from '../ai/api.js';
import { AR, Bx, Icon } from '../lib/ui.jsx';
import { mdToHtml } from '../lib/md.js';

function weekStats(state, week) {
  const days = PLAN.days.filter(d => d.week === week);
  return days.map(d => {
    const s = state.days[d.day] || {};
    return { day: d.day, title: d.title, minutes: s.minutes || 0, levels: Object.values(s.problems || {}).map(p => p.level).filter(Boolean), recall: (d.recall || []).map((q, i) => ({ q, a: s.recall?.[i]?.text || '', grade: s.recall?.[i]?.grade || null })), notesWords: s.notesWords || 0 };
  });
}

function Coach({ state }) {
  const [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const g = game(state);
  async function run() {
    setBusy(true); setErr(null);
    try {
      const cur = g.counters; const week = PLAN.days.find(d => !state.days[d.day]?.doneAt)?.week || 1;
      setRes(await aiJson('coach', baseContext({ week, weekDays: weekStats(state, week), activity: state.activity, freezesUsed: g.streak.used })));
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div class="card coach">
      <p class="eyebrow">الـ Coach</p>
      {!res && <><h3>عايز رأي في أدائك؟</h3><p class="faint">المرشد بيبص على وقتك، ومستوى حلك للمسائل، وإجابات المراجعة، ويقولك ٣ حاجات محددة.</p><button class="btn" disabled={busy} onClick={run}><Icon name="spark" size={16} />{busy ? 'بيحلل…' : 'حلّل أسبوعي'}</button></>}
      {res && <><h3><Bx t={res.headline} /></h3><ol class="tips">{(res.tips || []).map((t, i) => <li key={i}><Bx t={t} /></li>)}</ol>{res.focusTomorrow && <p class="tomorrow">🎯 بكره: <Bx t={res.focusTomorrow} /></p>}<button class="btn ghost sm" onClick={run}>حلّل تاني</button></>}
      {err && <p class="chat-err">{err}</p>}
    </div>
  );
}

function VideoOutline({ state }) {
  const weeks = [...new Set(PLAN.days.map(d => d.week))];
  const w = ui.week && weeks.includes(ui.week) ? ui.week : (PLAN.days.find(d => !state.days[d.day]?.doneAt)?.week || 1);
  const topic = PLAN.days.find(d => d.week === w && d.video)?.video;
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [copied, setCopied] = useState(false);
  async function make() {
    setBusy(true); setErr(null); setText('');
    try {
      await chat({ mode: 'coach', messages: [{ role: 'user', text: `اعملي outline لفيديو يوتيوب الأسبوع ${w} عن: ${topic}. استخدم إجاباتي وملاحظاتي. الشكل: هوك ٣٠ ثانية، الشرح بالرسم، live code، ملخص ٣ نقط. خليه بالمصري ومختصر.` }],
        context: baseContext({ week: w, weekDays: weekStats(state, w) }), onText: (_, full) => setText(full) });
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  async function copy() { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); } setCopied(true); setTimeout(() => setCopied(false), 1600); }
  return (
    <div class="video-outline">
      <div class="seg">{weeks.map(x => <button key={x} class={x === w ? 'on' : ''} onClick={() => setUi({ week: x })}>أسبوع {AR(x)}</button>)}</div>
      {topic && <p class="topic"><Bx t={topic} /></p>}
      <div class="row"><button class="btn seal" disabled={busy} onClick={make}><Icon name="video" size={16} />{busy ? 'بيكتب…' : 'اكتبلي الـ outline'}</button>{text && !busy && <button class="btn ghost" onClick={copy}>{copied ? 'اتنسخ ✓' : 'انسخ'}</button>}</div>
      {err && <p class="chat-err">{err}</p>}
      {text && <div class="card outline-out" dangerouslySetInnerHTML={{ __html: mdToHtml(text) }} />}
    </div>
  );
}

export function Mentor() {
  const state = useStore();
  const st = useAiStatus();
  const tab = ui.mentorTab || 'chat';
  return (
    <div class="mentor">
      <header class="page-head">
        <div><p class="eyebrow">Gemini · بيعرف خطتك ومكانك ومستواك</p><h1 class="display">المرشد</h1></div>
        <div class="seg"><button class={tab === 'chat' ? 'on' : ''} onClick={() => setUi({ mentorTab: 'chat' })}>اسأله</button><button class={tab === 'video' ? 'on' : ''} onClick={() => setUi({ mentorTab: 'video' })}>فيديو الأسبوع</button></div>
      </header>
      {st && !st.configured ? <div class="card"><NoKey /></div> : tab === 'chat' ? (
        <div class="mentor-grid">
          <div class="card chat-card"><Chat mode="chat" persistKey="rehlti-chat-main" intro="اسألني أي حاجة في الخطة: ليه الترتيب ده، أذاكر إيه لو متأخر، أشرحلك مفهوم، أراجع معاك كود…"
            suggestions={['أنا متأخر يومين، أعمل إيه؟', 'ليه بنبدأ بـ C++ مش Python؟', 'اشرحلي الـ pointers بمثال من PHP', 'إيه أهم حاجة في الأسبوع ده؟']}
            getContext={() => baseContext()} /></div>
          <Coach state={state} />
        </div>
      ) : <VideoOutline state={state} />}
    </div>
  );
}
