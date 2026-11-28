// The one panel beside the book: 📝 notes / 🤖 mentor. Resizable on desktop, a bottom sheet on phones.
import { useRef, useState } from 'preact/hooks';
import { ui, setUi, useStore, update } from '../sync/store.js';
import { Icon, Bx } from '../lib/ui.jsx';
import { NoteEditor } from '../editor/NoteEditor.jsx';
import { dayTemplate, legacyTemplate } from '../editor/template.js';
import { Chat } from '../ai/Chat.jsx';
import { baseContext } from '../ai/api.js';
import { PLAN } from '../lib/game.js';
import { act } from '../lib/game.js';
import { dayState, touch } from '../sync/store.js';

function FocusCard({ day }) {
  const state = useStore();
  const items = state.days[day.day]?.items || {};
  const r = day.read?.[0];
  const [open, setOpen] = useState(true);
  if (!r) return null;
  const toggle = k => update(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.items ||= {}; if (d.items[k]) delete d.items[k]; else d.items[k] = 'focus'; touch(d); });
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

export function SidePanel({ day, pageText, floating, showFocus }) {
  const drag = useRef(null);
  const tab = ui.panel || 'notes';
  const openKey = floating ? 'floatOpen' : 'panelOpen';
  const book = PLAN.books[day.read?.[0]?.book] || '';
  const onWords = n => { const s = dayState(day.day); if ((s.notesWords || 0) !== n) act(st => { const d = st.days[day.day] ||= {}; d.notesWords = n; touch(d); }); };
  const startDrag = e => {
    drag.current = { x: e.clientX, w: ui.panelW };
    const move = ev => { const dx = ev.clientX - drag.current.x; setUi({ panelW: Math.max(320, Math.min(760, drag.current.w + dx)) }); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  if (!ui[openKey]) return (
    <div class="panel-dock">
      <button class="btn ghost icon" onClick={() => setUi({ [openKey]: true, panel: 'notes' })} aria-label="افتح النوتس"><Icon name="notes" /></button>
      <button class="btn ghost icon" onClick={() => setUi({ [openKey]: true, panel: 'ai' })} aria-label="افتح المرشد"><Icon name="mentor" /></button>
    </div>
  );
  return (
    <aside class={'side-panel' + (floating ? ' floating' : '')} style={{ '--w': ui.panelW + 'px' }}>
      <div class="sp-resize" onPointerDown={startDrag} aria-hidden="true" />
      <div class="sp-tabs">
        <div class="seg">
          <button class={tab === 'notes' ? 'on' : ''} onClick={() => setUi({ panel: 'notes' })}><Icon name="notes" size={15} /> نوتس</button>
          <button class={tab === 'ai' ? 'on' : ''} onClick={() => setUi({ panel: 'ai' })}><Icon name="mentor" size={15} /> المرشد</button>
        </div>
        <span class="spacer" />
        <button class="btn ghost icon" onClick={() => setUi({ [openKey]: false })} aria-label="اقفل اللوحة"><Icon name="close" size={18} /></button>
      </div>
      <div class="sp-body">
        {showFocus && tab === 'notes' && <FocusCard day={day} />}
        {tab === 'notes'
          ? <NoteEditor vol={PLAN.id} day={day.day} template={dayTemplate(day)} legacy={legacyTemplate(day, book)} onWords={onWords} compact />
          : <Chat mode="page" persistKey={`rehlti-chat-day-${day.day}`} canAddToNotes
              intro="أنا شايف نفس الصفحة اللي قدامك. اسألني عن أي سطر، أو اطلب مثال تاني، أو قولي اشرحلي بالبلدي."
              suggestions={['اشرحلي الصفحة دي ببساطة', 'إديني مثال كود صغير', 'إيه أهم ٣ حاجات هنا؟']}
              getContext={() => baseContext({ dayNum: day.day, pageText: pageText?.current || '' })} />}
      </div>
    </aside>
  );
}
