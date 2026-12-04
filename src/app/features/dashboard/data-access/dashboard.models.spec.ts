import { collectionRate, overdueOf } from './dashboard.models';

describe('dashboard helpers', () => {
  it('computes the collection rate', () => {
    expect(collectionRate(75, 100)).toBe(75);
    expect(collectionRate(1, 3)).toBe(33);
    expect(collectionRate(5, 0)).toBeNull();
  });

  it('treats everything not current as overdue', () => {
    expect(
      overdueOf({
        outstanding_minor: 1000,
        current_minor: 600,
        d1_30_minor: 200,
        d31_60_minor: 100,
        d61_90_minor: 50,
        d90_plus_minor: 50,
      }),
    ).toBe(400);
  });
});
