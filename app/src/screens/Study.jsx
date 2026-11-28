// 📖 Study mode: Read → Solve → Recall (or the day's own steps), with the block timer,
// the book + side panel, and the "done for today" screen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, ui, setUi, touch, update } from '../sync/store.js';
import { PLAN, BY_NUM, act, game, sched } from '../lib/game.js';
import { steps, stepDone, stepProgress, currentDay, dayDone } from '../game/plan.js';
import { today } from '../game/dates.js';
import { AR, Bx, Icon, mmss, mins, fmtDate } from '../lib/ui.jsx';
import { Viewer } from '../study/Viewer.jsx';
import { SidePanel } from '../study/SidePanel.jsx';
import { SolveStep, Check } from '../study/Problems.jsx';
import { RecallStep } from '../study/Recall.jsx';
import { startTimer, toggleTimer, stopTimer, extendTimer, timerActive, timerLeft, setBlockEndHandler } from '../study/timer.js';

const KIND = { study: 'مذاكرة', practice: 'يوم مسائل', review: 'مراجعة + فيديو', project: 'يوم المشروع' };

function BlockEnd({ info, onClose }) {
  const { day, step, next } = info;
  return (
    <div class="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="card celebrate" role="dialog" aria-modal="true">
        <span class="glyph">⏰</span>
        <h2 class="display">خلص وقت {step.label}</h2>
        <p class="muted">{next ? `الخطة بتقول ننقل لـ «${next.label}» دلوقتي. لو في نص فكرة، خد ١٠ دقايق كمان.` : 'ده آخر بلوك النهارده — قفّل اللي في إيدك.'}</p>
        <div class="row" style={{ justifyContent: 'center' }}>
          {next && <button class="btn seal" onClick={() => { setUi({ step: next.id, viewDay: day }); startTimer(day, next.id); onClose(); }}>انقل لـ {next.label}</button>}
          <button class="btn" onClick={() => { extendTimer(10); onClose(); }}>+١٠ دقايق</button>
          <button class="btn ghost" onClick={onClose}>تمام</button>
        </div>
      </div>
    </div>
  );
}

function TimerBox({ day, step, state }) {
  const t = state.timer, mine = timerActive(t) && t.day === day.day && t.step === step.id;
  const [, f] = useState(0);
  useEffect(() => { if (!mine) return; const id = setInterval(() => f(x => x + 1), 1000); return () => clearInterval(id); }, [mine]);
  if (!mine) return <button class="sb-timer idle" onClick={() => startTimer(day.day, step.id)} title={`ابدأ بلوك ${step.label}`}><Icon name="play" size={14} /><span class="num">{AR(step.min)} د</span></button>;
  const left = timerLeft(t), pct = Math.max(0, Math.min(100, (1 - left / t.blockMs) * 100));
  return (
    <div class={'sb-timer' + (t.running ? '' : ' paused') + (left < 0 ? ' over' : '')}>
      <svg viewBox="0 0 36 36" class="ring" aria-hidden="true"><circle cx="18" cy="18" r="15.5" /><circle cx="18" cy="18" r="15.5" class="fg" style={{ strokeDashoffset: 97.4 * (1 - pct / 100) }} /></svg>
      <span class="clock num">{left < 0 ? '+' : ''}{mmss(Math.abs(left))}</span>
      <button class="sb-ico" onClick={toggleTimer} aria-label={t.running ? 'إيقاف مؤقت' : 'كمّل'}><Icon name={t.running ? 'pause' : 'play'} size={15} /></button>
      <button class="sb-ico" onClick={stopTimer} aria-label="إنهاء البلوك"><Icon name="close" size={14} /></button>
    </div>
  );
}

function StudyBar({ day, list, step, state }) {
  const ds = day && state.days[day.day];
  const date = day && sched(state).dates[day.day], when = date && fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <header class="study-bar">
      <button class="sb-back" onClick={() => setUi({ screen: 'journey' })} aria-label="ارجع للرئيسية"><span aria-hidden="true">→</span><Icon name="study" size={18} /></button>
      {day && <div class="sb-title"><small class="num">يوم {AR(day.day)} · {KIND[day.kind]}{when && ` · ${when}`}</small><b><Bx t={day.title} /></b></div>}
      {list && <nav class="sb-steps" aria-label="خطوات اليوم">{list.map(st => {
        const [a, b] = stepProgress(day, ds, st), done = stepDone(day, ds, st);
        return <button key={st.id} class={'pill' + (st.id === step.id ? ' on' : '') + (done ? ' done' : '')} aria-current={st.id === step.id ? 'step' : 'false'} onClick={() => setUi({ step: st.id, viewDay: ui.viewDay })}>
          {done ? <Icon name="check" size={14} /> : <Icon name={st.icon} size={14} />}<span>{st.label}</span>{!done && b > 1 && <small class="num">{AR(a)}/{AR(b)}</small>}
        </button>;
      })}</nav>}
      <span class="spacer" />
      {day && step && <TimerBox day={day} step={step} state={state} />}
    </header>
  );
}

function ReadStep({ day, state, pageText, narrow }) {
  const s = state.days[day.day] || {};
  const pages = (day.readPages || []).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
  const setPage = n => update(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.read ||= {}; d.read.page = n; touch(d); });
  const readDone = el => act(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.read ||= {}; d.read.done = true; touch(d); }, el);
  return (
    <div class="read">
      <Viewer pdf={PLAN.pdf} pages={pages} page={s.read?.page || 0} onPage={setPage} done={s.read?.done}
        onLastPage={readDone} onText={t => { pageText.current = t; }}
        onAddToNote={async line => { const { insertIntoNote } = await import('../editor/NoteEditor.jsx'); setUi({ panelOpen: true, floatOpen: true, panel: 'notes' }); insertIntoNote(`\n${line}\n`); }}
        onCrop={async blob => { const { insertImageIntoNote } = await import('../editor/NoteEditor.jsx'); setUi({ panelOpen: true, floatOpen: true, panel: 'notes' }); setTimeout(() => insertImageIntoNote(PLAN.id, day.day, blob), 250); }} />
    </div>
  );
}

function DoneToday({ prev, next, state }) {
  const g = game(state), s = state.days[prev.day] || {};
  const solved = Object.values(s.problems || {}).filter(p => p.level).length;
  const xp = g.ledger.filter(e => e.day === prev.day).reduce((a, e) => a + e.xp, 0);
  return (
    <div class="done-today">
      <div class="stamp display" aria-hidden="true">تم</div>
      <p class="eyebrow">يوم {AR(prev.day)} خلص ✓</p>
      <h1 class="display">خلّصت النهارده.</h1>
      <div class="kpis">
        <div><b class="num">+{AR(xp)}</b><span>XP</span></div>
        <div><b class="num">{mins(s.minutes || 0)}</b><span>مذاكرة</span></div>
        <div><b class="num">{AR(solved)}</b><span>مسائل</span></div>
        <div><b class="num">🔥 {AR(g.streak.current)}</b><span>ورا بعض</span></div>
      </div>
      <div class="card next-card"><p class="eyebrow">بكره · {fmtDate(sched(state).dates[next.day])}</p><h2><Bx t={next.title} /></h2><p class="faint">{KIND[next.kind]}</p></div>
      <p class="muted">اللي ذاكرته محتاج نوم عشان يثبت. اكتب سطرين في النوتس لو لسه في دماغك حاجة.</p>
      <div class="row" style={{ justifyContent: 'center' }}>
        <button class="btn primary" onClick={() => setUi({ screen: 'journey' })}>ارجع للرئيسية</button>
        <button class="btn ghost" onClick={() => { if (confirm('متأكد؟ الراحة جزء من الخطة — بس لو فايق ومتحمس، يلا.')) act(st => { st.settings.early = next.day; touch(st.settings); }); }}>ابدأ بكره دلوقتي</button>
      </div>
    </div>
  );
}

export function Study() {
  const state = useStore();
  const pageText = useRef('');
  const [blockEnd, setBlockEnd] = useState(null);
  const [narrow, setNarrow] = useState(window.innerWidth < 1000);
  useEffect(() => { setBlockEndHandler(setBlockEnd); const r = () => setNarrow(window.innerWidth < 1000); window.addEventListener('resize', r); return () => { setBlockEndHandler(null); window.removeEventListener('resize', r); }; }, []);

  const cur = currentDay(PLAN, state);
  if (!cur && !ui.viewDay) return <div class="study"><StudyBar state={state} /><div class="done-today"><h1 class="display">🏁 خلّصت المرحلة</h1><p class="muted">ارجع للرئيسية وشوف إنجازاتك.</p></div></div>;
  const prev = cur && PLAN.days.filter(d => d.day < cur.day).at(-1);
  const showDone = !ui.viewDay && prev && state.days[prev.day]?.doneAt === today() && sched(state).dates[cur.day] > today() && state.settings.early !== cur.day;
  if (showDone) return <div class="study"><StudyBar state={state} /><DoneToday prev={prev} next={cur} state={state} /></div>;

  const day = (ui.viewDay && BY_NUM.get(ui.viewDay)) || cur;
  const ds = state.days[day.day];
  const list = steps(day, state.settings.blocks);
  const step = list.find(s => s.id === ui.step) || list.find(s => !stepDone(day, ds, s)) || list[list.length - 1];
  const isRead = step.id === 'read';
  const notCurrent = cur && day.day !== cur.day;

  return (
    <div class={'study' + (isRead ? ' reading' : '')}>
      <StudyBar day={day} list={list} step={step} state={state} />
      {notCurrent && <div class="banner">بتتفرج على يوم {AR(day.day)}{dayDone(day, ds, state.settings.blocks) ? ' (خلصان)' : ''} — <button class="link" onClick={() => setUi({ viewDay: null, step: null })}>ارجع ليومك ({AR(cur.day)})</button></div>}
      <div class={'study-body' + (ui.panelOpen ? ' with-panel' : '')} style={{ '--w': ui.panelW + 'px' }}>
        <section class="study-main">
          {isRead && <ReadStep day={day} state={state} pageText={pageText} narrow={narrow} />}
          {!isRead && <div class="col">
            <h1 class="col-title"><Bx t={day.title} /></h1>
            {step.id === 'solve' && <SolveStep day={day} />}
            {step.id === 'recall' && <RecallStep day={day} />}
            {step.id === 'build' && <div class="build"><p class="lede">{(day.focus || []).join(' — ')}</p>{(day.project || []).map((t, i) => <Check key={i} day={day} id={'pj' + i}><Bx t={t} /></Check>)}</div>}
            {step.id === 'video' && <div class="video-step"><div class="card"><p class="eyebrow">موضوع فيديو الأسبوع</p><h2><Bx t={day.video} /></h2><p class="faint">الشكل: ٣٠ ثانية المشكلة ← الشرح بالرسم ← live code ← ملخص في ٣ نقط. متصرفش أكتر من ساعة ونص.</p><button class="btn" onClick={() => setUi({ screen: 'mentor', mentorTab: 'video', week: day.week })}><Icon name="mentor" size={16} />اعمل outline مع المرشد</button></div><Check day={day} id="video">🎥 سجّلت فيديو الأسبوع</Check></div>}
            <div class="step-foot">{list[list.indexOf(step) + 1] && <button class="btn ghost" onClick={() => setUi({ step: list[list.indexOf(step) + 1].id, viewDay: ui.viewDay })}>الخطوة الجاية ←</button>}</div>
          </div>}
        </section>
        <SidePanel day={day} pageText={pageText} floating={!isRead || narrow} showFocus={isRead} />
      </div>
      {blockEnd && <BlockEnd info={blockEnd} onClose={() => setBlockEnd(null)} />}
    </div>
  );
}
