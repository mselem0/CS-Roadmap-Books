// Hash router layered on the `ui` / `setUi` store: URL <-> ui state, back button, account sheet as a history entry.
import { ui, setUi, onUi } from '../sync/store.js';
import { parseHash, formatHash } from './routes.js';

let applying = false, navCount = 0;
const apply = route => { applying = true; try { setUi(route); } finally { applying = false; } };

export function initRouter() {
  const route = parseHash(location.hash);
  if (route) apply(route);
  else { ui.stage = null; ui.planDay = null; ui.interview = false; ui.company = null; ui.lab = false; ui.labCase = null; ui.code = false; ui.codeSlug = null; history.replaceState({ n: 0 }, '', formatHash(ui)); } // old saved stage no longer means "inside it"
  if (route) history.replaceState({ ...(history.state || {}), n: 0 }, '');
  window.addEventListener('popstate', e => { navCount = e.state?.n ?? 0; const r = parseHash(location.hash); apply(r || { account: false }); });
  onUi(() => {
    if (applying) return;
    const want = formatHash(ui);
    if (location.hash !== want) history.pushState({ account: ui.account, n: ++navCount }, '', want);
  });
}
export const openAccount = () => setUi({ account: true });
export function closeAccount() {
  if (history.state?.account) history.back();
  else { setUi({ account: false }); }
}
/** Pop one level: the browser's back when this app pushed the entry, otherwise `fallback` (deep link / reload). */
export function goBack(fallback) {
  if ((history.state?.n || 0) > 0) history.back();
  else setUi(fallback);
}
