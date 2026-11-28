// ⚙️ Settings dialog: start date, block minutes, Gemini key/model, sound, theme, backup.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, update, touch, getState } from '../sync/store.js';
import { game } from '../lib/game.js';
import { aiStatus } from '../ai/api.js';
import { AR, play } from '../lib/ui.jsx';

export function Settings({ onClose }) {
  const state = useStore(), g = game(state), s = state.settings;
  const dlg = useRef();
  const [start, setStart] = useState(s.start), [blocks, setBlocks] = useState({ ...s.blocks });
  const [ai, setAi] = useState(null), [key, setKey] = useState(''), [model, setModel] = useState(''), [msg, setMsg] = useState('');
  useEffect(() => { dlg.current.showModal(); aiStatus().then(x => { setAi(x); setModel(x.model || ''); }); }, []);
  const themes = g.unlocks.filter(u => u.kind === 'theme' && u.open);
  const save = () => {
    if (!start || Object.values(blocks).some(v => !(v >= 5 && v <= 240))) return setMsg('راجع القيم.');
    update(st => { st.settings.start = start; st.settings.blocks = { read: +blocks.read, solve: +blocks.solve, recall: +blocks.recall }; touch(st.settings); });
    onClose();
  };
  const saveAi = async () => {
    const body = {}; if (key.trim()) body.apiKey = key.trim(); if (model.trim()) body.model = model.trim();
    try { const r = await fetch('/api/ai/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setKey(''); setAi(await aiStatus()); setMsg('اتحفظ ✓ المرشد صاحي.'); } catch (e) { setMsg(e.message || 'مقدرتش أحفظ.'); }
  };
  const exportJson = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' })); a.download = `rehlti-${new Date().toLocaleDateString('en-CA')}.json`; a.click(); };
  return (
    <dialog ref={dlg} onClose={onClose} onClick={e => e.target === dlg.current && dlg.current.close()}>
      <div class="dlg settings">
        <h2 class="display">الإعدادات</h2>
        <section><h3>الخطة</h3>
          <label class="field">تاريخ البداية<input type="date" value={start} onInput={e => setStart(e.currentTarget.value)} /></label>
          <div class="row">{[['read', '📖 قراءة'], ['solve', '🧩 مسائل'], ['recall', '🧠 مراجعة']].map(([k, l]) => <label key={k} class="field" style={{ width: 120 }}>{l} (د)<input class="num" type="number" min="5" max="240" value={blocks[k]} onInput={e => setBlocks({ ...blocks, [k]: e.currentTarget.value })} /></label>)}</div>
          <button class="btn primary" onClick={save}>حفظ</button>
        </section>
        <section><h3>المرشد (Gemini)</h3>
          <p class="faint">{ai ? (ai.configured ? `شغال · ${ai.model || ''} · ${AR(ai.requestsToday || 0)} طلب النهارده` : 'محتاج مفتاح.') : '…'} المفتاح بيتحفظ على الماك بس ومش بيوصل للمتصفح.</p>
          <label class="field">API key<input type="password" autocomplete="off" dir="ltr" placeholder={ai?.configured ? '•••••••• (اكتب جديد لو عايز تغيّره)' : 'AIza…'} value={key} onInput={e => setKey(e.currentTarget.value)} /></label>
          <label class="field">الموديل<input dir="ltr" value={model} onInput={e => setModel(e.currentTarget.value)} /></label>
          <button class="btn" onClick={saveAi}>حفظ المرشد</button>
        </section>
        <section><h3>الشكل والصوت</h3>
          <div class="seg">{themes.map(t => <button key={t.id} class={s.theme === t.id.split(':')[1] ? 'on' : ''} onClick={() => update(st => { st.settings.theme = t.id.split(':')[1]; touch(st.settings); })}>{t.name}</button>)}</div>
          <label class="check"><input type="checkbox" checked={!s.muted} onChange={e => { const on = e.currentTarget.checked; update(st => { st.settings.muted = !on; touch(st.settings); }); if (on) play(s.sound, 'up', false); }} /><span>أصوات الإنجازات</span></label>
          <p class="faint">ثيمات وأصوات تانية بتتفتح مع المستويات.</p>
        </section>
        <section><h3>نسخة احتياطية</h3><p class="faint">التقدم بيتحفظ في <code dir="ltr">tracker-data/progress.json</code> على الماك ومعاه نسخة كل يوم. والنوتس ملفات md في <code dir="ltr">My-Study-Notes/</code>.</p><button class="btn" onClick={exportJson}>صدّر التقدم JSON</button></section>
        {msg && <p class="note-msg">{msg}</p>}
        <div class="row" style={{ justifyContent: 'flex-end' }}><button class="btn ghost" onClick={() => dlg.current.close()}>اقفل</button></div>
      </div>
    </dialog>
  );
}
