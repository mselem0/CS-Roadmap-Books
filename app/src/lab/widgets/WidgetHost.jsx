// Renders a lab widget by id; the widget (and its CSS) loads as a separate chunk on demand.
import { lazyView } from '../../ui/lazy.jsx';
import { WIDGETS } from './registry.js';

const views = {};
export function WidgetHost({ id }) {
  const load = WIDGETS[id];
  if (!load) return null;
  const View = views[id] ||= lazyView(load, 'panel');
  return <View />;
}
