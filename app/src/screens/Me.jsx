// Account sheet content: profile header, grouped settings, backup, AI, and the danger zone.
import { useEffect, useState } from 'preact/hooks';
import { useStore, update, getState, setUi } from '../sync/store.js';
import { PLAN } from '../lib/game.js';
import { studyWeekdays } from '../game/plan.js';
import { applySetting, setBlocks, setWeekdays, toggleWeekday, setTheme, setMuted, recordedDays, clearDay as clearDayEvidence, resetAllProgress, validateBackup, restoreBackup, todaySummary } from '../game/views.js';
import { today } from '../game/dates.js';
import { aiStatus } from '../ai/api.js';
import { AR, Bx, Icon, play, toast } from '../lib/ui.jsx';
import { ListSection, ListRow, SegmentedControl, Button, ProgressRing } from '../ui/index.js';
import { Field, FieldGroup } from '../ui/extra.jsx';
import { closeAccount } from '../ui/router.js';
import '../ui/account.css';

const setSetting = fn => update(st => applySetting(st, fn));
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const downloadBackup = () => {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' }));
  a.href = url; a.download = `rehlti-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function Header({ state }) {
  const t = todaySummary(PLAN, state);
  return <header class="ac-head">
    <span class="ac-avatar" aria-hidden="true"><Icon name="user" size={30} /></span>
    <div class="ac-who"><h3>رحلتي</h3><p><Bx t={PLAN.title} /></p>
      <p class="ac-plan">{AR(t.completedSessions)} من {AR(PLAN.days.length)} جلسة · {AR(t.passedStages)} مراحل</p></div>
    <ProgressRing value={t.sessionPercent / 100} size={52} stroke={6} label="تقدم الخطة"><span class="num ac-pct">{AR(t.sessionPercent)}%</span></ProgressRing>
  </header>;
}

function Settings({ state }) {
  const s = state.settings, [net, setNet] = useState(null), [ai, setAi] = useState(null);
  const [key, setKey] = useState(''), [model, setModel] = useState(''), [msg, setMsg] = useState('');
  const [blocks, setBlocksDraft] = useState({ ...s.blocks });
  const [weekdays, setWeekdaysDraft] = useState(studyWeekdays(s));
  const importJson = async e => {
    const input = e.currentTarget, file = input.files?.[0]; if (!file) return;
    try { if (file.size > 10_000_000) throw Error('ملف كبير جدًا.'); const data = JSON.parse(await file.text());
      if (!confirm('استرجاع سجل المذاكرة من النسخة؟ هننزّل نسخة من السجل الحالي أولًا. النوتس الخارجية وتعليقاتك الحالية محفوظة.')) return;
      validateBackup(data, file.size);
      downloadBackup(); update(st => restoreBackup(st, data)); toast('✓', 'تم استرجاع السجل', 'راجع تقدمك وأيام المذاكرة.');
    } catch (err) { toast('!', 'تعذر الاسترجاع', err.message); } finally { input.value = ''; }
  };
  useEffect(() => {
    fetch('/api/net').then(r => (r.ok ? r.json() : null)).then(d => d?.url && setNet(d)).catch(() => {});
    aiStatus().then(x => { setAi(x); setModel(x.model || ''); }).catch(() => {});
  }, []);
  const setBlock = (k, v) => { const nb = { ...blocks, [k]: v }; setBlocksDraft(nb); update(st => { setBlocks(st, nb); }); };
  const saveAi = async () => {
    const body = {}; if (key.trim()) body.apiKey = key.trim(); if (model.trim()) body.model = model.trim();
    try { const r = await fetch('/api/ai/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); setKey(''); setAi(await aiStatus()); setMsg('اتحفظ ✓'); } catch (e) { setMsg(e.message || 'مقدرتش أحفظ.'); }
  };
  const resetAiUsage = async () => {
    if (!confirm('تصفّر عداد طلبات Gemini المحلي لليوم؟ ده لا يغيّر رصيدك أو فواتيرك عند Google.')) return;
    try { const r = await fetch('/api/ai/usage/reset', { method: 'POST' }); const result = await r.json(); if (!r.ok) throw new Error(result.error || 'تعذر تصفير العداد.'); setAi(result); setMsg('اتصفّر عداد الطلبات المحلي لليوم.'); }
    catch (e) { setMsg(e.message || 'تعذر تصفير العداد.'); }
  };
  const copyNet = async () => { try { await navigator.clipboard?.writeText(net.url); } catch { /* ignore */ } toast('📱', 'اتنسخ اللينك', net.url); };
  return <>
    <ListSection header="جدول المذاكرة" footer={`الهدف المقترح 3 ساعات. إجمالي تقسيمك الحالي: ${AR(+blocks.read + +blocks.solve + +blocks.recall)} دقيقة.`}>
      <li class="ac-pad">
        <Field label="تاريخ البداية"><input type="date" value={s.start || ''} onChange={e => e.currentTarget.value && setSetting(st => { st.start = e.currentTarget.value; })} /></Field>
        <FieldGroup label="اختار خمسة أيام مذاكرة في الأسبوع">
          <div class="ac-days">{DAYS.map((name, n) => <button key={n} class="chip-btn" aria-pressed={weekdays.includes(n)} onClick={() => setWeekdaysDraft(d => toggleWeekday(d, n))}>{name}</button>)}</div>
        </FieldGroup>
        <Button variant="tinted" size="sm" disabled={weekdays.length !== 5} onClick={() => { update(st => { setWeekdays(st, weekdays); }); toast('✓', 'اتحفظ الجدول', 'تواريخ الإنجاز السابقة محفوظة.'); }}>حفظ الأيام الخمسة ({AR(weekdays.length)}/5)</Button>
        <div class="ac-blocks">{[['read', 'قراءة'], ['solve', 'مسائل'], ['recall', 'مراجعة']].map(([k, l]) => <Field key={k} label={`${l} (دقيقة)`}><input class="num" type="number" inputMode="numeric" min="5" max="240" value={blocks[k]} onInput={e => setBlock(k, e.currentTarget.value)} /></Field>)}</div>
      </li>
    </ListSection>

    <ListSection header="المظهر">
      <li class="ac-pad"><SegmentedControl label="المظهر" items={[{ id: 'system', label: 'تلقائي' }, { id: 'light', label: 'فاتح' }, { id: 'dark', label: 'غامق' }]} value={s.theme || 'system'} onChange={k => update(st => setTheme(st, k))} /></li>
    </ListSection>

    <ListSection header="الصوت">
      <ListRow icon="volume" tone="orange" title="الأصوات" subtitle={s.muted ? 'الأصوات مقفولة' : 'الأصوات شغالة'} aria-label="الأصوات" toggle={{ checked: !s.muted, onChange: on => { update(st => setMuted(st, !on)); if (on) play(s.sound, 'up', false); } }} />
    </ListSection>

    <ListSection header="المساعد الذكي · Gemini" footer="المفتاح بيتحفظ على الماك بس. العداد للتتبع المحلي فقط، ومش هو رصيد Google.">
      <ListRow icon="mentor" tone="blue" title="الحالة" value={ai ? (ai.configured ? `شغال · ${ai.model || ''}` : 'محتاج مفتاح') : '…'} />
      <ListRow icon="chart" tone="plain" title="طلبات النهارده" value={<span class="num">{AR(ai?.requestsToday || 0)}</span>} />
      <li class="ac-pad">
        <Field label="API key"><input type="password" autocomplete="off" dir="ltr" placeholder={ai?.configured ? '•••••••• (اكتب جديد لو عايز تغيّره)' : 'AIza…'} value={key} onInput={e => setKey(e.currentTarget.value)} /></Field>
        <Field label="الموديل"><input dir="ltr" value={model} onInput={e => setModel(e.currentTarget.value)} /></Field>
        <div class="ac-actions"><Button variant="tinted" size="sm" onClick={saveAi}>حفظ المرشد</Button><Button variant="plain" size="sm" disabled={!ai?.requestsToday} onClick={resetAiUsage}>تصفير عداد اليوم</Button></div>
        {msg && <p class="ac-msg" role="status">{msg}</p>}
      </li>
    </ListSection>

    <ListSection header="النسخ الاحتياطي" footer="السجل محفوظ محليًا على الماك ومعاه نسخة يومية.">
      <ListRow icon="copy" tone="plain" title="صدّر التقدم JSON" chevron onClick={downloadBackup} />
      <li class="row"><label class="row-hit ac-file"><span class="row-icon plain"><Icon name="redo" size={20} /></span><span class="row-main"><span class="row-title"><Bx t={"استرجاع نسخة JSON"} /></span></span><Icon name="chevron" size={16} class="row-chev" /><input type="file" accept="application/json,.json" hidden onChange={importJson} /></label></li>
      {net?.url && <ListRow icon="live" tone="plain" title="لينك الموبايل" value={<bdi class="mono" dir="ltr">{net.ip}:{net.port}</bdi>} chevron onClick={copyNet} />}
    </ListSection>
  </>;
}

function Danger({ state }) {
  const recorded = recordedDays(PLAN, state);
  const clearDay = day => {
    if (!confirm(`تمسح تسجيلات يوم ${AR(day.sequence || day.day)}؟ القراءة والمسائل وتقييمات المراجعة والكويز هيتلغوا. وقت المذاكرة والنوتس هيفضلوا محفوظين.`)) return;
    update(st => clearDayEvidence(st, day));
    toast('✓', 'اتمسح تسجيل اليوم', 'تقدر تسجّله من جديد من الخطة.');
  };
  const reset = () => {
    if (!confirm('تصفّر تقدم المذاكرة كله؟ كل تسجيلات الأيام والمسائل والتمرين والمقابلات وتجهيزاتها ووقت الاستخدام وXP هيتصفّروا. النوتس وتعليقات الكتب والإعدادات هيفضلوا. هننزّل نسخة JSON من السجل قبل التصفير.')) return;
    downloadBackup();
    update(st => resetAllProgress(st));
    setUi({ viewDay: null, step: null });
    toast('✓', 'اتصفّر التقدم', 'تقدر تبدأ تسجيل مذاكرتك من أول يوم.');
  };
  return <>
    <ListSection header={`منطقة الخطر · الأيام المسجّلة (${AR(recorded.length)})`} footer={recorded.length ? 'مسح اليوم بيلغي تسجيلاته بس؛ النوتس ووقت المذاكرة بيفضلوا.' : 'مفيش إنجازات أيام مسجّلة لسه.'} class="ac-danger">
      {recorded.map(day => <li class="row" key={day.day}><div class="row-hit static">
        <span class="row-main"><span class="row-title">يوم {AR(day.sequence || day.day)} · <Bx t={day.title} /></span></span>
        <button class="chip-btn" onClick={() => { setUi({ screen: 'study', viewDay: day.day, step: null }); closeAccount(); }}>افتح</button>
        <button class="chip-btn danger" onClick={() => clearDay(day)} aria-label={`مسح تسجيلات يوم ${AR(day.sequence || day.day)}`}>مسح</button>
      </div></li>)}
    </ListSection>
    <ListSection footer="يمسح إنجازات الخطة والتمارين ووقت المذاكرة وXP، مع تنزيل نسخة احتياطية أولًا. النوتس وتعليقات الكتب والإعدادات تفضل محفوظة.">
      <ListRow icon="trash" tone="red" destructive title="تصفير تقدم المذاكرة كله" onClick={reset} />
    </ListSection>
  </>;
}

export function Me() {
  const state = useStore();
  return <div class="ac-stack"><Header state={state} /><Settings state={state} /><Danger state={state} /></div>;
}
