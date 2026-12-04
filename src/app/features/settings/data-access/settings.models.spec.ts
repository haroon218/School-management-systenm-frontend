import { nextYearSuggestion } from '../components/year.drawer';
import { checkTerms, daysBetween, yearProgress } from './settings.models';

const year = { start_date: '2026-04-01', end_date: '2027-03-31' };

describe('settings helpers', () => {
  it('measures days and year progress', () => {
    expect(daysBetween('2026-04-01', '2026-04-11')).toBe(10);
    expect(yearProgress(year, '2026-03-01')).toBe(0);
    expect(yearProgress(year, '2027-06-01')).toBe(100);
    expect(yearProgress(year, '2026-09-30')).toBe(50);
  });

  it('checks terms like the backend', () => {
    expect(
      checkTerms(
        [
          { name: 'T1', start_date: '2026-04-01', end_date: '2026-08-31' },
          { name: 'T2', start_date: '2026-09-01', end_date: '2027-03-31' },
        ],
        year,
      ),
    ).toEqual([]);
    const problems = checkTerms(
      [
        { name: '', start_date: '2026-04-01', end_date: '2026-05-01' },
        { name: 'B', start_date: '2026-06-01', end_date: '2026-05-01' },
        { name: 'C', start_date: '2026-03-01', end_date: '2026-05-01' },
        { name: 'D', start_date: '2026-04-15', end_date: '2026-04-20' },
        { name: 'E', start_date: '', end_date: '' },
      ],
      year,
    );
    expect(problems.map((p) => [p.index, p.message])).toEqual([
      [0, 'Name the term.'],
      [1, 'Ends before it starts.'],
      [2, 'Must fall within the academic year.'],
      [4, 'Pick both dates.'],
      [0, 'Overlaps “C”.'],
      [3, 'Overlaps “”.'.replace('“”', '“another term”')],
    ]);
  });

  it('suggests the next academic year', () => {
    expect(nextYearSuggestion({ name: '2026–27', ...year }, '2026-12-04')).toEqual({
      name: '2027–28',
      start_date: '2027-04-01',
      end_date: '2028-03-31',
    });
    expect(
      nextYearSuggestion({ name: '2026', start_date: '2026-01-01', end_date: '2026-12-31' }, 'x'),
    ).toEqual({ name: '2027', start_date: '2027-01-01', end_date: '2027-12-31' });
    expect(nextYearSuggestion(undefined, '2026-12-04').name).toBe('2026–27');
  });
});
