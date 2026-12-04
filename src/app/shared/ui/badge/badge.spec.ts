import { statusTone } from './badge';

describe('statusTone', () => {
  it.each([
    ['paid', 'success'],
    ['partially_paid', 'warning'],
    ['overdue', 'danger'],
    ['leave', 'info'],
    ['something_new', 'neutral'],
  ])('%s → %s', (status, tone) => {
    expect(statusTone(status)).toBe(tone);
  });
});
