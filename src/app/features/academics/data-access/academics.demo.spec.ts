import { HttpErrorResponse } from '@angular/common/http';
import { AcademicsDemoBackend } from './academics.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as HttpErrorResponse).error as { code: string }).code;
  }
  return null;
};

describe('AcademicsDemoBackend', () => {
  it('mirrors the backend rules for structure, curriculum and assignments', () => {
    const d = new AcademicsDemoBackend();
    expect(
      code(() => d.saveClass(null, { branch_id: 'b-main', name: 'X', code: 'c1', sort: 1 })),
    ).toBe('class_code_taken');
    expect(code(() => d.deleteClass('cls-1'))).toBe('class_in_use');
    expect(code(() => d.saveSection('sec-c1-a', { name: 'b' }))).toBe('section_name_taken');
    expect(code(() => d.clone('y-2526', 'y-2627'))).toBe('target_not_empty');
    expect(code(() => d.saveSection(d.listSections('y-2526')[0].id, { name: 'Z' }))).toBe(
      'year_closed',
    );
    expect(code(() => d.deleteSubject('sub-mat'))).toBe('subject_in_use');

    // A subject with a teacher can't leave the curriculum; one without can.
    const cur = d.curriculum('cls-3', 'y-2627');
    const keep = (ids: string[]) => ({
      academic_year_id: 'y-2627',
      elective_groups: [],
      subjects: cur.subjects
        .filter((s) => ids.includes(s.subject_id))
        .map((s) => ({ ...s, elective_group: null })),
    });
    expect(code(() => d.setCurriculum('cls-3', keep(['sub-eng'])))).toBe('class_subject_in_use');
    const all = cur.subjects.map((s) => s.subject_id).filter((x) => x !== 'sub-fre');
    expect(d.setCurriculum('cls-3', keep(all)).subjects.length).toBe(cur.subjects.length - 1);

    expect(code(() => d.assign('sec-c3-a', 'sub-eng', 'emp-2', 'primary'))).toBe('primary_exists');
    expect(code(() => d.assign('sec-c3-a', 'sub-fre', 'emp-2', 'primary'))).toBe(
      'subject_not_in_class',
    );
    expect(d.assign('sec-c3-a', 'sub-eng', 'emp-2', 'assistant').role).toBe('assistant');
  });
});
