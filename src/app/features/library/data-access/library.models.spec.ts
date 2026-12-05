import { describe, expect, it } from 'vitest';
import { dueLabel, owed, parseAccessions, parseAuthors, type Issue } from './library.models';

describe('library models', () => {
  it('parses author lists without blanks or repeats', () => {
    expect(parseAuthors(' E. B.  White ; e. b. white\nRoald Dahl;')).toEqual([
      'E. B. White',
      'Roald Dahl',
    ]);
  });

  it('parses accession numbers by comma or line', () => {
    expect(parseAccessions('R-1, R-2\n\nR-3 ')).toEqual(['R-1', 'R-2', 'R-3']);
  });

  it('labels a loan and totals what is owed', () => {
    const i = {
      returned_at: null,
      overdue: true,
      days_overdue: 1,
      fine_minor: 500,
      charge_minor: 2000,
    } as Issue;
    expect(dueLabel(i)).toBe('1 day overdue');
    expect(dueLabel({ ...i, days_overdue: 4 })).toBe('4 days overdue');
    expect(dueLabel({ ...i, overdue: false })).toBe('On loan');
    expect(dueLabel({ ...i, returned_at: '2026-01-01' })).toBe('Returned');
    expect(owed(i)).toBe(2500);
  });
});
