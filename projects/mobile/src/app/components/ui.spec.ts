import { describe, expect, it } from 'vitest';
import { calendarCells } from '../pages/attendance.page';
import { greetingFor } from '../pages/home.page';
import { notificationKind } from '../pages/notifications.page';
import { initials, nameHue } from './ui';

describe('design helpers', () => {
  it('takes up to two initials', () => {
    expect(initials('Ahmed Khan')).toBe('AK');
    expect(initials('  ayesha  ')).toBe('A');
    expect(initials('Muhammad Ali Raza')).toBe('MR');
  });

  it('keeps a stable hue per name', () => {
    expect(nameHue('Ahmed Khan')).toBe(nameHue('Ahmed Khan'));
    expect(nameHue('Ahmed Khan')).toBeGreaterThanOrEqual(0);
    expect(nameHue('Ahmed Khan')).toBeLessThan(360);
  });

  it('greets by the time of day', () => {
    expect(greetingFor(8)).toBe('Good morning');
    expect(greetingFor(13)).toBe('Good afternoon');
    expect(greetingFor(20)).toBe('Good evening');
  });

  it('lays a month out Monday first', () => {
    // 1 December 2026 is a Tuesday: one blank, then 31 days.
    const cells = calendarCells('2026-12', [{ date: '2026-12-02', status: 'absent' }]);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toEqual({ n: 1, date: '2026-12-01', status: null });
    expect(cells.filter(Boolean)).toHaveLength(31);
    expect(cells[2]?.status).toBe('absent');
    // February 2027 starts on a Monday: no blanks.
    expect(calendarCells('2027-02', [])[0]?.n).toBe(1);
  });

  it('picks an icon for each kind of notification', () => {
    expect(notificationKind('fees.payment_received').icon).toBe('wallet-outline');
    expect(notificationKind('homework.graded').icon).toBe('book-outline');
    expect(notificationKind('attendance.absent').tone).toBe('tone-danger');
    expect(notificationKind('something.else').icon).toBe('notifications-outline');
  });
});
