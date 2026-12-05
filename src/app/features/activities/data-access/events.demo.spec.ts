import { describe, expect, it } from 'vitest';
import { EventsDemoBackend } from './events.demo';
import { eventTypeLabel, fromLocalInput, toLocalInput, type EventInput } from './events.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

const later = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

const input = (over: Partial<EventInput> = {}): EventInput => ({
  academic_year_id: 'ay-1',
  title: 'Quiz night',
  type: 'competition',
  description: null,
  venue: 'Hall',
  starts_at: later(48),
  ends_at: later(50),
  organiser_employee_id: 'emp-1',
  budget_minor: 100000,
  requires_consent: false,
  consent_note: null,
  consent_due: null,
  ...over,
});

describe('events models', () => {
  it('labels and round-trips local times', () => {
    expect(eventTypeLabel('sports_day')).toBe('Sports day');
    const iso = '2026-12-19T04:00:00.000Z';
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(fromLocalInput('')).toBeNull();
  });
});

describe('EventsDemoBackend', () => {
  it('adds sections, tracks consent and spending', () => {
    const d = new EventsDemoBackend();
    const e = d.create(input());
    expect(e.organiser_name).toBe('Bilal Ahmed');
    expect(
      d.add(e.id, {
        student_ids: [],
        section_ids: ['sec-1a'],
        employee_ids: ['emp-1'],
        role: null,
      }),
    ).toEqual({
      added: 3,
      skipped: 0,
    });
    expect(
      code(() =>
        d.add(e.id, { student_ids: ['stu-1'], section_ids: [], employee_ids: [], role: null }),
      ),
    ).toBe('already_participant');
    // Turning consent on makes every student wait.
    const withConsent = d.update(e.id, input({ requires_consent: true }));
    expect(withConsent.consent).toEqual({ given: 0, declined: 0, pending: 2 });
    expect(d.requestConsent(e.id)).toEqual({ requested: 2 });
    const staff = d.participants(e.id).find((p) => p.kind === 'staff')!;
    expect(code(() => d.recordConsent(staff.id, 'given', null))).toBe('consent_not_required');
    const ahmed = d.participants(e.id).find((p) => p.student_id === 'stu-1')!;
    d.recordConsent(ahmed.id, 'declined', 'Away that day');
    expect(d.get(e.id).consent.declined).toBe(1);
    const spent = d.addExpense(e.id, {
      description: 'Prizes',
      amount_minor: 150000,
      spent_on: '2026-12-01',
    });
    expect(spent.over_budget).toBe(true);
    expect(code(() => d.remove(e.id))).toBe('event_has_records');
    d.setStatus(e.id, 'cancelled');
    expect(
      code(() => d.addExpense(e.id, { description: 'x', amount_minor: 1, spent_on: '2026-12-01' })),
    ).toBe('event_cancelled');
  });

  it('lets a family answer consent and see shared photos', () => {
    const d = new EventsDemoBackend();
    const [trip] = d.myEvents('stu-1').filter((e) => e.title === 'Science museum trip');
    expect(trip.consent_status).toBe('pending');
    expect(trip.can_answer).toBe(true);
    d.myConsent(trip.id, 'stu-1', 'given', null);
    expect(d.myEvents('stu-1').find((e) => e.id === trip.id)!.consent_status).toBe('given');
    expect(code(() => d.myEvents('stu-3'))).toBe('not_found');
    d.addPhoto('ev-2', 'a.jpg', 'Relay', false);
    expect(d.photos('ev-2')).toHaveLength(2);
    expect(d.myPhotos('ev-2', 'stu-1')).toHaveLength(1);
  });
});
