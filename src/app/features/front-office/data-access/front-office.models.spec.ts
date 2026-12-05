import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  VISIT_PURPOSES,
  allowedPickups,
  duration,
  foError,
  label,
  minutesInside,
  nextStatuses,
  updateTitle,
  type ComplaintUpdate,
  type PickupCard,
} from './front-office.models';

describe('front office models', () => {
  it('formats how long someone stayed', () => {
    expect(duration(45)).toBe('45 min');
    expect(duration(60)).toBe('1 h');
    expect(duration(125)).toBe('2 h 5 min');
  });

  it('counts minutes inside until now or until they left', () => {
    const now = new Date('2026-12-05T10:00:00Z');
    expect(minutesInside({ in_at: '2026-12-05T09:30:00Z', out_at: null }, now)).toBe(30);
    expect(
      minutesInside({ in_at: '2026-12-05T09:00:00Z', out_at: '2026-12-05T09:20:00Z' }, now),
    ).toBe(20);
  });

  it('labels a code, falling back to the code', () => {
    expect(label(VISIT_PURPOSES, 'parent')).toBe('Parent visit');
    expect(label(VISIT_PURPOSES, 'mystery')).toBe('mystery');
  });

  it('lists only guardians allowed to collect', () => {
    const card = {
      pickups: [
        { guardian_id: 'a', can_pickup: true },
        { guardian_id: 'b', can_pickup: false },
      ],
    } as PickupCard;
    expect(allowedPickups(card).map((p) => p.guardian_id)).toEqual(['a']);
  });

  it('prefers a field error, then the detail', () => {
    const field = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'validation_failed',
        detail: 'Invalid',
        errors: [{ message: 'Enter a name.' }],
      },
    });
    expect(foError(field)).toBe('Enter a name.');
    const plain = new HttpErrorResponse({
      status: 409,
      error: { code: 'already_out', detail: 'Already out.' },
    });
    expect(foError(plain)).toBe('Already out.');
  });

  it('moves complaints only forward, with resolved reopenable and closed final', () => {
    expect(nextStatuses('open')).toEqual(['in_progress', 'resolved', 'closed']);
    expect(nextStatuses('in_progress')).toEqual(['resolved', 'closed']);
    expect(nextStatuses('resolved')).toEqual(['in_progress', 'closed']);
    expect(nextStatuses('closed')).toEqual([]);
  });

  it('titles trail entries', () => {
    const u = (from?: string, to?: string) =>
      ({ from_status: from, to_status: to }) as ComplaintUpdate;
    expect(updateTitle(u())).toBe('');
    expect(updateTitle(u('open', 'resolved'))).toBe('Resolved');
    expect(updateTitle(u('resolved', 'in_progress'))).toBe('Reopened');
  });
});
