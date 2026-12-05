// Weekly study schedule as an iCalendar file: one recurring weekly VEVENT per study weekday and block
// (read / solve / recall), each with a VALARM 10 minutes before. Pure; the caller downloads the text.
import { addDays } from '../game/dates.js';
import { studyWeekdays } from '../game/plan.js';

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const BLOCKS = [['read', 'قراءة'], ['solve', 'مسائل'], ['recall', 'مراجعة']];
export const ALARM_MIN = 10;

const dow = date => new Date(date + 'T12:00:00Z').getUTCDay();
const pad = n => String(n).padStart(2, '0');
export const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const enc = new TextEncoder();

/** RFC 5545 line folding: at most 75 octets per line, never splitting a UTF-8 character. */
export function fold(line) {
  if (enc.encode(line).length <= 75) return line;
  const out = []; let cur = '', bytes = 0, limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > limit) { out.push(cur); cur = ''; bytes = 0; limit = 74; } // continuation lines start with a space
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const stamp = (date, hh, mm, plusMin = 0) => {
  const t = hh * 60 + mm + plusMin, d = addDays(date, Math.floor(t / 1440)), r = ((t % 1440) + 1440) % 1440;
  return d.replaceAll('-', '') + 'T' + pad(Math.floor(r / 60)) + pad(r % 60) + '00';
};
/** First date on/after `start` that falls on weekday `wd` (0 = Sunday). */
export const firstOn = (start, wd) => { let d = start; while (dow(d) !== wd) d = addDays(d, 1); return d; };

/**
 * @param {{start:string, settings:object, time?:string, now?:Date, name?:string}} o
 *   `settings` carries `blocks` (minutes) and `weekdays`; `time` is "HH:MM" local start of the first block (default 20:00).
 *   Times are floating local times, so the calendar app shows them in the user's own zone.
 */
export function weeklyIcs({ start, settings = {}, time = '20:00', now = new Date(), name = 'رحلتي' }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '')) throw Error('حدد تاريخ البداية أولًا.');
  const m = /^(\d{1,2}):(\d{2})$/.exec(time); if (!m || +m[1] > 23 || +m[2] > 59) throw Error('الوقت غير صحيح.');
  const [hh, mm] = [+m[1], +m[2]], blocks = settings.blocks || {}, days = studyWeekdays(settings);
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rehlti//Study Schedule//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(name)}`];
  for (const wd of [...days].sort((a, b) => a - b)) {
    const date = firstOn(start, wd);
    let offset = 0;
    for (const [id, label] of BLOCKS) {
      const min = Math.max(5, Math.min(240, Math.round(+blocks[id] || 0))) || 60;
      L.push('BEGIN:VEVENT', `UID:${id}-${BYDAY[wd]}@rehlti.study`, `DTSTAMP:${dtstamp}`,
        `DTSTART:${stamp(date, hh, mm, offset)}`, `DTEND:${stamp(date, hh, mm, offset + min)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[wd]}`, `SUMMARY:${icsText(`${name} — ${label}`)}`,
        `DESCRIPTION:${icsText(`بلوك ${label} · ${min} دقيقة`)}`, 'TRANSP:OPAQUE',
        'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(`بعد ${ALARM_MIN} دقايق: ${label}`)}`, `TRIGGER:-PT${ALARM_MIN}M`, 'END:VALARM', 'END:VEVENT');
      offset += min;
    }
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
