import { describe, expect, it } from 'vitest';
import {
  ageOn,
  answerErrors,
  applicationErrors,
  applyPath,
  enquiryErrors,
  type FormField,
  formErrors,
  funnel,
  isDue,
  keyFor,
  scoreText,
  seatsLeft,
  type Summary,
} from './admissions.models';

const fields: FormField[] = [
  {
    key: 'religion',
    label: 'Religion',
    type: 'select',
    required: true,
    options: ['Islam', 'Other'],
  },
  { key: 'siblings', label: 'Siblings', type: 'number', required: false },
  { key: 'consent', label: 'I agree', type: 'checkbox', required: true },
];

describe('admissions models', () => {
  it('formats scores and ages', () => {
    expect(scoreText(72.5, 100)).toBe('72.5 / 100 (72.5%)');
    expect(scoreText(null, 100)).toBe('—');
    expect(ageOn('2019-06-15', '2026-06-14')).toBe(6);
    expect(ageOn('2019-06-15', '2026-06-15')).toBe(7);
  });

  it('finds due follow-ups only on open enquiries', () => {
    expect(isDue({ next_follow_up: '2026-12-04', status: 'contacted' }, '2026-12-04')).toBe(true);
    expect(isDue({ next_follow_up: '2026-12-05', status: 'new' }, '2026-12-04')).toBe(false);
    expect(isDue({ next_follow_up: '2026-12-01', status: 'lost' }, '2026-12-04')).toBe(false);
    expect(isDue({ next_follow_up: null, status: 'new' }, '2026-12-04')).toBe(false);
  });

  it('counts seats left and the funnel', () => {
    expect(seatsLeft({ capacity: 30, enrolled: 28, accepted: 3 })).toBe(0);
    expect(seatsLeft({ capacity: null, enrolled: 28, accepted: 3 })).toBeNull();
    const s: Summary = {
      academic_year_id: 'y',
      enquiries: { new: 2, contacted: 1, visited: 1, applied: 3, lost: 1 },
      follow_ups_due: 1,
      applications: {
        submitted: 2,
        test_scheduled: 1,
        accepted: 2,
        waitlisted: 1,
        rejected: 1,
        enrolled: 3,
        withdrawn: 0,
      },
    };
    expect(funnel(s).map((x) => x.value)).toEqual([8, 10, 5, 3]);
  });

  it('validates enquiries and applications', () => {
    expect(
      enquiryErrors({ student_name: ' ', guardian_name: 'A', phone: '12', source: 'walk_in' }),
    ).toEqual(["Enter the child's name.", 'Enter a phone number.']);
    const ok = {
      class_id: 'c',
      first_name: 'Ali',
      last_name: '',
      dob: '2019-01-01',
      gender: 'male' as const,
      guardian_name: 'Raza',
      guardian_relationship: 'father' as const,
      guardian_phone: '0300 1234567',
    };
    expect(applicationErrors(ok, '2026-12-04')).toEqual([]);
    expect(applicationErrors({ ...ok, dob: '2027-01-01', gender: '' }, '2026-12-04')).toEqual([
      "The date of birth can't be in the future.",
      'Pick the gender.',
    ]);
  });

  it('checks answers strictly online and loosely at the office', () => {
    expect(answerErrors(fields, { religion: 'Islam' }, true)).toEqual(['I agree is required.']);
    expect(answerErrors(fields, { religion: 'Islam' }, false)).toEqual([]);
    expect(answerErrors(fields, { religion: 'Hindu', consent: true }, true)).toEqual([
      'Religion: pick one of the options.',
    ]);
  });

  it('validates the form builder and derives keys', () => {
    expect(keyFor('Previous school name?')).toBe('previous_school_name');
    expect(keyFor('???')).toBe('question');
    const base = {
      is_open: true,
      academic_year_id: null,
      class_ids: [],
      intro: '',
      application_fee_minor: 0,
      closes_on: null,
      fields: [
        { key: 'a', label: 'A', type: 'text' as const, required: false },
        { key: 'a', label: '', type: 'select' as const, required: false, options: [] },
      ],
    };
    expect(formErrors(base)).toEqual([
      'Pick the academic year applications are for.',
      'Pick at least one class that takes applications.',
      'Question 2: give it a label.',
      'Question 2: another question already uses “a”.',
      'Question 2: add at least one option.',
    ]);
    expect(applyPath('greenfield', 'MAIN')).toBe('/apply/greenfield/main');
  });
});
