// The diagram next to a design mock: the mentor patches it after each candidate message, the learner can drag, connect, add and delete.
// New nodes fade/scale in through the Canvas's own mount animation (disabled under reduced motion in lab.css).
import { useState } from 'preact/hooks';
import { Canvas } from './Canvas.jsx';
import { NODE_TYPES } from './model.js';
import { applyPatch } from '../../ai/diagram.js';
import { Bx, Button } from '../../ui/index.js';
import { Menu } from '../../ui/extra.jsx';

export function LiveDiagram({ graph, onChange, state = '', note = '', fitKey = 0 }) {
  const [selected, setSelected] = useState(null);
  const empty = !graph.nodes.length;
  const add = type => onChange(applyPatch(graph, { add: [{ type, label: NODE_TYPES[type].ar }] }));
  const del = () => { onChange(applyPatch(graph, { remove: [selected] })); setSelected(null); };
  const items = Object.entries(NODE_TYPES).map(([type, t]) => ({ label: t.ar, icon: t.icon, onClick: () => add(type) }));
  return <div class="iv-diagram" data-testid="live-diagram">
    <div class="iv-diagram-bar">
      <Menu label="ضيف مكوّن" text="ضيف مكوّن" items={items} />
      {selected && <Button variant="tinted" tone="danger" size="sm" onClick={del} data-testid="diagram-del">امسح المختار</Button>}
      <p class="iv-diagram-st" role="status" aria-live="polite" data-testid="diagram-status">
        {state === 'busy' ? 'الميّنتور بيرسم…' : state === 'fail' ? <span class="iv-diagram-fail">مقدرتش أحدّث الرسمة</span> : note ? <Bx t={note} /> : ''}</p>
    </div>
    <div class="lab-stage iv-stage">
      <Canvas graph={graph} onChange={onChange} selected={selected} onSelect={setSelected} fitKey={String(fitKey)} label="رسمة التصميم" />
      {empty && <p class="iv-diagram-empty">الرسمة هتتبني وإنت بتجاوب. تقدر ترسم بنفسك كمان.</p>}
    </div>
  </div>;
}
