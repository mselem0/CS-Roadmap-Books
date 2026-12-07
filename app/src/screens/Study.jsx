// 📖 Study mode: Read Solve Recall (or the day's own steps), with the block timer,
// the book + side panel, and the "done for today" screen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore, ui, setUi, touch } from '../sync/store.js';
import { PLAN, BY_NUM, act, game, sched } from '../lib/game.js';
import { steps, stepDone, stepProgress, currentDay } from '../game/plan.js';
import { today } from '../game/dates.js';
import { AR, Bx, Icon, mmss, mins, fmtDate } from '../lib/ui.jsx';
import { Button, Card, Parts } from '../ui/components.jsx';
import { IconButton } from '../ui/extra.jsx';
import { lazyView } from '../ui/lazy.jsx';
const Viewer = lazyView(() => import('../study/Viewer.jsx').then(m => m.Viewer), 'doc');
import { WidgetHost } from '../lab/widgets/WidgetHost.jsx';
import { SidePanel } from '../study/SidePanel.jsx';
import { SolveStep, Check, pUrl } from '../study/Problems.jsx';
import { RecallStep } from '../study/Recall.jsx';
import { Focus } from '../study/Focus.jsx';
import { startTimer, toggleTimer, stopTimer, extendTimer, timerActive, timerLeft, setBlockEndHandler } from '../study/timer.js';

const KIND = { study: 'مذاكرة', practice: 'يوم مسائل', review: 'مراجعة + فيديو', project: 'يوم المشروع', lesson: 'جلسة تطبيق' };

function BlockEnd({ info, onClose }) {
  const { day, step, next } = info;
  return (
    <div class="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <Card class="celebrate sheet-card" role="dialog" aria-modal="true" aria-label={`خلص وقت ${step.label}`}>
        <span class="glyph" aria-hidden="true"><Icon name="clock" size={30} /></span>
        <h2>خلص وقت {step.label}</h2>
        <p class="muted">{next ? `الخطة بتقول ننقل لـ «${next.label}» دلوقتي. لو في نص فكرة، خد ${AR(10)} دقايق كمان.` : 'ده آخر بلوك النهارده — قفّل اللي في إيدك.'}</p>
        <div class="sc-actions">
          {next && <Button block onClick={() => { setUi({ step: next.id, viewDay: day }); startTimer(day, next.id); onClose(); }}>انقل لـ {next.label}</Button>}
          <Button variant="tinted" block onClick={() => { extendTimer(10); onClose(); }}>+{AR(10)} دقايق</Button>
          <Button variant="plain" block onClick={onClose}>تمام</Button>
        </div>
      </Card>
    </div>
  );
}

function TimerBox({ day, step, state, onFocus }) {
  const t = state.timer, mine = timerActive(t) && t.day === day.day && t.step === step.id;
  const [, f] = useState(0);
  useEffect(() => { if (!mine) return; const id = setInterval(() => f(x => x + 1), 1000); return () => clearInterval(id); }, [mine]);
  if (!mine) return <button class="sb-timer idle" onClick={() => startTimer(day.day, step.id)} title={`ابدأ بلوك ${step.label}`} aria-label={`ابدأ بلوك ${step.label}`}><Icon name="play" size={14} /><span class="num">{AR(step.min)} د</span></button>;
  const left = timerLeft(t), pct = Math.max(0, Math.min(100, (1 - left / t.blockMs) * 100));
  return (
    <div class={'sb-timer' + (t.running ? '' : ' paused') + (left < 0 ? ' over' : '')}>
      <svg viewBox="0 0 36 36" class="ring" aria-hidden="true"><circle cx="18" cy="18" r="15.5" /><circle cx="18" cy="18" r="15.5" class="fg" style={{ strokeDashoffset: 97.4 * (1 - pct / 100) }} /></svg>
      <span class="clock num">{left < 0 ? '+' : ''}{mmss(Math.abs(left))}</span>
      <button class="sb-ico" onClick={toggleTimer} aria-label={t.running ? 'إيقاف مؤقت' : 'كمّل'}><Icon name={t.running ? 'pause' : 'play'} size={15} /></button>
      <button class="sb-ico focus-open" onClick={onFocus} aria-label="تركيز" title="وضع التركيز"><Icon name="target" size={15} /><span>تركيز</span></button>
      <button class="sb-ico" onClick={stopTimer} aria-label="إنهاء البلوك"><Icon name="close" size={14} /></button>
    </div>
  );
}

function StudyBar({ day, list, step, state, current, onFocus }) {
  const ds = day && state.days[day.day];
  const index = day ? PLAN.days.findIndex(d => d.day === day.day) : -1;
  const prev = PLAN.days[index - 1], next = PLAN.days[index + 1];
  const date = day && sched(state).dates[day.day];
  const isCurrent = day && day.day === current?.day;
  const go = target => setUi({ viewDay: target.day, step: null });
  return (
    <header class="study-bar">
      <IconButton icon="back" label="ارجع للرئيسية" onClick={() => setUi({ screen: 'today' })} />
      {day && <nav class="day-nav" aria-label="التنقل بين أيام الخطة">
        <IconButton icon="back" label="اليوم السابق" tone="plain" disabled={!prev} onClick={() => prev && go(prev)} />
        <div class="sb-title">
          <small><Parts>{[index < 0 ? 'جلسة اختيارية' : `جلسة ${AR(index + 1)} من ${AR(PLAN.days.length)}`, KIND[day.kind], date && fmtDate(date, { weekday: 'short', day: 'numeric', month: 'short' }), isCurrent && 'يومك الحالي']}</Parts></small>
          <b><Bx t={day.title} /></b>
        </div>
        <IconButton icon="chevron" label="اليوم التالي" tone="plain" disabled={!next} onClick={() => next && go(next)} />
      </nav>}
      <span class="spacer" />
      {day && step && <TimerBox day={day} step={step} state={state} onFocus={onFocus} />}
      {list && <nav class="sb-steps" aria-label="خطوات اليوم">{list.map(st => {
        const [a, b] = stepProgress(day, ds, st), done = stepDone(day, ds, st);
        return <button key={st.id} class={'pill' + (st.id === step.id ? ' on' : '') + (done ? ' done' : '')} aria-current={st.id === step.id ? 'step' : 'false'} onClick={() => setUi({ step: st.id, viewDay: ui.viewDay })}>
          {done ? <Icon name="check" size={14} /> : <Icon name={st.icon} size={14} />}<span>{st.label}</span>{!done && b > 1 && <small class="num">{AR(a)}/{AR(b)}</small>}
        </button>;
      })}</nav>}
      {day && !isCurrent && current && <Button variant="tinted" size="sm" class="day-return" onClick={() => go(current)}>ارجع ليومك</Button>}
    </header>
  );
}

function ReadStep({ day, state, pageText, narrow }) {
  const s = state.days[day.day] || {};
  const pages = (day.readPages || []).flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
  const [page, setPage] = useState(s.read?.page || 0);
  useEffect(() => setPage(state.days[day.day]?.read?.page || 0), [day.day]);
  const readDone = el => act(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.read ||= {}; d.read.done = !d.read.done; touch(d); }, el);
  return (
    <div class="read">
      <Viewer pdf={PLAN.pdf} pages={pages} page={page} onPage={setPage} done={s.read?.done}
        onLastPage={readDone} onText={t => { pageText.current = t; }}
        onAddToNote={async line => { const { insertIntoNote } = await import('../editor/NoteEditor.jsx'); setUi({ panelOpen: true, floatOpen: true, panel: 'notes', sheet: 'half' }); insertIntoNote(`\n${line}\n`); }}
        onCrop={async blob => { const { insertImageIntoNote } = await import('../editor/NoteEditor.jsx'); setUi({ panelOpen: true, floatOpen: true, panel: 'notes', sheet: 'half' }); setTimeout(() => insertImageIntoNote(PLAN.id, day.day, blob), 250); }} />
    </div>
  );
}

function LessonStep({ day, state }) {
  const l = day.lesson, [video, setVideo] = useState(null);
  const done = state.days[day.day]?.read?.done;
  const toggle = () => act(st => { const d = st.days[day.day] ||= { items: {}, read: {}, problems: {}, recall: {} }; d.read ||= {}; d.read.done = !d.read.done; touch(d); });
  const prereqs = l.prerequisites.map(id => PLAN.days.find(d => d.id === id) || PLAN.curriculum.stages.find(s => s.id === id)).filter(Boolean);
  return <article class="lesson-content" key={day.day}>
    <Card class="lc-goal"><p class="eyebrow">الهدف</p><p class="lede">{l.goal}</p>
      {prereqs.length > 0 && <div class="lc-pre"><span class="faint">قبل الجلسة:</span>{prereqs.map(d => <Button key={d.id} variant="tinted" size="sm" onClick={() => d.day ? setUi({ viewDay: d.day, step: 'learn' }) : setUi({ screen: 'plan', stage: d.id })}>{d.title}</Button>)}</div>}
    </Card>
    <h2>افهم</h2><Card><p>{l.learn}</p></Card>{l.widget && <WidgetHost id={l.widget} />}
    <h2>مصادر الجلسة</h2><p class="faint">الأوقات تقديرية ضمن وقت الفهم؛ لو احتجت أكثر، كرر الجلسة. المشاهدة وحدها لا تثبت الإتقان.</p>
    {l.resources.map(r => {
      const v = r.url.match(/(?:youtu\.be\/|youtube\.com\/watch\?v=)([\w-]{11})/)?.[1];
      return <Card class="lesson-resource" key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer"><Bx t={r.title} /> ↗</a><p><Bx t={r.why} /> · {AR(r.minutes)} دقيقة مرجعية</p>{v && <Button variant="tinted" size="sm" onClick={() => setVideo(video === v ? null : v)}>{video === v ? 'إخفاء الفيديو' : 'عرض الفيديو هنا'}</Button>}{video === v && <iframe title={r.title} src={'https://www.youtube-nocookie.com/embed/' + v} loading="lazy" allowFullScreen />}</Card>;
    })}
    <h2>دليل التطبيق المطلوب</h2><Card><p>{l.evidence}</p></Card>
    <Button variant={done ? 'tinted' : 'filled'} size="lg" block aria-pressed={!!done} onClick={toggle}>{done ? 'إلغاء تسجيل الفهم' : 'سجلت الفهم وجاهز أطبّق'}</Button>
    <p class="faint">ده تسجيل لإنجاز الخطوة. بوابة الإتقان مستقلة في الخطة.</p>
  </article>;
}

function DoneToday({ prev, next, state }) {
  const g = game(state), s = state.days[prev.day] || {};
  const solved = Object.values(s.problems || {}).filter(p => ['solo','hint'].includes(p.level) && p.accepted !== false).length;
  return (
    <div class="done-today">
      <span class="done-mark" aria-hidden="true"><Icon name="check" size={44} /></span>
      <p class="eyebrow">يوم {AR(prev.sequence || prev.day)} خلص</p>
      <h1>خلّصت النهارده.</h1>
      <div class="kpis">
        <div><b class="num">{mins(s.minutes || 0)}</b><span>مذاكرة</span></div>
        <div><b class="num">{AR(solved)}</b><span>مسائل</span></div>
      </div>
      <Card class="next-card"><p class="eyebrow">بكره · {fmtDate(sched(state).dates[next.day])}</p><h2><Bx t={next.title} /></h2><p class="faint">{KIND[next.kind]}</p></Card>
      <p class="muted">اللي ذاكرته محتاج نوم عشان يثبت. اكتب سطرين في النوتس لو لسه في دماغك حاجة.</p>
      <div class="sc-actions">
        <Button size="lg" block onClick={() => setUi({ screen: 'today' })}>ارجع للرئيسية</Button>
        <Button variant="plain" block onClick={() => { if (confirm('متأكد؟ تبدأ الجلسة التالية الآن؟')) act(st => { st.settings.early = next.day; touch(st.settings); }); }}>ابدأ بكره دلوقتي</Button>
      </div>
    </div>
  );
}

export function Study() {
  const state = useStore();
  const pageText = useRef('');
  const [blockEnd, setBlockEnd] = useState(null), [focus, setFocus] = useState(false);
  const [narrow, setNarrow] = useState(window.innerWidth < 1000);
  useEffect(() => { setBlockEndHandler(setBlockEnd); const r = () => setNarrow(window.innerWidth < 1000); window.addEventListener('resize', r); return () => { setBlockEndHandler(null); window.removeEventListener('resize', r); }; }, []);

  const cur = currentDay(PLAN, state);
  if (!cur && !ui.viewDay) return <div class="study"><StudyBar state={state} /><div class="done-today"><h1>خلّصت المرحلة</h1><p class="muted">ارجع للرئيسية وشوف إنجازاتك.</p></div></div>;
  const prev = cur && PLAN.days[PLAN.days.indexOf(cur) - 1];
  const showDone = !ui.viewDay && prev && state.days[prev.day]?.doneAt === today() && sched(state).dates[cur.day] > today() && state.settings.early !== cur.day;
  if (showDone) return <div class="study"><StudyBar state={state} /><DoneToday prev={prev} next={cur} state={state} /></div>;

  const day = (ui.viewDay && BY_NUM.get(ui.viewDay)) || cur;
  const ds = state.days[day.day];
  const list = steps(day, state.settings.blocks);
  const step = list.find(s => s.id === ui.step) || list.find(s => !stepDone(day, ds, s)) || list[list.length - 1];
  const isRead = step.id === 'read';
  return (
    <div class={'study' + (isRead ? ' reading' : '')}>
      <StudyBar day={day} list={list} step={step} state={state} current={cur} onFocus={() => setFocus(true)} />
      <div class={'study-body' + (ui.panelOpen ? ' with-panel' : '')} style={{ '--w': ui.panelW + 'px' }}>
        <section class="study-main" aria-label={isRead ? 'قارئ الكتاب' : 'محتوى الجلسة'}>
          {isRead && <ReadStep key={day.day} day={day} state={state} pageText={pageText} narrow={narrow} />}
          {!isRead && <div class="col">
            <h1 class="col-title"><Bx t={day.title} /></h1>
            {step.id === 'learn' && <LessonStep key={day.day} day={day} state={state} />}
            {step.id === 'solve' && <><SolveStep day={day} />{day.optionalProblems?.length > 0 && <details class="source-rationale"><summary>مسائل مؤجلة واختيارية من النسخة السابقة</summary><p><Bx t={"ابدأ بالمسائل الأساسية أعلاه. المسائل دي للتوسع بعد فهم النمط وهياكل البيانات المطلوبة؛ مش شرط لإتمام جلسة C++."} /></p>{day.optionalProblems.map(([src,id,name,why]) => <p><a href={pUrl(src,id)} target="_blank" rel="noopener noreferrer"><Bx t={String(name || id)} /> ↗</a><small> · {why}</small></p>)}</details>}</>}
            {step.id === 'recall' && <RecallStep day={day} />}
            {step.id === 'build' && <div class="build"><p class="lede">{(day.focus || []).join(' — ')}</p>{(day.project || []).map((t, i) => <Check key={i} day={day} id={'pj' + i}><Bx t={t} /></Check>)}</div>}
            {step.id === 'video' && <div class="video-step"><Card><p class="eyebrow">موضوع فيديو الأسبوع</p><h2><Bx t={day.video} /></h2><p class="faint"><Bx t={"الشكل: 30 ثانية المشكلة ← الشرح بالرسم ← live code ← ملخص في 3 نقط. متصرفش أكتر من ساعة ونص."} /></p><Button variant="tinted" onClick={() => setUi({ panelOpen: true, floatOpen: true, panel: 'ai', sheet: 'half' })}><Icon name="mentor" size={16} /><Bx t={"اعمل outline مع المرشد"} /></Button></Card><Check day={day} id="video">سجّلت فيديو الأسبوع</Check></div>}
            <div class="step-foot">{list[list.indexOf(step) + 1] && <Button variant="tinted" onClick={() => setUi({ step: list[list.indexOf(step) + 1].id, viewDay: ui.viewDay })}>الخطوة الجاية</Button>}</div>
          </div>}
        </section>
        <SidePanel key={day.day} day={day} pageText={pageText} floating={!isRead || narrow} showFocus={isRead} narrow={narrow} />
      </div>
      {focus && <Focus day={day} step={step} state={state} onClose={() => setFocus(false)} />}
      {blockEnd && <BlockEnd info={blockEnd} onClose={() => setBlockEnd(null)} />}
    </div>
  );
}
