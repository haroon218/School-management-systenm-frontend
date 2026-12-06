import { describe, expect, it } from 'vitest';
import { FamilyDemo } from './demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

describe('FamilyDemo', () => {
  it('lists the family’s children', () => {
    expect(new FamilyDemo().children().map((c) => c.full_name)).toEqual([
      'Ahmed Khan',
      'Ayesha Khan',
    ]);
  });

  it('marks a notice read when opened and acknowledges only those that ask', () => {
    const d = new FamilyDemo();
    expect(d.listNotices(true).map((n) => n.id)).toEqual(['n-1']);
    expect(d.notice('n-1').read_at).not.toBeNull();
    expect(d.listNotices(true)).toEqual([]);
    expect(d.acknowledge('n-1').acknowledged_at).not.toBeNull();
    expect(code(() => d.acknowledge('n-2'))).toBe('no_ack_needed');
    expect(code(() => d.notice('nope'))).toBe('not_found');
  });
});
