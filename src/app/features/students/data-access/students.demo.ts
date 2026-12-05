import { HttpErrorResponse } from '@angular/common/http';
import type { DocumentType } from '../../../core/files/document-types';
import type { ListResponse } from '../../../core/http/api.models';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  ClassOption,
  Enrollment,
  GuardianFields,
  GuardianLink,
  PortalStatus,
  GuardianSummary,
  HealthAlert,
  StudentAchievement,
  LinkFlags,
  SectionOption,
  Student,
  StudentCreateRequest,
  StudentFilters,
  StudentProfileInput,
  StudentSummary,
  StudentDocument,
} from './students.models';
import type {
  AggregationOption,
  PromoOverview,
  PromoRequest,
  PromoResult,
  PromoStudent,
  PromoSuggestion,
} from './promotion.models';
import {
  autoMap,
  type ImportRequest,
  type ImportRowError,
  MAX_IMPORT_ROWS,
  parseCsv,
  type StudentImport,
} from './import.models';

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
  'y-2728': '2027–28',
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
  /** Matches the achievements demo: Ahmed Khan (stu-1) was runner-up in a spelling bee. */
  achievements(id: string): StudentAchievement[] {
    if (id !== 'stu-1') return [];
    const d = new Date();
    d.setDate(d.getDate() - 20);
    return [
      {
        id: 'ach-1',
        title: 'Inter-school spelling bee',
        category: 'academic',
        level: 'inter_school',
        position: 'Runner-up',
        achieved_on: d.toISOString().slice(0, 10),
        year_name: '2026-27',
        event_title: '',
        show_on_report: true,
      },
    ];
  }

  /** Matches the health demo: Ahmed Khan (stu-1) has allergies and asthma. */
  healthAlert(id: string): HealthAlert {
    return id === 'stu-1'
      ? {
          has_alert: true,
          allergies: ['Peanuts', 'Bee stings'],
          conditions: ['Asthma'],
          medications: 'Inhaler before sport',
        }
      : { has_alert: false, allergies: [], conditions: [], medications: '' };
  }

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
        portal_status: this.portal.get(g.id) ?? '',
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

  private readonly portal = new Map<string, PortalStatus>();

  // ── Documents (D045) ───────────────────────────────────────────────────
  private docs = new Map<string, StudentDocument[]>([
    [
      'stu-1',
      [
        {
          id: 'doc-1',
          type: 'birth_certificate',
          file_id: 'f-doc-1',
          file_name: 'birth-certificate.pdf',
          mime: 'application/pdf',
          size_bytes: 284_000,
          verified_by: 'demo-user',
          verified_by_name: 'Sana Malik',
          verified_at: '2026-04-02T09:10:00Z',
          created_at: '2026-04-01T08:00:00Z',
        },
        {
          id: 'doc-2',
          type: 'previous_school_record',
          file_id: 'f-doc-2',
          file_name: 'report-card-2025.jpg',
          mime: 'image/jpeg',
          size_bytes: 1_240_000,
          verified_by: null,
          verified_at: null,
          created_at: '2026-04-01T08:05:00Z',
        },
      ],
    ],
  ]);
  private docSeq = 10;

  documents(studentId: string): StudentDocument[] {
    this.find(studentId);
    return this.docs.get(studentId) ?? [];
  }

  addDocument(
    studentId: string,
    type: DocumentType,
    fileId: string,
    file?: { name: string; size: number; type: string },
  ): StudentDocument {
    const list = this.documents(studentId);
    if (list.some((d) => d.file_id === fileId))
      throw fail(422, 'not_ready', 'That file is already attached.');
    const doc: StudentDocument = {
      id: `doc-${++this.docSeq}`,
      type,
      file_id: fileId,
      file_name: file?.name ?? 'document.pdf',
      mime: file?.type ?? 'application/pdf',
      size_bytes: file?.size ?? 100_000,
      verified_by: null,
      verified_at: null,
      created_at: new Date().toISOString(),
    };
    this.docs.set(studentId, [...list, doc]);
    return doc;
  }

  verifyDocument(studentId: string, docId: string): StudentDocument {
    const d = this.documents(studentId).find((x) => x.id === docId);
    if (!d) throw fail(404, 'not_found', 'Document not found.');
    if (!d.verified_at) {
      d.verified_by = 'demo-user';
      d.verified_by_name = 'Sana Malik';
      d.verified_at = new Date().toISOString();
    }
    return d;
  }

  removeDocument(studentId: string, docId: string): void {
    const list = this.documents(studentId);
    if (!list.some((x) => x.id === docId)) throw fail(404, 'not_found', 'Document not found.');
    this.docs.set(
      studentId,
      list.filter((x) => x.id !== docId),
    );
  }

  /** Demo of `POST /guardians/{id}/portal-invite`: needs an email; the guardian "joins" on the second send. */
  invitePortal(guardianId: string): PortalStatus {
    const g = this.guardians.find((x) => x.id === guardianId);
    if (!g) throw fail(404, 'not_found', 'Guardian not found.');
    if (!g.email)
      throw fail(
        422,
        'guardian_email_required',
        "Add the guardian's email address first; the invite is sent there.",
      );
    const next: PortalStatus = this.portal.get(g.id) === 'invited' ? 'active' : 'invited';
    this.portal.set(g.id, next);
    g.user_id ??= `u-${g.id}`;
    return next;
  }

  // ── CSV import (a dry run of the real admission, like the backend) ────────
  private imports: (StudentImport & {
    rows: { line: number; data: Record<string, string> }[];
    readyAt: number;
    skip: boolean;
  })[] = [];

  createImport(req: ImportRequest): StudentImport {
    const { headers, rows } = parseCsv(req.csv);
    const mapping = { ...autoMap(headers), ...(req.mapping ?? {}) };
    const used = Object.values(mapping).filter(Boolean);
    const csvErr = (detail: string) =>
      new HttpErrorResponse({
        status: 422,
        error: {
          type: '',
          title: 'Validation failed',
          status: 422,
          code: 'validation_failed',
          detail,
          errors: [{ field: 'csv', code: 'invalid_csv', message: detail }],
        },
      });
    if (!rows.length) throw csvErr('The file has no data rows.');
    if (rows.length > MAX_IMPORT_ROWS) throw csvErr('The file has more than 2000 rows; split it.');
    if (
      (!used.includes('first_name') && !used.includes('name')) ||
      !used.includes('dob') ||
      !used.includes('gender')
    )
      throw csvErr('The header row must include first_name (or name), dob and gender.');
    if (used.includes('class') && !req.academic_year_id)
      throw new HttpErrorResponse({
        status: 422,
        error: {
          type: '',
          title: 'Validation failed',
          status: 422,
          code: 'validation_failed',
          detail: 'Choose the academic year to enroll the students in.',
          errors: [
            { field: 'academic_year_id', code: 'required', message: 'Choose the academic year.' },
          ],
        },
      });
    const imp = {
      id: nid('imp'),
      entity: 'students',
      branch_id: req.branch_id,
      academic_year_id: req.academic_year_id ?? null,
      file_name: req.file_name ?? null,
      status: 'validating' as const,
      total_rows: rows.length,
      error_rows: 0,
      committed_rows: 0,
      mapping: Object.fromEntries(Object.entries(mapping).filter(([, f]) => f)),
      ignored_columns: headers.filter((h) => h && !mapping[h]),
      errors: [],
      failure: null,
      created_by: null,
      created_at: new Date().toISOString(),
      finished_at: null,
      rows: rows.map((r, i) => ({
        line: i + 2,
        data: Object.fromEntries(
          headers.flatMap((h, c) =>
            mapping[h] && r[c]?.trim() ? [[mapping[h], r[c].trim()]] : [],
          ),
        ),
      })),
      readyAt: Date.now() + 1200,
      skip: false,
    };
    this.imports.unshift(imp);
    return this.importView(imp);
  }

  listImports(): StudentImport[] {
    return this.imports.map((i) => this.importView(this.advance(i)));
  }

  getImport(id: string): StudentImport {
    const imp = this.imports.find((i) => i.id === id);
    if (!imp) throw fail(404, 'not_found', 'Import not found.');
    return this.importView(this.advance(imp));
  }

  commitImport(id: string, skipInvalid: boolean): StudentImport {
    const imp = this.imports.find((i) => i.id === id);
    if (!imp) throw fail(404, 'not_found', 'Import not found.');
    this.advance(imp);
    if (imp.status !== 'validated')
      throw fail(409, 'import_not_ready', "The import isn't ready to commit.");
    if (imp.error_rows > 0 && !skipInvalid)
      throw fail(
        422,
        'import_has_errors',
        'Fix the rows with errors, or commit with skip_invalid.',
      );
    if (imp.error_rows >= imp.total_rows)
      throw fail(422, 'import_empty', 'No valid rows to import.');
    Object.assign(imp, { status: 'committing', skip: skipInvalid, readyAt: Date.now() + 1500 });
    return this.importView(imp);
  }

  private importView(i: (typeof this.imports)[number]): StudentImport {
    const { rows, readyAt: _r, skip: _s, ...view } = i;
    return { ...view, preview: rows.slice(0, 10).map((r) => r.data) };
  }

  /** Moves a validating/committing import on once its simulated job has "run". */
  private advance(imp: (typeof this.imports)[number]) {
    if (Date.now() < imp.readyAt) return imp;
    if (imp.status === 'validating') {
      const errors = this.dryRun(imp, false);
      Object.assign(imp, {
        status: 'validated',
        errors,
        error_rows: new Set(errors.map((e) => e.row)).size,
      });
    } else if (imp.status === 'committing') {
      const bad = new Set(imp.errors.map((e) => e.row));
      const before = this.students.length;
      this.dryRun(imp, true, bad);
      Object.assign(imp, {
        status: 'done',
        committed_rows: this.students.length - before,
        finished_at: new Date().toISOString(),
      });
    }
    return imp;
  }

  private dryRun(
    imp: (typeof this.imports)[number],
    keep: boolean,
    skipLines = new Set<number>(),
  ): ImportRowError[] {
    const snap = keep
      ? null
      : structuredClone({
          students: this.students,
          guardians: this.guardians,
          links: this.links,
          enrollments: this.enrollments,
          admissionSeq: this.admissionSeq,
        });
    const errors: ImportRowError[] = [];
    for (const { line, data } of imp.rows) {
      if (skipLines.has(line)) continue;
      try {
        this.create(this.importRequest(imp, data));
      } catch (e) {
        const err = e as HttpErrorResponse & { field?: string };
        const code = (err.error as { code: string }).code;
        errors.push({
          row: line,
          field: err.field ?? IMPORT_FIELD_FOR[code],
          code,
          message: (err.error as { detail: string }).detail,
        });
      }
    }
    if (snap) Object.assign(this, snap);
    return errors;
  }

  private importRequest(
    imp: { branch_id: string | null; academic_year_id: string | null },
    row: Record<string, string>,
  ): StudentCreateRequest {
    const bad = (field: string, code: string, msg: string) =>
      Object.assign(fail(422, code, msg), { field });
    let first = row['first_name'] ?? '';
    let last = row['last_name'] ?? '';
    if (!first && row['name']) {
      const parts = row['name'].split(/\s+/);
      last = parts.length > 1 ? parts.pop()! : '';
      first = parts.join(' ');
    }
    if (!first) throw bad('first_name', 'required', 'First name is required.');
    const dob = normDate(row['dob'] ?? '');
    if (!dob) throw bad('dob', 'invalid', 'Date of birth must be a date like 14/03/2017.');
    if (dob > new Date().toISOString().slice(0, 10))
      throw bad('dob', 'future', 'Date of birth is in the future.');
    const gender = (
      {
        m: 'male',
        male: 'male',
        boy: 'male',
        f: 'female',
        female: 'female',
        girl: 'female',
        other: 'other',
      } as const
    )[(row['gender'] ?? '').toLowerCase() as 'm'];
    if (!gender) throw bad('gender', 'oneof', 'Gender must be male, female or other.');
    const req: StudentCreateRequest = {
      branch_id: imp.branch_id ?? 'b-main',
      first_name: first,
      last_name: last,
      dob,
      gender,
      guardians: [],
    };
    if (row['admission_no']) req.admission_no = row['admission_no'];
    if (row['blood_group']) req.blood_group = row['blood_group'].toUpperCase().replace(/ /g, '');
    if (row['religion']) req.religion = row['religion'];
    if (row['address']) req.address = { line1: row['address'] };
    if (row['class']) {
      const cls = CLASSES.find((c) => c.name.toLowerCase() === row['class'].toLowerCase());
      if (!cls) throw bad('class', 'exists', `Class "${row['class']}" not found in this branch.`);
      req.enrollment = { academic_year_id: imp.academic_year_id!, class_id: cls.id };
      if (row['section']) {
        const sec = SECTIONS.find(
          (x) => x.class_id === cls.id && x.name.toLowerCase() === row['section'].toLowerCase(),
        );
        if (!sec)
          throw bad(
            'section',
            'exists',
            `Section "${row['section']}" not found in class "${row['class']}" for this year.`,
          );
        req.enrollment.section_id = sec.id;
      }
      if (row['roll_no']) req.enrollment.roll_no = row['roll_no'];
    } else if (row['section'] || row['roll_no'])
      throw bad('class', 'required', 'A section or roll number needs a class.');
    for (const [prefix, rel] of [
      ['father', 'father'],
      ['mother', 'mother'],
      ['guardian', ''],
    ] as const) {
      const name = row[`${prefix}_name`];
      const phone = row[`${prefix}_phone`];
      if (!name && !phone) continue;
      if (!phone) throw bad(`${prefix}_phone`, 'required', 'A guardian needs a phone number.');
      const flags = {
        relationship: (rel ||
          row['guardian_relationship']?.toLowerCase() ||
          'guardian') as LinkFlags['relationship'],
        is_primary_contact: req.guardians.length === 0,
        is_fee_payer: req.guardians.length === 0,
        can_pickup: true,
        lives_with: true,
      };
      const digits = phone.replace(/\D/g, '');
      const found = this.guardians.find((g) => g.phone.replace(/\D/g, '') === digits);
      if (found) req.guardians.push({ guardian_id: found.id, ...flags });
      else if (!name) throw bad(`${prefix}_name`, 'required', 'A new guardian needs a name.');
      else
        req.guardians.push({
          guardian: { full_name: name, phone, email: row[`${prefix}_email`] || null },
          ...flags,
        });
    }
    return req;
  }

  // ── Year-end promotion (2026–27 → 2027–28 at Main Campus) ───────────────
  private toSections(yearId: string) {
    return yearId === 'y-2728'
      ? SECTIONS.map((sc) => ({
          id: `${sc.id}-28`,
          class_id: sc.class_id,
          name: sc.name,
          capacity: sc.capacity,
          enrolled: this.enrollments.filter(
            (e) => e.section_id === `${sc.id}-28` && e.status === 'active',
          ).length,
        }))
      : [];
  }

  private promoYears(fromId: string, toId: string) {
    if (fromId !== 'y-2627' || toId !== 'y-2728') {
      throw fail(
        422,
        'promotion_years',
        'Promote from one academic year into a later, open year of the same branch.',
      );
    }
  }

  promotionOverview(fromId: string, toId: string): PromoOverview {
    this.promoYears(fromId, toId);
    const placed = (sid: string) =>
      this.enrollments.some((e) => e.student_id === sid && e.academic_year_id === toId);
    return {
      from_year: {
        id: fromId,
        name: YEARS[fromId],
        status: 'active',
        start_date: '2026-04-01',
        end_date: '2027-03-31',
      },
      to_year: {
        id: toId,
        name: YEARS[toId],
        status: 'planned',
        start_date: '2027-04-01',
        end_date: '2028-03-31',
      },
      classes: CLASSES.map((c, i) => {
        const rows = this.enrollments.filter(
          (e) => e.class_id === c.id && e.academic_year_id === fromId,
        );
        const active = rows.filter((e) => e.status === 'active');
        return {
          id: c.id,
          name: c.name,
          next_class_id: CLASSES[i + 1]?.id ?? null,
          active: active.length,
          placed: active.filter((e) => placed(e.student_id)).length,
          done: rows.filter((e) => ['promoted', 'detained', 'graduated', 'left'].includes(e.status))
            .length,
        };
      }),
      sections: this.toSections(toId),
    };
  }

  promotionRoster(fromId: string, toId: string, classId: string): PromoStudent[] {
    this.promoYears(fromId, toId);
    return this.enrollments
      .filter(
        (e) => e.academic_year_id === fromId && e.class_id === classId && e.status === 'active',
      )
      .map((e) => {
        const s = this.find(e.student_id);
        const next = this.enrollments.find(
          (n) => n.student_id === s.id && n.academic_year_id === toId,
        );
        return {
          enrollment_id: e.id,
          student_id: s.id,
          full_name: `${s.first_name} ${s.last_name}`.trim(),
          admission_no: s.admission_no,
          section_id: e.section_id,
          section_name: e.section_name ?? '',
          roll_no: e.roll_no ?? '',
          placed_in: next?.class_name ?? '',
          already_placed: !!next,
        };
      });
  }

  applyPromotion(req: PromoRequest): PromoResult {
    this.promoYears(req.from_year_id, req.to_year_id);
    const res: PromoResult = { promoted: 0, detained: 0, graduated: 0, left: 0 };
    const sections = this.toSections(req.to_year_id);
    const adds = new Map<string, number>();
    // Validate everything first: all or nothing.
    for (const it of req.items) {
      const e = this.enrollments.find(
        (x) => x.id === it.enrollment_id && x.academic_year_id === req.from_year_id,
      );
      if (!e) throw fail(422, 'validation_failed', "A student isn't enrolled in the from-year.");
      const name = this.summary(this.find(e.student_id)).full_name;
      if (e.status !== 'active') throw fail(422, 'row', `${name}: already ${e.status} this year.`);
      if (it.action === 'promote' && !it.class_id)
        throw fail(422, 'row', `${name}: pick the class to promote into.`);
      if (it.section_id) {
        const sc = sections.find((x) => x.id === it.section_id);
        const klass = it.class_id ?? e.class_id;
        if (!sc || sc.class_id !== klass)
          throw fail(422, 'row', `${name}: section not found in this class and year.`);
        const n = (adds.get(sc.id) ?? 0) + 1;
        adds.set(sc.id, n);
        if (sc.capacity != null && sc.enrolled + n > sc.capacity) {
          throw fail(422, 'row', `${name}: the section has reached its capacity.`);
        }
      }
    }
    for (const it of req.items) {
      const e = this.enrollments.find((x) => x.id === it.enrollment_id)!;
      const s = this.find(e.student_id);
      if (it.action === 'promote' || it.action === 'detain') {
        const klass = CLASSES.find((c) => c.id === (it.class_id ?? e.class_id))!;
        const sc = sections.find((x) => x.id === it.section_id);
        this.enrollments.push({
          id: nid('enr'),
          student_id: s.id,
          academic_year_id: req.to_year_id,
          academic_year_name: YEARS[req.to_year_id],
          class_id: klass.id,
          class_name: klass.name,
          section_id: sc?.id ?? null,
          section_name: sc?.name ?? undefined,
          roll_no: null,
          status: 'active',
          enrolled_on: '2027-04-01',
          left_on: null,
          leave_reason: null,
        });
        e.status = it.action === 'promote' ? 'promoted' : 'detained';
        e.left_on = '2027-03-31';
        if (it.action === 'promote') res.promoted++;
        else res.detained++;
      } else {
        e.status = it.action === 'graduate' ? 'graduated' : 'left';
        e.left_on = todayIso();
        e.leave_reason = it.action === 'leave' ? (req.leave_reason ?? null) : null;
        s.status = it.action === 'graduate' ? 'alumni' : 'left';
        if (it.action === 'graduate') res.graduated++;
        else res.left++;
      }
    }
    return res;
  }

  aggregations(yearId: string): AggregationOption[] {
    return yearId === 'y-2627'
      ? [{ id: 'agg-final', name: 'Final result 2026–27', status: 'published' }]
      : [];
  }

  /** Demo exam suggestions: most pass; every 9th fails, every 13th needs review. */
  promotionSuggestions(aggregationId: string): PromoSuggestion[] {
    if (aggregationId !== 'agg-final') throw fail(404, 'not_found', 'Aggregation not found.');
    return this.enrollments
      .filter((e) => e.academic_year_id === 'y-2627')
      .map((e, i) => {
        const fail9 = i % 9 === 4;
        const review = !fail9 && i % 13 === 6;
        return {
          enrollment_id: e.id,
          result: fail9 ? 'fail' : review ? 'compartment' : 'pass',
          suggestion: fail9 ? 'detain' : review ? 'review' : 'promote',
          reason: fail9
            ? 'Failed the final result.'
            : review
              ? 'Compartment: supplementary exam decides.'
              : 'Passed.',
        };
      });
  }
}

const IMPORT_FIELD_FOR: Record<string, string> = {
  admission_no_taken: 'admission_no',
  section_full: 'section',
  roll_no_taken: 'roll_no',
  year_closed: 'class',
};

/** YYYY-MM-DD or day-first DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY → ISO, or '' if invalid. */
export function normDate(v: string): string {
  const s = v.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (r) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) [d, m, y] = [+r[1], +r[2], +r[3]];
  else return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return '';
  return dt.toISOString().slice(0, 10);
}
