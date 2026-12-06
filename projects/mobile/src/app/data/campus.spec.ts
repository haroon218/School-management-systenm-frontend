import { describe, expect, it } from 'vitest';
import { loanState } from '../pages/library.page';
import { boardingDays } from '../pages/transport.page';
import { titleCase } from '../pages/behaviour.page';
import { CampusDemo, demoLibrary, demoPurchases, demoTransport } from './demo-campus';
import { consentState, eventType } from './labels';
import type { BookIssue } from './family.models';

const loan = (due_on: string, extra: Partial<BookIssue> = {}): BookIssue => ({
  id: 'b',
  title: 'Book',
  accession_no: 'A1',
  issued_at: '2026-12-01T09:00:00Z',
  due_on,
  renewals: 0,
  returned_at: null,
  fine_minor: 0,
  charge_minor: 0,
  fine_status: 'none',
  overdue: false,
  days_overdue: 0,
  ...extra,
});

describe('campus', () => {
  it('groups boarding by day, newest first', () => {
    const days = boardingDays([
      { date: '2026-12-03', direction: 'pickup', status: 'boarded', route_name: 'R' },
      { date: '2026-12-04', direction: 'drop', status: 'absent', route_name: 'R' },
      { date: '2026-12-03', direction: 'drop', status: 'boarded', route_name: 'R' },
    ]);
    expect(days).toEqual([
      { date: '2026-12-04', pickup: null, drop: 'absent' },
      { date: '2026-12-03', pickup: 'boarded', drop: 'boarded' },
    ]);
  });

  it('reads a loan due date as a parent would', () => {
    const today = '2026-12-06';
    expect(loanState(loan('2026-12-06'), today).label).toBe('Due today');
    expect(loanState(loan('2026-12-07'), today)).toEqual({
      label: 'Due in 1 day',
      tone: 'tone-warning',
    });
    expect(loanState(loan('2026-12-16'), today).tone).toBe('tone-primary');
    expect(loanState(loan('2026-12-04', { overdue: true, days_overdue: 2 }), today)).toEqual({
      label: '2 days late',
      tone: 'tone-danger',
    });
    // The server's flag may lag a day; the date still counts.
    expect(loanState(loan('2026-12-05'), today).label).toBe('1 day late');
  });

  it('has demo data for each child', () => {
    expect(demoTransport('stu-1').rides).toHaveLength(1);
    expect(demoTransport('stu-1').boarding.filter((b) => b.status === 'absent')).toHaveLength(1);
    expect(demoTransport('stu-5').rides).toHaveLength(0);
    expect(demoLibrary('stu-1').issues.some((i) => i.overdue)).toBe(true);
    expect(demoPurchases().map((p) => p.student_id)).toContain('stu-5');
  });
});

describe('events, health and behaviour', () => {
  const ev = (over: Partial<Parameters<typeof consentState>[0]>) => ({
    requires_consent: true,
    consent_status: 'pending' as const,
    can_answer: true,
    ...over,
  });

  it('says what consent still needs', () => {
    expect(consentState(ev({ requires_consent: false }))).toBeNull();
    expect(consentState(ev({}))?.label).toBe('Consent needed');
    expect(consentState(ev({ can_answer: false }))?.label).toBe('No answer given');
    expect(consentState(ev({ consent_status: 'given' }))?.tone).toBe('tone-success');
    expect(consentState(ev({ consent_status: 'declined' }))?.label).toBe('Not going');
  });

  it('falls back to a plain event look', () => {
    expect(eventType('trip').icon).toBe('bus-outline');
    expect(eventType('something_new').label).toBe('Event');
    expect(titleCase('parent_meeting')).toBe('Parent meeting');
  });

  it('keeps the consent a parent gives in the demo', () => {
    const demo = new CampusDemo();
    expect(demo.events('stu-1').find((e) => e.id === 'ev-1')?.consent_status).toBe('pending');
    demo.consent('ev-1', 'stu-1', 'given', 'Has a packed lunch');
    const e = demo.events('stu-1').find((x) => x.id === 'ev-1');
    expect(e?.consent_status).toBe('given');
    expect(e?.my_note).toBe('Has a packed lunch');
    expect(demo.photos('ev-3')).toHaveLength(4);
    expect(demo.behaviour('stu-1').totals).toEqual({ merits: 12, demerits: 2, net: 10 });
  });
});
