import { describe, expect, it } from 'vitest';
import { BASIS_TEXT, pctText } from '../pages/transcript.page';
import { FamilyDemo, meanHalfUp } from './demo';

describe('family transcript (E10)', () => {
  it('rounds half up like the server', () => {
    expect(meanHalfUp([74.2, 75.25])).toBe(74.73);
    expect(meanHalfUp([])).toBeNull();
  });

  it('builds an earlier year result and this year from published exams', () => {
    const d = new FamilyDemo();
    const kid = d.children()[0]!.student_id;
    const t = d.transcript(kid);
    expect(t.years.map((y) => y.basis)).toEqual(['year', 'exam']);
    const now = t.years[1]!;
    expect(now.percentage).toBe(meanHalfUp(now.results.map((r) => r.percentage)));
    expect(t.cumulative_percentage).toBe(meanHalfUp([t.years[0]!.percentage!, now.percentage!]));
    expect(t.cgpa).toBeNull();
  });

  it('labels and formats', () => {
    expect(BASIS_TEXT.term).toBe('Average of term results');
    expect(pctText(null)).toBe('—');
    expect(pctText(82)).toBe('82%');
  });
});
