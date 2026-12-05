import { describe, it, expect } from 'vitest';
import { weeklyIcs, fold, icsText, firstOn } from './ics.js';

const NOW = new Date('2026-12-05T10:00:00Z');
const settings = { blocks: { read: 90, solve: 60, recall: 30 }, weekdays: [0, 1, 2, 3, 4] };
const unfold = t => t.replace(/\r\n /g, '');
const ics = (o = {}) => weeklyIcs({ start: '2026-12-06', settings, now: NOW, ...o });

describe('weeklyIcs', () => {
  it('is a valid CRLF calendar with one weekly event per study weekday and block', () => {
    const t = ics();
    expect(t.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(15);
    expect(t.match(/END:VEVENT/g)).toHaveLength(15);
    expect(t.match(/RRULE:FREQ=WEEKLY;BYDAY=(SU|MO|TU|WE|TH)/g)).toHaveLength(15);
    expect(t.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(t.replace(/\r\n/g, '')).not.toContain('\n');
  });
  it('puts a 10 minute display alarm before every event', () => {
    const t = ics();
    expect(t.match(/BEGIN:VALARM/g)).toHaveLength(15);
    expect(t.match(/TRIGGER:-PT10M/g)).toHaveLength(15);
    expect(t.match(/ACTION:DISPLAY/g)).toHaveLength(15);
  });
  it('starts on the first matching weekday on/after the start date and chains the blocks', () => {
    const t = ics({ time: '20:00' });
    // 2026-12-06 is a Sunday: SU events start that day, MO the next day
    expect(t).toContain('UID:read-SU@rehlti.study');
    expect(t).toContain('DTSTART:20261206T200000');
    expect(t).toContain('DTEND:20261206T213000'); // read 90
    expect(t).toContain('DTSTART:20261206T213000'); // solve starts after read
    expect(t).toContain('DTEND:20261206T223000'); // solve 60
    expect(t).toContain('DTEND:20261206T230000'); // recall 30
    expect(t).toContain('DTSTART:20261207T200000'); // Monday
    expect(firstOn('2026-12-06', 3)).toBe('2026-12-09');
  });
  it('rolls over midnight and honours custom weekdays', () => {
    const t = ics({ time: '23:00', settings: { ...settings, weekdays: [6, 4, 2, 1, 0] } });
    expect(t).toContain('DTEND:20261207T003000'); // 23:00 + 90 min
    expect(t).toContain('BYDAY=SA');
  });
  it('escapes and folds Arabic text without splitting a character, and rejects bad input', () => {
    const t = unfold(ics({ name: 'رحلتي, مذاكرة; اليوم' }));
    expect(t).toContain('SUMMARY:رحلتي\\, مذاكرة\; اليوم — قراءة');
    const long = 'SUMMARY:' + 'ع'.repeat(60);
    const folded = fold(long);
    expect(folded.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(long);
    expect(icsText('a,b;c\\d\ne')).toBe('a\\,b\;c\\\\d\\ne');
    expect(() => weeklyIcs({ start: '', settings, now: NOW })).toThrow();
    expect(() => ics({ time: '25:00' })).toThrow();
  });
});
