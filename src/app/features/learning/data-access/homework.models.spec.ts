import { describe, expect, it } from 'vitest';
import { checkMarks, fromDueAt, sectionsOf, toDueAt, type Target } from './homework.models';

const t = (section: string, subject: string): Target => ({
  section_id: section,
  section_name: section.slice(-1).toUpperCase(),
  class_id: 'c',
  class_name: 'Grade 5',
  branch_id: 'b',
  subject_id: subject,
  subject_name: subject,
});

describe('homework models', () => {
  it('groups targets into sections with their subjects', () => {
    const s = sectionsOf([t('s-a', 'maths'), t('s-b', 'science'), t('s-a', 'english')]);
    expect(s.map((x) => x.id)).toEqual(['s-a', 's-b']);
    expect(s[0].label).toBe('Grade 5 A');
    expect(s[0].subjects.map((j) => j.name)).toEqual(['maths', 'english']);
  });

  it('round-trips a local due date and time', () => {
    const iso = toDueAt('2026-12-10', '14:30');
    expect(fromDueAt(iso)).toEqual({ date: '2026-12-10', time: '14:30' });
    expect(fromDueAt(toDueAt('2026-12-10', ''))).toEqual({ date: '2026-12-10', time: '23:59' });
  });

  it('checks marks against the maximum', () => {
    expect(checkMarks('', null)).toEqual({});
    expect(checkMarks('7', 10)).toEqual({ value: 7 });
    expect(checkMarks('0', 10)).toEqual({ value: 0 });
    expect(checkMarks('11', 10).error).toContain('10');
    expect(checkMarks('7.5', 10).error).toBeDefined();
    expect(checkMarks('', 10).error).toBeDefined();
  });
});
