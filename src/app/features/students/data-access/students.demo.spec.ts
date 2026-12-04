import { HttpErrorResponse } from '@angular/common/http';
import { StudentsDemoBackend } from './students.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as HttpErrorResponse).error as { code: string }).code;
  }
  return null;
};

describe('StudentsDemoBackend', () => {
  it('lists, filters and pages students', () => {
    const d = new StudentsDemoBackend();
    const all = d.list({ status: 'active', academic_year_id: 'y-2627' }, 100);
    expect(all.data.length).toBeGreaterThan(30);
    const page = d.list({ status: 'active', academic_year_id: 'y-2627' }, 10);
    expect(page.data.length).toBe(10);
    expect(page.meta.has_more).toBe(true);
    const next = d.list(
      { status: 'active', academic_year_id: 'y-2627' },
      10,
      page.meta.next_cursor!,
    );
    expect(next.data[0].id).not.toBe(page.data[0].id);
    // Guardian-phone search finds the child.
    const s = d.get(all.data[0].id);
    const phone = s.guardians[0].phone;
    const hits = d.list({ q: phone }, 100).data.map((x) => x.id);
    expect(hits).toContain(s.id);
  });

  it('admits a student with guardians and mirrors placement and guardian rules', () => {
    const d = new StudentsDemoBackend();
    const existing = d.searchGuardians('0300')[0];
    const s = d.create({
      branch_id: 'b-main',
      first_name: 'Ayaan',
      last_name: 'Khan',
      dob: '2018-05-12',
      gender: 'male',
      guardians: [
        {
          guardian_id: existing.id,
          relationship: 'father',
          is_primary_contact: true,
          is_fee_payer: true,
          can_pickup: true,
          lives_with: true,
        },
      ],
      enrollment: { academic_year_id: 'y-2627', class_id: 'cls-1', section_id: 'sec-c1-a' },
    });
    expect(s.admission_no).toMatch(/^GGS-/);
    expect(s.siblings.length).toBeGreaterThan(0);
    expect(
      code(() => d.create({ ...d.get(s.id), branch_id: 'b-main', guardians: [] } as never)),
    ).toBe('admission_no_taken');
    expect(code(() => d.enroll(s.id, { academic_year_id: 'y-2627', class_id: 'cls-1' }))).toBe(
      'already_enrolled',
    );

    const enr = s.enrollments[0];
    const other = d
      .list({ section_id: 'sec-c1-a' }, 100)
      .data.find((x) => x.id !== s.id && x.enrollment?.roll_no);
    if (other)
      expect(code(() => d.placement(enr.id, 'sec-c1-a', other.enrollment!.roll_no))).toBe(
        'roll_no_taken',
      );

    const g = d.createGuardian({ full_name: 'Sadia Khan', phone: '0333-9999999' });
    d.linkGuardian(s.id, g.id, {
      relationship: 'mother',
      is_primary_contact: false,
      is_fee_payer: false,
      can_pickup: true,
      lives_with: true,
    });
    expect(code(() => d.unlinkGuardian(s.id, existing.id))).toBe('primary_contact_required');
    d.unlinkGuardian(s.id, g.id);
    expect(d.get(s.id).guardians.length).toBe(1);
  });
});
