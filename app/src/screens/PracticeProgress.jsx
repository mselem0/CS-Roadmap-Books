// "تقدمك": per-stage progress bars + a collapsible per-pattern solved/total list (small SVG bars, token colours).
import { useState } from 'preact/hooks';
import { useStore } from '../sync/store.js';
import { PLAN } from '../lib/game.js';
import { stageProgress } from '../data/plan.js';
import { dayDone } from '../game/plan.js';
import { patternStats } from '../game/patternStats.js';
import { patternName, PATTERN_IDS } from '../game/patterns.js';
import { AR, Bx } from '../lib/ui.jsx';
import { Card } from '../ui/index.js';

/** One horizontal SVG bar; `value`/`max` in any unit. Decorative: the row carries the label. */
function Bar({ value, max, tone, label }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return <svg class={'pp-bar ' + (tone || '')} viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label={label}>
    <rect class="pp-track" x="0" y="0" width="100" height="8" rx="4" />
    {w > 0 && <rect class="pp-fill" x="0" y="0" width={Math.max(w, 6)} height="8" rx="4" />}
  </svg>;
}

export function ProgressCard() {
  const state = useStore(), [open, setOpen] = useState(false);
  const stages = stageProgress(PLAN, state, dayDone);
  const stats = patternStats(state, PLAN);
  const pats = PATTERN_IDS.map(id => stats[id]).filter(s => s.total > 0 || s.solved > 0)
    .sort((a, b) => (b.solved / (b.total || 1)) - (a.solved / (a.total || 1)) || b.solved - a.solved);
  return <Card class="pp-card" aria-labelledby="pp-title" data-testid="practice-progress">
    <h2 id="pp-title" class="pp-title">تقدمك</h2>
    <ul class="pp-list">
      {stages.map((s, i) => {
        const sum = `${AR(s.completed)} من ${AR(s.days.length)} جلسة`;
        return <li key={s.id} class="pp-row">
          <span class="pp-name"><Bx t={s.title} /></span>
          <Bar value={s.completed} max={s.days.length} tone={s.passed ? 'ok' : ''} label={`${s.title}: ${sum}`} />
          <span class="pp-num num" aria-hidden="true">{AR(s.completed)}/{AR(s.days.length)}</span>
        </li>;
      })}
    </ul>
    <button type="button" class="pp-toggle" aria-expanded={open} aria-controls="pp-patterns" onClick={() => setOpen(!open)}>
      <span>الأنماط: المحلول من الإجمالي</span><span class="pp-chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
    </button>
    {open && <ul id="pp-patterns" class="pp-list" data-testid="pattern-bars">
      {pats.map(s => <li key={s.id} class="pp-row">
        <span class="pp-name"><Bx t={patternName(s.id)} /></span>
        <Bar value={s.solved} max={s.total || s.solved} label={`${patternName(s.id)}: ${AR(s.solved)} محلولة من ${AR(s.total)}`} />
        <span class="pp-num num" aria-hidden="true">{AR(s.solved)}/{AR(s.total)}</span>
      </li>)}
    </ul>}
  </Card>;
}
