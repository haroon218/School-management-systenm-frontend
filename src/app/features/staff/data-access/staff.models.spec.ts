import {
  type Employee,
  type EmployeeInput,
  employeePatch,
  groupBySection,
  tenure,
} from './staff.models';
import { StaffDemoBackend } from './staff.demo';

describe('staff models', () => {
  it('tenure counts whole months', () => {
    expect(tenure('2016-08-01', '2026-12-04')).toBe('10 yrs 4 mos');
    expect(tenure('2026-11-10', '2026-12-04')).toBe('under a month');
    expect(tenure('2025-12-04', '2026-12-04')).toBe('1 yr');
    expect(tenure('2027-01-01', '2026-12-04')).toBe('not started yet');
  });

  it('groupBySection groups subjects and sorts classes numerically', () => {
    const a = (cls: string, sec: string, subj: string) =>
      ({ section_id: cls + sec, class_name: cls, section_name: sec, subject_name: subj }) as never;
    expect(
      groupBySection([
        a('Class 10', 'A', 'Math'),
        a('Class 2', 'A', 'Math'),
        a('Class 2', 'A', 'Art'),
      ]),
    ).toEqual([
      { key: 'Class 2A', label: 'Class 2 A', subjects: ['Math', 'Art'] },
      { key: 'Class 10A', label: 'Class 10 A', subjects: ['Math'] },
    ]);
  });

  it('employeePatch sends only changes, blanks as ""', () => {
    const e = new StaffDemoBackend().get('emp-1') as Employee;
    const same: EmployeeInput = {
      first_name: e.first_name,
      last_name: e.last_name,
      gender: e.gender ?? '',
      dob: e.dob ?? '',
      national_id: e.national_id ?? '',
      phone: e.phone ?? '',
      email: e.email ?? '',
      department_id: e.department_id ?? '',
      designation_id: e.designation_id ?? '',
      employment_type: e.employment_type,
      is_teaching: e.is_teaching,
      joining_date: e.joining_date,
      address: e.address ?? {},
      emergency_contact: e.emergency_contact ?? {},
      qualifications: e.qualifications ?? [],
    };
    expect(employeePatch(e, same)).toEqual({});
    expect(
      employeePatch(e, { ...same, phone: '', department_id: '', address: { city: 'Karachi' } }),
    ).toEqual({
      phone: '',
      department_id: '',
      address: { city: 'Karachi' },
    });
  });
});

describe('StaffDemoBackend', () => {
  it('filters, pages, creates and mirrors the backend rules', () => {
    const d = new StaffDemoBackend();
    const teaching = d.list({ is_teaching: 'true', status: 'active' }, 100).data;
    expect(teaching.every((e) => e.is_teaching && e.status === 'active')).toBe(true);
    expect(d.list({ status: 'resigned' }, 100).data.map((e) => e.full_name)).toEqual([
      'Tahir Javed',
    ]);
    const p1 = d.list({}, 5);
    expect(p1.meta.has_more).toBe(true);
    expect(d.list({}, 5, p1.meta.next_cursor).data[0].id).not.toBe(p1.data[0].id);
    expect(d.list({ q: 'emp-001' }, 10).data[0].full_name).toBe('Ayesha Khan');

    const e = d.create({
      first_name: 'Hina',
      last_name: 'Aslam',
      designation_id: 'des-t',
      joining_date: '2026-09-01',
    });
    expect(e.employee_code).toMatch(/^EMP-0\d\d$/);
    expect(e.is_teaching).toBe(true); // from the designation
    expect(d.update(e.id, { designation_id: 'des-acc' }).is_teaching).toBe(false);
    expect(d.update(e.id, { is_teaching: true }).is_teaching).toBe(true);
    expect(d.update(e.id, { gender: 'female' }).gender).toBe('female');
    expect(d.update(e.id, { gender: '' }).gender).toBeNull();

    const err = (fn: () => unknown) => {
      try {
        fn();
      } catch (x) {
        return (x as { error: { code: string } }).error.code;
      }
      return null;
    };
    expect(err(() => d.create({ first_name: 'X', employee_code: 'EMP-001' }))).toBe(
      'employee_code_taken',
    );
    expect(err(() => d.setStatus(e.id, 'resigned'))).toBe('required');
    expect(err(() => d.setStatus(e.id, 'resigned', '2026-01-01'))).toBe('after');
    expect(d.setStatus(e.id, 'resigned', '2026-10-31').exit_date).toBe('2026-10-31');
    expect(d.setStatus(e.id, 'active').exit_date).toBeNull();

    expect(d.assignments('emp-3').map((a) => a.subject_name)).toContain('Mathematics');
    expect(d.assignments('emp-9')).toEqual([]);
    expect(
      d.sections('y-2627').filter((s) => s.class_teacher_id === 'emp-1').length,
    ).toBeGreaterThan(0);
  });
});
