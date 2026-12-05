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

describe('StudentsDemoBackend CSV import', () => {
  it('dry-runs rows, then commits only the valid ones', () => {
    vi.useFakeTimers();
    try {
      const d = new StudentsDemoBackend();
      const before = d.students.length;
      const csv = [
        'Student Name,DOB,Sex,Grade,Section,Father,Father Mobile',
        'Ayesha Malik,14/03/2017,F,Class 3,A,Imran Malik,0300-1112233',
        'Hira Shah,31/02/2017,F,Class 3,A,Ali Shah,0333-1111111',
        'Omar Farooq,05/05/2016,M,Class 9,,Farooq Khan,0345-2222222',
      ].join('\n');
      expect(code(() => d.createImport({ branch_id: 'b-main', csv }))).toBe('validation_failed');
      const imp = d.createImport({ branch_id: 'b-main', academic_year_id: 'y-2627', csv });
      expect(imp.status).toBe('validating');
      expect(code(() => d.commitImport(imp.id, true))).toBe('import_not_ready');
      vi.advanceTimersByTime(1500);
      const v = d.getImport(imp.id);
      expect(v.status).toBe('validated');
      expect(v.error_rows).toBe(2);
      expect(v.errors.map((e) => [e.row, e.field])).toEqual([
        [3, 'dob'],
        [4, 'class'],
      ]);
      expect(d.students.length).toBe(before); // dry run rolled back
      expect(code(() => d.commitImport(imp.id, false))).toBe('import_has_errors');
      d.commitImport(imp.id, true);
      vi.advanceTimersByTime(2000);
      const done = d.getImport(imp.id);
      expect(done.status).toBe('done');
      expect(done.committed_rows).toBe(1);
      expect(d.students.length).toBe(before + 1);
      expect(d.listImports()[0].id).toBe(imp.id);
    } finally {
      vi.useRealTimers();
    }
  });

  it('promotes a class into the planned year, all or nothing', () => {
    const d = new StudentsDemoBackend();
    const ov = d.promotionOverview('y-2627', 'y-2728');
    const cls = ov.classes.find((c) => c.next_class_id && c.active > 1)!;
    const roster = d.promotionRoster('y-2627', 'y-2728', cls.id);
    expect(roster.length).toBe(cls.active);
    const sec = ov.sections.find((s) => s.class_id === cls.next_class_id)!;
    // A bad row refuses the whole batch.
    const bad = roster.map((r, i) => ({
      enrollment_id: r.enrollment_id,
      action: 'promote' as const,
      class_id: cls.next_class_id,
      section_id: i === 0 ? 'nope' : sec.id,
    }));
    expect(
      code(() => d.applyPromotion({ from_year_id: 'y-2627', to_year_id: 'y-2728', items: bad })),
    ).toBeTruthy();
    expect(d.promotionRoster('y-2627', 'y-2728', cls.id).every((r) => !r.already_placed)).toBe(
      true,
    );
    const [first, ...others] = roster;
    const res = d.applyPromotion({
      from_year_id: 'y-2627',
      to_year_id: 'y-2728',
      leave_reason: 'Moved city',
      items: [
        { enrollment_id: first.enrollment_id, action: 'leave' },
        ...others.map((r) => ({
          enrollment_id: r.enrollment_id,
          action: 'promote' as const,
          class_id: cls.next_class_id,
          section_id: null,
        })),
      ],
    });
    expect(res).toEqual({ promoted: others.length, detained: 0, graduated: 0, left: 1 });
    expect(d.promotionOverview('y-2627', 'y-2728').classes.find((c) => c.id === cls.id)!.done).toBe(
      cls.active,
    );
  });

  it('refuses promoting into the same or an earlier year', () => {
    const d = new StudentsDemoBackend();
    expect(code(() => d.promotionOverview('y-2627', 'y-2627'))).toBeTruthy();
  });

  it('invites a guardian to the portal only with an email', () => {
    const d = new StudentsDemoBackend();
    const all = d.list({ status: 'active' }, 100).data;
    const links = all.flatMap((x) => d.get(x.id).guardians);
    const noEmail = links.find((g) => !g.email)!;
    const withEmail = links.find((g) => g.email)!;
    expect(code(() => d.invitePortal(noEmail.guardian_id))).toBe('guardian_email_required');
    expect(d.invitePortal(withEmail.guardian_id)).toBe('invited');
    const s = all.find((x) =>
      d.get(x.id).guardians.some((g) => g.guardian_id === withEmail.guardian_id),
    )!;
    expect(
      d.get(s.id).guardians.find((g) => g.guardian_id === withEmail.guardian_id)!.portal_status,
    ).toBe('invited');
  });
});

describe('StudentsDemoBackend documents', () => {
  it('attaches, verifies and removes documents', () => {
    const d = new StudentsDemoBackend();
    expect(d.documents('stu-1').length).toBe(2);
    const doc = d.addDocument('stu-2', 'medical', 'f-1', {
      name: 'x.pdf',
      size: 10,
      type: 'application/pdf',
    });
    expect(code(() => d.addDocument('stu-2', 'other', 'f-1'))).toBe('not_ready');
    expect(d.verifyDocument('stu-2', doc.id).verified_at).toBeTruthy();
    d.removeDocument('stu-2', doc.id);
    expect(d.documents('stu-2')).toEqual([]);
    expect(code(() => d.removeDocument('stu-2', doc.id))).toBe('not_found');
  });
});
