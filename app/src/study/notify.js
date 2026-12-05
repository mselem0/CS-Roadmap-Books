// System notification when a study block ends. Opt-in (settings.notify + browser permission).
// Scheduled push (a notification while the app is closed) needs a server and is not supported.
export const notifySupported = () => typeof Notification !== 'undefined';
export const notifyPermission = () => (notifySupported() ? Notification.permission : 'unsupported');

/** Ask for permission (must run from a user gesture). Resolves to granted | denied | default | unsupported. */
export async function enableNotifications() {
  if (!notifySupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}

/** Pure notification text for a finished block. `next` is the following step or null. */
export function blockEndPayload({ step, next }) {
  return {
    title: `خلص وقت ${step.label}`,
    body: next ? `الخطة بتقول ننقل لـ «${next.label}» دلوقتي.` : 'ده آخر بلوك النهارده — قفّل اللي في إيدك.',
    tag: 'block-end',
  };
}

/** Show it via the service worker registration when there is one (works on mobile PWAs), else `new Notification`. */
export async function showBlockEnd(info, settings, base = '/') {
  if (!settings?.notify || notifyPermission() !== 'granted') return false;
  const { title, body, tag } = blockEndPayload(info);
  const opts = { body, tag, lang: 'ar', dir: 'rtl', icon: base + 'icon-192.png', renotify: true };
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg?.showNotification) { await reg.showNotification(title, opts); return true; }
    new Notification(title, opts);
    return true;
  } catch { return false; }
}
