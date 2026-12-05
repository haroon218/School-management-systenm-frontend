import { describe, expect, it } from 'vitest';
import { alertLabel, feeRange, mapLink, rides } from './transport.models';

describe('transport models', () => {
  it('labels expiry alerts', () => {
    expect(alertLabel({ expired: true, days_left: -3 })).toBe('Expired 3 days ago');
    expect(alertLabel({ expired: true, days_left: -1 })).toBe('Expired yesterday');
    expect(alertLabel({ expired: false, days_left: 0 })).toBe('Expires today');
    expect(alertLabel({ expired: false, days_left: 12 })).toBe('Expires in 12 days');
  });

  it('gives a fee range only when fees differ', () => {
    expect(feeRange({ stop_count: 0, min_fee_minor: 0, max_fee_minor: 0 })).toEqual([]);
    expect(feeRange({ stop_count: 2, min_fee_minor: 300000, max_fee_minor: 300000 })).toEqual([
      300000,
    ]);
    expect(feeRange({ stop_count: 2, min_fee_minor: 250000, max_fee_minor: 300000 })).toEqual([
      250000, 300000,
    ]);
  });

  it('matches riders to trips and links stops to a map', () => {
    expect([rides('both', 'drop'), rides('pickup', 'drop'), rides('drop', 'drop')]).toEqual([
      true,
      false,
      true,
    ]);
    expect(mapLink({ lat: 31.5, lng: 74.3 })).toBe('https://www.google.com/maps?q=31.5,74.3');
    expect(mapLink({ lat: null, lng: null })).toBeNull();
  });
});
