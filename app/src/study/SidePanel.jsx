// The one panel beside the book: 📝 notes / 🤖 mentor. Resizable on desktop, a bottom sheet on phones.
import { useRef, useState } from 'preact/hooks';
import { ui, setUi, useStore, update } from '../sync/store.js';
import { Icon, Bx, AR } from '../lib/ui.jsx';
import { dayTemplate, legacyTemplate } from '../editor/template.js';
import { baseContext } from '../ai/api.js';
import { PLAN } from '../lib/game.js';
import { act } from '../lib/game.js';
import { touch } from '../sync/store.js';
import { toggleFocusItem } from '../game/views.js';
import { dayProblems } from '../game/plan.js';
import { SegmentedControl } from '../ui/components.jsx';
import { lazyView } from '../ui/lazy.jsx';
const NoteEditor = lazyView(() => import('../editor/NoteEditor.jsx').then(m => m.NoteEditor), 'panel');
const Chat = lazyView(() => import('../ai/Chat.jsx').then(m => m.Chat), 'panel');
import { StudySheet } from '../ui/study-kit.jsx';
import { SolveStep } from './Problems.jsx';
import { RecallStep } from './Recall.jsx';

function FocusCard({ day }) {
  const state = useStore();
  const items = state.days[day.day]?.items || {};
  const r = day.read?.[0];
  const [open, setOpen] = useState(true);
  if (!r) return null;
  const toggle = k => update(st => toggleFocusItem(st, day.day, k));
  return (
    <div class={'focus-card' + (open ? ' open' : '')}>
      <button class="fc-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span class="fc-range"><b>النهارده:</b> من <Bx t={r.start} /> لحد <Bx t={r.stop} /></span>
        <span class="fc-chev" aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && <div class="fc-body">
        {(day.focus || []).map((f, i) => <label key={i} class={'fc-item' + (items['f' + i] ? ' on' : '')}><input type="checkbox" checked={Boolean(items['f' + i])} onChange={() => toggle('f' + i)} /><span><Bx t={f} /></span></label>)}
        {(day.skim || []).map((f, i) => <p key={'s' + i} class="fc-skim">⏩ <Bx t={f} /></p>)}
        {day.note && <p class="fc-skim">💡 <Bx t={day.note} /></p>}
      </div>}
    </div>
  );
}

export function SidePanel({ day, pageText, floating, showFocus, narrow }) {
  const drag = useRef(null);
  const state = useStore();
  const tabs = [{ id: 'notes', label: 'نوتس' }, { id: 'ai', label: 'المرشد' },
    ...(dayProblems(day).length ? [{ id: 'solve', label: 'مسائل' }] : []),
    ...((day.recall || []).length ? [{ id: 'recall', label: 'راجع' }] : [])];
  const tab = tabs.some(t => t.id === ui.panel) ? ui.panel : 'notes';
  const openKey = floating ? 'floatOpen' : 'panelOpen';
  const book = PLAN.books[day.read?.[0]?.book] || '';
  const words = state.days[day.day]?.notesWords || 0;
  const onWords = n => { const s = state.days[day.day] || {}; if ((s.notesWords || 0) !== n) act(st => { const d = st.days[day.day] ||= {}; d.notesWords = n; touch(d); }); };
  const startDrag = e => {
    drag.current = { x: e.clientX, w: ui.panelW };
    const move = ev => { const dx = ev.clientX - drag.current.x; setUi({ panelW: Math.max(320, Math.min(760, drag.current.w + dx)) }); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  const content = <>
    {showFocus && tab === 'notes' && <FocusCard day={day} />}
    {tab === 'notes' && <NoteEditor vol={PLAN.id} day={day.day} template={dayTemplate(day)} legacy={legacyTemplate(day, book)} onWords={onWords} compact />}
    {tab === 'ai' && <Chat mode="page" persistKey={`rehlti-chat-day-${day.day}`} canAddToNotes
      intro="أنا شايف نفس الصفحة اللي قدامك. اسألني عن أي سطر، أو اطلب مثال تاني، أو قولي اشرحلي بالبلدي."
      suggestions={['اشرحلي الصفحة دي ببساطة', 'إديني مثال كود صغير', 'إيه أهم 3 حاجات هنا؟']}
      getContext={() => baseContext({ dayNum: day.day, pageText: pageText?.current || '' })} />}
    {tab === 'solve' && <div class="sp-scroll"><SolveStep day={day} /></div>}
    {tab === 'recall' && <div class="sp-scroll"><RecallStep day={day} /></div>}
  </>;
  if (narrow) return (
    <StudySheet detent={ui.sheet || 'peek'} onDetent={d => setUi({ sheet: d })} tabs={tabs} tab={tab} onTab={id => setUi({ panel: id })}
      status={tab === 'notes' && words > 0 ? <span class="num">{AR(words)} كلمة</span> : null}>
      <div class="sp-body">{content}</div>
    </StudySheet>
  );
  if (!ui[openKey]) return (
    <div class="panel-dock">
      <button class="dock-btn" onClick={() => setUi({ [openKey]: true, panel: 'notes' })} aria-label="افتح النوتس"><Icon name="notes" /></button>
      <button class="dock-btn" onClick={() => setUi({ [openKey]: true, panel: 'ai' })} aria-label="افتح المرشد"><Icon name="mentor" /></button>
    </div>
  );
  return (
    <aside class={'side-panel' + (floating ? ' floating' : '')} style={{ '--w': ui.panelW + 'px' }}>
      <div class="sp-resize" onPointerDown={startDrag} aria-hidden="true" />
      <div class="sp-tabs">
        <SegmentedControl items={tabs} value={tab} onChange={id => setUi({ panel: id })} label="أقسام اللوحة" />
        <span class="spacer" />
        <button class="dock-btn sm" onClick={() => setUi({ [openKey]: false })} aria-label="اقفل اللوحة"><Icon name="close" size={18} /></button>
      </div>
      <div class="sp-body">{content}</div>
    </aside>
  );
}
