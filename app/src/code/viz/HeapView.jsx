// Dispatches each heap root (objects referenced by locals) to the right view.
import { deref } from '../trace.js';
import { heapRoots } from './layout.js';
import { ArrayView, GridView, ListView, TreeView, TableView, StackView, QueueView, ObjectView, GraphView } from './views.jsx';

export function HeapView({ step, prev }) {
  const roots = heapRoots(step);
  if (!roots.length) return <div class="cv-empty" dir="rtl">لا توجد هياكل بيانات بعد</div>;
  return <div class="cv-heap">{roots.map(r => {
    const obj = deref(step, r.id);
    const common = { step, prev, id: r.id, obj };
    let body;
    switch (r.view) {
      case 'array': body = <ArrayView {...common} label={r.names.join(', ')} />; break;
      case 'pq': body = <ArrayView {...common} top label={r.names.join(', ')} />; break;
      case 'grid': body = <GridView {...common} />; break;
      case 'graph': body = <GraphView {...common} />; break;
      case 'list': body = <ListView step={step} />; break;
      case 'tree': body = <TreeView step={step} rootId={r.id} />; break;
      case 'table': body = <TableView {...common} />; break;
      case 'stack': body = <StackView {...common} />; break;
      case 'queue': body = <QueueView {...common} />; break;
      default: body = <ObjectView {...common} />;
    }
    return <section key={r.id + r.view} class="cv-card cv-heap-item">
      <header class="cv-card-h"><b>{r.view === 'list' || r.view === 'tree' ? r.view : r.names.join(', ')}</b><span>{r.view === 'pq' ? 'priority_queue' : (obj?.type || r.view)}</span></header>
      {body}
    </section>;
  })}</div>;
}
