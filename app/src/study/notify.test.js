import { describe, it, expect, vi, afterEach } from 'vitest';
import { blockEndPayload, showBlockEnd, enableNotifications, notifyPermission } from './notify.js';

afterEach(() => vi.unstubAllGlobals());
const info = { step: { label: 'قراءة' }, next: { label: 'مسائل' } };

describe('block end notification', () => {
  it('builds Arabic text for the next block or the last one', () => {
    expect(blockEndPayload(info)).toEqual({ title: 'خلص وقت قراءة', body: 'الخطة بتقول ننقل لـ «مسائل» دلوقتي.', tag: 'block-end' });
    expect(blockEndPayload({ step: { label: 'مراجعة' }, next: null }).body).toContain('آخر بلوك');
  });
  it('does nothing unless the toggle is on and permission is granted', async () => {
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { permission: 'granted' }));
    expect(await showBlockEnd(info, { notify: false })).toBe(false);
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { permission: 'denied' }));
    expect(await showBlockEnd(info, { notify: true })).toBe(false);
  });
  it('prefers the service worker registration', async () => {
    const showNotification = vi.fn().mockResolvedValue();
    vi.stubGlobal('Notification', Object.assign(vi.fn(), { permission: 'granted' }));
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ showNotification }) } });
    expect(await showBlockEnd(info, { notify: true })).toBe(true);
    expect(showNotification).toHaveBeenCalledWith('خلص وقت قراءة', expect.objectContaining({ tag: 'block-end', lang: 'ar' }));
  });
  it('falls back to new Notification without a registration', async () => {
    const N = Object.assign(vi.fn(), { permission: 'granted' });
    vi.stubGlobal('Notification', N);
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => undefined } });
    expect(await showBlockEnd(info, { notify: true })).toBe(true);
    expect(N).toHaveBeenCalledWith('خلص وقت قراءة', expect.any(Object));
  });
  it('requests permission once and reports unsupported browsers', async () => {
    expect(notifyPermission()).toBe('unsupported');
    expect(await enableNotifications()).toBe('unsupported');
    const requestPermission = vi.fn().mockResolvedValue('granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    expect(await enableNotifications()).toBe('granted');
    expect(requestPermission).toHaveBeenCalledOnce();
  });
});
