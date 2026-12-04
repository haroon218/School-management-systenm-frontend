import {
  ageOn,
  checkGuardians,
  GuardianDraft,
  GuardianSummary,
  LinkFlags,
  toCreateRequest,
} from './students.models';

const flags = (over: Partial<LinkFlags> = {}): LinkFlags => ({
  relationship: 'father',
  is_primary_contact: false,
  is_fee_payer: false,
  can_pickup: true,
  lives_with: true,
  ...over,
});
const existing = (id: string, phone: string, over: Partial<LinkFlags> = {}): GuardianDraft => ({
  kind: 'existing',
  guardian: {
    id,
    full_name: id,
    phone,
    email: null,
    user_id: null,
    student_count: 1,
  } as GuardianSummary,
  ...flags(over),
});
const fresh = (phone: string, over: Partial<LinkFlags> = {}): GuardianDraft => ({
  kind: 'new',
  fields: { full_name: ' Sadia Khan ', phone, email: '  ', occupation: 'Teacher' },
  ...flags({ relationship: 'mother', ...over }),
});

describe('students models', () => {
  it('ageOn counts completed years', () => {
    expect(ageOn('2018-05-12', '2026-05-11')).toBe(7);
    expect(ageOn('2018-05-12', '2026-05-12')).toBe(8);
    expect(ageOn(null, '2026-01-01')).toBeNull();
    expect(ageOn('2030-01-01', '2026-01-01')).toBeNull();
  });

  it('checkGuardians enforces the wizard rules', () => {
    expect(checkGuardians([])).toMatch(/at least one/);
    expect(checkGuardians([existing('g1', '0300-1')])).toMatch(/primary/);
    expect(
      checkGuardians([
        existing('g1', '0300-1', { is_primary_contact: true }),
        existing('g2', '0300-2', { is_primary_contact: true }),
      ]),
    ).toMatch(/primary/);
    expect(
      checkGuardians([
        existing('g1', '0300-1', { is_primary_contact: true }),
        existing('g1', '0300-2'),
      ]),
    ).toMatch(/twice/);
    expect(
      checkGuardians([existing('g1', '0300 1', { is_primary_contact: true }), fresh('03001')]),
    ).toMatch(/phone/);
    expect(
      checkGuardians([existing('g1', '0300-1', { is_primary_contact: true }), fresh('0300-2')]),
    ).toBeNull();
  });

  it('toCreateRequest drops blanks and maps guardians and enrollment', () => {
    const req = toCreateRequest(
      'b-main',
      {
        first_name: ' Ayaan ',
        last_name: 'Khan',
        dob: '2018-05-12',
        gender: 'male',
        admission_no: '',
        blood_group: null,
        national_id: ' ',
        religion: 'Islam',
        address: { line1: '', city: 'Lahore' } as never,
        previous_school: null,
        medical_notes: null,
        admission_date: null,
        category: null,
      },
      [existing('g1', '0300-1', { is_primary_contact: true }), fresh('0300-2')],
      { academic_year_id: 'y', class_id: 'c', section_id: '', roll_no: ' 9 ' },
    );
    expect(req.first_name).toBe('Ayaan');
    expect('admission_no' in req).toBe(false);
    expect('national_id' in req).toBe(false);
    expect(req.religion).toBe('Islam');
    expect(req.address).toEqual({ city: 'Lahore' });
    expect(req.guardians[0]).toMatchObject({ guardian_id: 'g1', is_primary_contact: true });
    expect(req.guardians[1]).toMatchObject({
      guardian: { full_name: 'Sadia Khan', phone: '0300-2', occupation: 'Teacher' },
      relationship: 'mother',
    });
    expect(req.enrollment).toEqual({ academic_year_id: 'y', class_id: 'c', roll_no: '9' });

    const noClass = toCreateRequest('b', req as never, [], null);
    expect(noClass.enrollment).toBeUndefined();
  });
});
