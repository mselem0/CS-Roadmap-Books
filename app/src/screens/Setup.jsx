// First-run onboarding: welcome -> start date + study days -> appearance + confirm.
import { useState } from 'preact/hooks';
import { update, touch } from '../sync/store.js';
import { PLAN } from '../lib/game.js';
import { today } from '../game/dates.js';
import { studyWeekdays } from '../game/plan.js';
import { applySetting, setTheme, setWeekdays, toggleWeekday } from '../game/views.js';
import { AR, Icon, Bx } from '../lib/ui.jsx';
import { Button, SegmentedControl } from '../ui/index.js';
import { Field, FieldGroup } from '../ui/extra.jsx';
import '../ui/setup.css';

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function Setup() {
  const [step, setStep] = useState(0), [d, setD] = useState(today()), [days, setDays] = useState(studyWeekdays({})), [theme, setThemeDraft] = useState('system');
  const finish = () => update(st => {
    applySetting(st, s => { s.start = d; });
    if (days.length === 5) setWeekdays(st, days);
    setTheme(st, theme); touch(st.settings);
  });
  const steps = [
    <>
      <span class="su-seal" aria-hidden="true">ر</span>
      <p class="su-kicker"><Bx t={PLAN.title} /></p>
      <h1>قبل ما نمشي…</h1>
      <p class="su-text"><Bx t={"رحلة من 9 مراحل لهندسة الـ Backend وحل المسائل، مع React لبناء منتج كامل. 3 ساعات · 5 أيام، والتقدم باختبارات الإتقان من غير موعد نهاية مفروض."} /></p>
    </>,
    <>
      <h1>هتبدأ إمتى؟</h1>
      <p class="su-text">اختار تاريخ البداية وخمسة أيام مذاكرة في الأسبوع. تقدر تغيّرهم بعدين.</p>
      <Field label="تاريخ البداية"><input type="date" value={d} onInput={e => setD(e.currentTarget.value)} /></Field>
      <FieldGroup label="أيام المذاكرة" hint={`${AR(days.length)}/5 أيام`}>
        <div class="su-days">{DAYS.map((n, i) => <button key={i} class="chip-btn" aria-pressed={days.includes(i)} onClick={() => setDays(x => toggleWeekday(x, i))}>{n}</button>)}</div>
      </FieldGroup>
    </>,
    <>
      <h1>المظهر</h1>
      <p class="su-text">التطبيق بيتبع إعداد جهازك تلقائيًا.</p>
      <SegmentedControl label="المظهر" items={[{ id: 'system', label: 'تلقائي' }, { id: 'light', label: 'فاتح' }, { id: 'dark', label: 'غامق' }]} value={theme} onChange={t => { setThemeDraft(t); document.documentElement.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t; }} />
      <p class="su-text su-sum"><Icon name="calendar" size={16} /> تبدأ {d} · {AR(days.length)} أيام في الأسبوع</p>
    </>,
  ];
  const last = step === steps.length - 1, ok = step !== 1 || (d && days.length === 5);
  return <div class="setup-ui">
    <div class="su-card">
      <div class="su-dots" role="progressbar" aria-valuemin="1" aria-valuemax={steps.length} aria-valuenow={step + 1} aria-label="خطوات البداية">{steps.map((_, i) => <i key={i} class={i <= step ? 'on' : ''} />)}</div>
      <div class="su-body" key={step}>{steps[step]}</div>
      <div class="su-nav">
        {step > 0 && <Button variant="plain" onClick={() => setStep(step - 1)}>رجوع</Button>}
        <Button size="lg" class="su-next" disabled={!ok} onClick={() => (last ? finish() : setStep(step + 1))}>{last ? 'ابدأ الرحلة' : 'التالي'}</Button>
      </div>
    </div>
  </div>;
}
