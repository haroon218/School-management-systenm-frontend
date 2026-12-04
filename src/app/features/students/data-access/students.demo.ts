import { HttpErrorResponse } from '@angular/common/http';
import type { ListResponse } from '../../../core/http/api.models';
import type {
  ClassOption,
  Enrollment,
  GuardianFields,
  GuardianLink,
  GuardianSummary,
  LinkFlags,
  SectionOption,
  Student,
  StudentCreateRequest,
  StudentFilters,
  StudentProfileInput,
  StudentSummary,
} from './students.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

let seq = 700;
const nid = (p: string) => `${p}-${++seq}`;

/** Same IDs as the academics demo so the two features agree on classes and sections. */
const CLASSES: ClassOption[] = [
  ['cls-nur', 'Nursery', 1],
  ['cls-prep', 'Prep', 2],
  ['cls-1', 'Class 1', 3],
  ['cls-2', 'Class 2', 4],
  ['cls-3', 'Class 3', 5],
  ['cls-4', 'Class 4', 6],
  ['cls-5', 'Class 5', 7],
  ['cls-6', 'Class 6', 8],
].map(([id, name, sort]) => ({ id: id as string, name: name as string, sort: sort as number }));

const CODE: Record<string, string> = {
  'cls-nur': 'nur',
  'cls-prep': 'prep',
  'cls-1': 'c1',
  'cls-2': 'c2',
  'cls-3': 'c3',
  'cls-4': 'c4',
  'cls-5': 'c5',
  'cls-6': 'c6',
};

const SECTIONS: SectionOption[] = CLASSES.flatMap((c) =>
  (c.sort <= 2 || c.sort === 8 ? ['A'] : ['A', 'B']).map((n) => ({
    id: `sec-${CODE[c.id]}-${n.toLowerCase()}`,
    class_id: c.id,
    name: n,
    capacity: c.sort <= 2 ? 25 : 35,
  })),
);

const YEARS: Record<string, string> = {
  'y-2627': '2026–27',
  'y-2526': '2025–26',
  'y-2627n': '2026–27',
};
const CLOSED = new Set(['y-2526']);

const FIRST_M = [
  'Ahmed',
  'Ali',
  'Hassan',
  'Ibrahim',
  'Musa',
  'Rayan',
  'Saad',
  'Taha',
  'Zayan',
  'Yusuf',
  'Hamza',
  'Umar',
];
const FIRST_F = [
  'Aisha',
  'Fatima',
  'Hira',
  'Inaya',
  'Maryam',
  'Noor',
  'Sana',
  'Zara',
  'Amna',
  'Hafsa',
  'Khadija',
  'Laiba',
];
const LAST = [
  'Khan',
  'Malik',
  'Qureshi',
  'Sheikh',
  'Butt',
  'Chaudhry',
  'Raza',
  'Siddiqui',
  'Iqbal',
  'Hussain',
  'Mirza',
  'Javed',
];
const FATHER = [
  'Imran',
  'Kashif',
  'Naveed',
  'Shahid',
  'Tariq',
  'Waqar',
  'Asad',
  'Bilal',
  'Faisal',
  'Junaid',
  'Rizwan',
  'Zahid',
];

interface StoredGuardian extends GuardianSummary {
  alt_phone: string | null;
  occupation: string | null;
}

interface StoredLink extends LinkFlags {
  student_id: string;
  guardian_id: string;
}

type Stored = Omit<Student, 'guardians' | 'enrollments' | 'siblings' | 'full_name'>;

/** In-memory students for demo mode: ~45 students in 2026–27 at Main Campus, some families with siblings. */
export class StudentsDemoBackend {
  students: Stored[] = [];
  guardians: StoredGuardian[] = [];
  links: StoredLink[] = [];
  enrollments: (Enrollment & { student_id: string })[] = [];
  private admissionSeq = 1043;

  constructor() {
    let n = 0;
    let family = 0;
    for (const sec of SECTIONS) {
      const count = sec.class_id === 'cls-nur' || sec.class_id === 'cls-prep' ? 2 : 3;
      for (let i = 0; i < count; i++, n++) {
        // Every 4th student joins the previous family (a sibling).
        const sibling = n % 4 === 3 && this.guardians.length > 0;
        const fam = sibling ? family - 1 : family++;
        const last = LAST[fam % LAST.length];
        const female = n % 2 === 1;
        const first = (female ? FIRST_F : FIRST_M)[(n * 5) % 12];
        const year =
          2020 - Math.floor((CLASSES.find((c) => c.id === sec.class_id)!.sort * 12) / 12);
        const id = `stu-${n + 1}`;
        this.students.push({
          id,
          branch_id: 'b-main',
          admission_no: `GGS-${String(1000 + n).padStart(5, '0')}`,
          first_name: first,
          last_name: last,
          dob: `${year}-${String((n % 12) + 1).padStart(2, '0')}-${String((n % 27) + 1).padStart(2, '0')}`,
          gender: female ? 'female' : 'male',
          blood_group: ['A+', 'B+', 'O+', 'AB+', null][n % 5],
          national_id: null,
          religion: 'Islam',
          nationality: 'PK',
          photo_file_id: null,
          address: { line1: `House ${10 + fam}, Street ${(fam % 9) + 1}`, city: 'Lahore' },
          previous_school: null,
          medical_notes: n % 9 === 0 ? 'Mild asthma — inhaler in bag.' : null,
          admission_date: '2024-04-01',
          category: n % 10 === 0 ? 'Staff child' : null,
          house_id: null,
          status: n === 7 ? 'suspended' : 'active',
          created_at: new Date(2024, 3, 1 + n).toISOString(),
          updated_at: new Date(2024, 3, 1 + n).toISOString(),
        });
        if (!sibling) {
          const gid = `gdn-${fam + 1}`;
          this.guardians.push({
            id: gid,
            full_name: `${FATHER[fam % FATHER.length]} ${last}`,
            phone: `0300-${String(1234500 + fam * 7).slice(0, 7)}`,
            alt_phone: null,
            email:
              fam % 3 === 0 ? `${FATHER[fam % FATHER.length].toLowerCase()}@example.com` : null,
            occupation: ['Engineer', 'Doctor', 'Business', 'Teacher'][fam % 4],
            user_id: null,
            student_count: 0,
          });
          if (fam % 2 === 0) {
            this.guardians.push({
              id: `gdn-${fam + 1}m`,
              full_name: `${FIRST_F[(fam * 7) % 12]} ${last}`,
              phone: `0321-${String(7654300 + fam * 3).slice(0, 7)}`,
              alt_phone: null,
              email: null,
              occupation: null,
              user_id: null,
              student_count: 0,
            });
          }
        }
        const gid = `gdn-${fam + 1}`;
        this.link(id, gid, {
          relationship: 'father',
          is_primary_contact: true,
          is_fee_payer: true,
          can_pickup: true,
          lives_with: true,
        });
        if (this.guardians.some((g) => g.id === `${gid}m`))
          this.link(id, `${gid}m`, {
            relationship: 'mother',
            is_primary_contact: false,
            is_fee_payer: false,
            can_pickup: true,
            lives_with: true,
          });
        this.enrollments.push({
          id: nid('enr'),
          student_id: id,
          academic_year_id: 'y-2627',
          academic_year_name: YEARS['y-2627'],
          class_id: sec.class_id,
          class_name: CLASSES.find((c) => c.id === sec.class_id)!.name,
          section_id: sec.id,
          section_name: sec.name,
          roll_no: String(i + 1),
          status: 'active',
          enrolled_on: '2026-04-01',
          left_on: null,
          leave_reason: null,
        });
      }
    }
  }

  private link(student_id: string, guardian_id: string, f: LinkFlags): void {
    this.links.push({ student_id, guardian_id, ...f });
  }

  private branchOpen(yearId: string): void {
    if (CLOSED.has(yearId)) throw fail(422, 'year_closed', 'This academic year is closed.');
  }

  private find(id: string): Stored {
    const s = this.students.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Student not found.');
    return s;
  }

  private summary(s: Stored, yearId?: string): StudentSummary {
    const e =
      this.enrollments.find(
        (x) => x.student_id === s.id && (!yearId || x.academic_year_id === yearId),
      ) ?? null;
    return {
      id: s.id,
      branch_id: s.branch_id,
      admission_no: s.admission_no,
      full_name: `${s.first_name} ${s.last_name}`.trim(),
      first_name: s.first_name,
      last_name: s.last_name,
      gender: s.gender,
      dob: s.dob,
      status: s.status,
      photo_file_id: null,
      created_at: s.created_at,
      enrollment: e && {
        id: e.id,
        academic_year_id: e.academic_year_id,
        class_id: e.class_id,
        class_name: e.class_name,
        section_id: e.section_id,
        section_name: e.section_name,
        roll_no: e.roll_no,
        status: e.status,
      },
    };
  }

  // ── Lookups ─────────────────────────────────────────────────────────────
  classes(branchId?: string): ClassOption[] {
    return branchId && branchId !== 'b-main' ? [] : CLASSES;
  }

  sections(yearId?: string, branchId?: string): SectionOption[] {
    return yearId === 'y-2627' && (!branchId || branchId === 'b-main') ? SECTIONS : [];
  }

  // ── Students ────────────────────────────────────────────────────────────
  list(
    f: Partial<StudentFilters> & { branch_id?: string; academic_year_id?: string },
    limit: number,
    cursor?: string,
  ): ListResponse<StudentSummary> {
    const q = (f.q ?? '').trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const rows = this.students
      .filter((s) => !f.branch_id || s.branch_id === f.branch_id)
      .filter((s) => !f.status || s.status === f.status)
      .map((s) => this.summary(s, f.academic_year_id))
      .filter((s) => !f.class_id || s.enrollment?.class_id === f.class_id)
      .filter((s) => !f.section_id || s.enrollment?.section_id === f.section_id)
      .filter((s) => {
        if (!q) return true;
        if (s.full_name.toLowerCase().includes(q) || s.admission_no.toLowerCase().includes(q))
          return true;
        if (digits.length < 4) return false;
        return this.links
          .filter((l) => l.student_id === s.id)
          .some((l) =>
            this.guardians
              .find((g) => g.id === l.guardian_id)!
              .phone.replace(/\D/g, '')
              .includes(digits),
          );
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const start = cursor ? Number(cursor) : 0;
    const data = rows.slice(start, start + limit);
    const more = start + limit < rows.length;
    return {
      data,
      meta: { has_more: more, next_cursor: more ? String(start + limit) : undefined, limit },
    };
  }

  get(id: string): Student {
    const s = this.find(id);
    const links = this.links.filter((l) => l.student_id === id);
    const guardians: GuardianLink[] = links.map((l) => {
      const g = this.guardians.find((x) => x.id === l.guardian_id)!;
      return {
        guardian_id: g.id,
        full_name: g.full_name,
        phone: g.phone,
        email: g.email,
        user_id: g.user_id,
        relationship: l.relationship,
        is_primary_contact: l.is_primary_contact,
        is_fee_payer: l.is_fee_payer,
        can_pickup: l.can_pickup,
        lives_with: l.lives_with,
      };
    });
    const gids = new Set(links.map((l) => l.guardian_id));
    const siblingIds = new Set(
      this.links
        .filter((l) => gids.has(l.guardian_id) && l.student_id !== id)
        .map((l) => l.student_id),
    );
    return {
      ...s,
      full_name: `${s.first_name} ${s.last_name}`.trim(),
      guardians: guardians.sort(
        (a, b) => Number(b.is_primary_contact) - Number(a.is_primary_contact),
      ),
      enrollments: this.enrollments
        .filter((e) => e.student_id === id)
        .map(({ student_id: _s, ...e }) => e)
        .sort((a, b) => b.academic_year_id.localeCompare(a.academic_year_id)),
      siblings: this.students
        .filter((x) => siblingIds.has(x.id))
        .map((x) => ({
          id: x.id,
          admission_no: x.admission_no,
          full_name: `${x.first_name} ${x.last_name}`,
          branch_id: x.branch_id,
          status: x.status,
        })),
    };
  }

  create(req: StudentCreateRequest): Student {
    const admission =
      req.admission_no?.trim().toUpperCase() ||
      `GGS-${String(++this.admissionSeq).padStart(5, '0')}`;
    if (this.students.some((s) => s.admission_no === admission))
      throw fail(409, 'admission_no_taken', 'Another student already has this admission number.');
    if (req.enrollment)
      this.checkPlacement(
        req.enrollment.academic_year_id,
        req.enrollment.section_id,
        req.enrollment.roll_no,
      );
    const now = new Date().toISOString();
    const id = nid('stu');
    this.students.push({
      id,
      branch_id: req.branch_id,
      admission_no: admission,
      first_name: req.first_name!,
      last_name: req.last_name ?? '',
      dob: req.dob ?? null,
      gender: req.gender ?? 'other',
      blood_group: req.blood_group ?? null,
      national_id: req.national_id ?? null,
      religion: req.religion ?? null,
      nationality: null,
      photo_file_id: null,
      address: req.address ?? null,
      previous_school: req.previous_school ?? null,
      medical_notes: req.medical_notes ?? null,
      admission_date: req.admission_date ?? now.slice(0, 10),
      category: req.category ?? null,
      house_id: null,
      status: 'active',
      created_at: now,
      updated_at: now,
    });
    for (const g of req.guardians) {
      let gid = g.guardian_id;
      if (!gid) gid = this.createGuardian(g.guardian!).id;
      const { guardian_id: _a, guardian: _b, ...flags } = g;
      this.link(id, gid, flags);
    }
    if (req.enrollment) this.enroll(id, req.enrollment);
    return this.get(id);
  }

  update(id: string, patch: Partial<StudentProfileInput>): Student {
    const s = this.find(id);
    Object.assign(s, patch, { updated_at: new Date().toISOString() });
    return this.get(id);
  }

  archive(id: string): void {
    this.find(id);
    this.students = this.students.filter((s) => s.id !== id);
  }

  private checkPlacement(
    yearId: string,
    sectionId?: string | null,
    roll?: string | null,
    except?: string,
  ): void {
    this.branchOpen(yearId);
    if (!sectionId) return;
    const sec = SECTIONS.find((x) => x.id === sectionId)!;
    const inSec = this.enrollments.filter(
      (e) => e.section_id === sectionId && e.status === 'active' && e.id !== except,
    );
    if (sec.capacity !== null && inSec.length >= sec.capacity && !except)
      throw fail(422, 'section_full', 'The section has reached its capacity.');
    if (roll && inSec.some((e) => e.roll_no === roll))
      throw fail(
        409,
        'roll_no_taken',
        'Another student in this section already has this roll number.',
      );
  }

  enroll(
    studentId: string,
    req: { academic_year_id: string; class_id: string; section_id?: string; roll_no?: string },
  ): Student {
    if (
      this.enrollments.some(
        (e) => e.student_id === studentId && e.academic_year_id === req.academic_year_id,
      )
    )
      throw fail(409, 'already_enrolled', 'The student is already enrolled in this academic year.');
    this.checkPlacement(req.academic_year_id, req.section_id, req.roll_no);
    const sec = SECTIONS.find((x) => x.id === req.section_id);
    this.enrollments.push({
      id: nid('enr'),
      student_id: studentId,
      academic_year_id: req.academic_year_id,
      academic_year_name: YEARS[req.academic_year_id] ?? '',
      class_id: req.class_id,
      class_name: CLASSES.find((c) => c.id === req.class_id)?.name ?? '',
      section_id: sec?.id ?? null,
      section_name: sec?.name,
      roll_no: req.roll_no ?? null,
      status: 'active',
      enrolled_on: new Date().toISOString().slice(0, 10),
      left_on: null,
      leave_reason: null,
    });
    return this.get(studentId);
  }

  placement(enrollmentId: string, sectionId: string | null, roll: string | null): Student {
    const e = this.enrollments.find((x) => x.id === enrollmentId)!;
    if (e.status !== 'active')
      throw fail(422, 'enrollment_closed', 'Only active enrollments can be changed.');
    this.checkPlacement(e.academic_year_id, sectionId, roll, e.id);
    const sec = SECTIONS.find((x) => x.id === sectionId);
    Object.assign(e, {
      section_id: sec?.id ?? null,
      section_name: sec?.name,
      roll_no: roll || null,
    });
    return this.get(e.student_id);
  }

  // ── Guardians ───────────────────────────────────────────────────────────
  searchGuardians(q: string): GuardianSummary[] {
    const t = q.trim().toLowerCase();
    const digits = t.replace(/\D/g, '');
    return this.guardians
      .filter(
        (g) =>
          !t ||
          g.full_name.toLowerCase().includes(t) ||
          (digits.length >= 3 && g.phone.replace(/\D/g, '').includes(digits)),
      )
      .slice(0, 20)
      .map((g) => ({
        id: g.id,
        full_name: g.full_name,
        phone: g.phone,
        email: g.email,
        user_id: g.user_id,
        student_count: this.links.filter((l) => l.guardian_id === g.id).length,
      }));
  }

  createGuardian(f: GuardianFields): GuardianSummary {
    const g: StoredGuardian = {
      id: nid('gdn'),
      full_name: f.full_name,
      phone: f.phone,
      alt_phone: f.alt_phone ?? null,
      email: f.email ?? null,
      occupation: f.occupation ?? null,
      user_id: null,
      student_count: 0,
    };
    this.guardians.push(g);
    return g;
  }

  linkGuardian(studentId: string, guardianId: string, flags: LinkFlags): Student {
    const mine = this.links.filter((l) => l.student_id === studentId);
    if (flags.is_primary_contact) mine.forEach((l) => (l.is_primary_contact = false));
    const cur = mine.find((l) => l.guardian_id === guardianId);
    if (cur) {
      if (cur.is_primary_contact && !flags.is_primary_contact)
        throw fail(
          422,
          'primary_contact_required',
          'Mark another guardian as the primary contact first.',
        );
      Object.assign(cur, flags);
    } else {
      this.link(studentId, guardianId, {
        ...flags,
        is_primary_contact: flags.is_primary_contact || !mine.length,
      });
    }
    return this.get(studentId);
  }

  unlinkGuardian(studentId: string, guardianId: string): void {
    const l = this.links.find((x) => x.student_id === studentId && x.guardian_id === guardianId);
    if (l?.is_primary_contact && this.links.filter((x) => x.student_id === studentId).length > 1)
      throw fail(
        422,
        'primary_contact_required',
        'Mark another guardian as the primary contact first.',
      );
    this.links = this.links.filter((x) => x !== l);
  }
}
