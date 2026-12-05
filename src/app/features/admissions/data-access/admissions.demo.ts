import { HttpErrorResponse } from '@angular/common/http';
import type { DocumentType } from '../../../core/files/document-types';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  type AdmissionForm,
  answerErrors,
  type Application,
  type ApplicationFilter,
  type ApplicationInput,
  type ApplicationStatus,
  type ApplicationSummary,
  type DecisionInput,
  type EnquiryFilter,
  type Enquiry,
  type EnquiryInput,
  type EnquiryStatus,
  type EnquirySummary,
  type EnrolInput,
  type FollowupInput,
  type FormInput,
  formErrors,
  isDue,
  type Lookups,
  type Named,
  OPEN,
  type Page,
  type PublicForm,
  type PublicReceipt,
  type Seat,
  type SectionSeat,
  type Summary,
  AppDocument,
  PublicUpload,
} from './admissions.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

export const DEMO_SLUG = 'greenfield';
const ME = 'Sana Malik';
const BRANCHES: Record<string, { name: string; code: string; year: Named }> = {
  'b-main': { name: 'Main Campus', code: 'MAIN', year: { id: 'y-2627', name: '2026–27' } },
  'b-north': { name: 'North Campus', code: 'NORTH', year: { id: 'y-2627n', name: '2026–27' } },
};
const CLASSES: Named[] = [
  { id: 'cls-nur', name: 'Nursery' },
  { id: 'cls-prep', name: 'Prep' },
  { id: 'cls-1', name: 'Class 1' },
  { id: 'cls-2', name: 'Class 2' },
  { id: 'cls-3', name: 'Class 3' },
];
/** Sections per class with capacity and current enrolment. */
const SECTIONS: Record<string, SectionSeat[]> = {
  'cls-nur': [{ id: 'sec-nur-a', name: 'A', capacity: 25, enrolled: 21 }],
  'cls-prep': [
    { id: 'sec-prep-a', name: 'A', capacity: 25, enrolled: 25 },
    { id: 'sec-prep-b', name: 'B', capacity: 25, enrolled: 24 },
  ],
  'cls-1': [
    { id: 'sec-1-a', name: 'A', capacity: 30, enrolled: 27 },
    { id: 'sec-1-b', name: 'B', capacity: 30, enrolled: 28 },
  ],
  'cls-2': [{ id: 'sec-2-a', name: 'A', capacity: 30, enrolled: 30 }],
  'cls-3': [{ id: 'sec-3-a', name: 'A', capacity: null, enrolled: 26 }],
};
const STAFF: Named[] = [
  { id: 'u-sana', name: ME },
  { id: 'u-farah', name: 'Farah Javed' },
  { id: 'u-imran', name: 'Imran Qureshi' },
];

const className = (id: string | null) => CLASSES.find((c) => c.id === id)?.name ?? '';
const staffName = (id: string | null) => STAFF.find((s) => s.id === id)?.name ?? '';

/** In-memory admissions backend for demo mode. */
export class AdmissionsDemoBackend {
  private readonly today: string;
  private readonly now: Date;
  private enquiries: Enquiry[] = [];
  private apps: Application[] = [];
  private forms = new Map<string, AdmissionForm>();
  private seq = 1;
  private appNo = 1;
  private admNo = 431;

  constructor(now = new Date()) {
    this.now = now;
    this.today = todayIso(now);
    this.seed();
  }

  private iso(daysAgo: number, hour = 10): string {
    const d = new Date(this.now.getTime() - daysAgo * 86_400_000);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  }

  private seed(): void {
    const e = (
      name: string,
      guardian: string,
      phone: string,
      cls: string | null,
      source: Enquiry['source'],
      status: EnquiryStatus,
      daysAgo: number,
      next: number | null,
      assigned: string | null,
    ): Enquiry => ({
      id: `enq-${this.seq++}`,
      branch_id: 'b-main',
      branch_name: 'Main Campus',
      academic_year_id: 'y-2627',
      class_id: cls,
      class_name: className(cls),
      student_name: name,
      dob: null,
      gender: null,
      guardian_name: guardian,
      phone,
      email: null,
      source,
      status,
      lost_reason: status === 'lost' ? 'Chose a school closer to home' : null,
      assigned_to: assigned,
      assigned_name: staffName(assigned),
      next_follow_up: next == null ? null : addDays(this.today, next),
      last_contact_at: status === 'new' ? null : this.iso(daysAgo - 1),
      notes: null,
      application_id: null,
      application_no: '',
      created_at: this.iso(daysAgo),
      updated_at: this.iso(daysAgo),
      followups:
        status === 'new'
          ? []
          : [
              {
                id: `fu-${this.seq++}`,
                at: this.iso(daysAgo - 1),
                mode: 'call',
                note: 'Shared the fee schedule and invited them for a visit.',
                by_name: staffName(assigned) || ME,
              },
            ],
    });
    this.enquiries = [
      e(
        'Ayaan Siddiqui',
        'Nadia Siddiqui',
        '0300 5551201',
        'cls-1',
        'website',
        'new',
        1,
        0,
        'u-sana',
      ),
      e('Inaya Butt', 'Kamran Butt', '0321 5551202', 'cls-nur', 'walk_in', 'new', 2, null, null),
      e(
        'Rayyan Chaudhry',
        'Asif Chaudhry',
        '0333 5551203',
        'cls-2',
        'referral',
        'contacted',
        6,
        -1,
        'u-farah',
      ),
      e(
        'Hania Mirza',
        'Sadia Mirza',
        '0345 5551204',
        'cls-prep',
        'social',
        'contacted',
        9,
        3,
        'u-sana',
      ),
      e(
        'Zayan Ahmed',
        'Bilal Ahmed',
        '0301 5551205',
        'cls-3',
        'phone',
        'visited',
        12,
        1,
        'u-imran',
      ),
      e('Mahnoor Iqbal', 'Tariq Iqbal', '0322 5551206', 'cls-1', 'ad', 'lost', 20, null, 'u-farah'),
    ];

    const a = (
      first: string,
      last: string,
      cls: string,
      status: ApplicationStatus,
      daysAgo: number,
      src: 'office' | 'online',
      extra: Partial<Application> = {},
    ): Application => ({
      id: `app-${this.appNo}`,
      branch_id: 'b-main',
      branch_name: 'Main Campus',
      academic_year_id: 'y-2627',
      year_name: '2026–27',
      class_id: cls,
      class_name: className(cls),
      enquiry_id: null,
      application_no: `APP-${String(this.appNo++).padStart(5, '0')}`,
      source: src,
      first_name: first,
      last_name: last,
      dob: '2020-05-14',
      gender: 'male',
      previous_school: null,
      guardian_name: `${['Usman', 'Hira', 'Fahad', 'Ayesha', 'Omar'][this.appNo % 5]} ${last}`,
      guardian_relationship: 'father',
      guardian_phone: `0300 55513${String(this.appNo).padStart(2, '0')}`,
      guardian_email: null,
      address: null,
      answers: {},
      status,
      test_at: null,
      test_venue: null,
      test_score: null,
      test_max: null,
      test_remarks: null,
      fee_minor: 150_000,
      fee_paid_at: null,
      fee_reference: null,
      decision_note: null,
      decided_at: null,
      decided_by_name: '',
      offer_expires_on: null,
      student_id: null,
      admission_no: '',
      enrolled_at: null,
      created_at: this.iso(daysAgo),
      updated_at: this.iso(daysAgo),
      ...extra,
    });
    const tested = { test_at: this.iso(-3, 9), test_venue: 'Room 12' };
    this.apps = [
      a('Musa', 'Rehman', 'cls-1', 'submitted', 1, 'online', {
        answers: { religion: 'Islam', transport: true },
      }),
      a('Eshal', 'Farooq', 'cls-prep', 'test_scheduled', 4, 'office', {
        gender: 'female',
        ...tested,
      }),
      a('Ibrahim', 'Saleem', 'cls-2', 'waitlisted', 10, 'office', {
        test_at: this.iso(5, 9),
        test_score: 68,
        test_max: 100,
        fee_paid_at: this.iso(9),
        fee_reference: 'RCPT-2207',
        decided_at: this.iso(4),
        decided_by_name: ME,
        decision_note: 'Class 2 is full; first on the waitlist.',
      }),
      a('Aleena', 'Khan', 'cls-1', 'accepted', 14, 'office', {
        gender: 'female',
        test_at: this.iso(8, 9),
        test_score: 86.5,
        test_max: 100,
        fee_paid_at: this.iso(13),
        fee_reference: 'RCPT-2190',
        decided_at: this.iso(6),
        decided_by_name: ME,
        offer_expires_on: addDays(this.today, 10),
      }),
      a('Hamid', 'Shah', 'cls-nur', 'enrolled', 30, 'office', {
        fee_paid_at: this.iso(29),
        decided_at: this.iso(20),
        decided_by_name: ME,
        student_id: 'stu-hamid',
        admission_no: 'ADM-00430',
        enrolled_at: this.iso(18),
      }),
      a('Sameer', 'Aslam', 'cls-3', 'rejected', 25, 'online', {
        test_at: this.iso(20, 9),
        test_score: 31,
        test_max: 100,
        decided_at: this.iso(18),
        decided_by_name: ME,
        decision_note: 'Below the Class 3 entry level; suggest re-applying for Class 2.',
      }),
    ];
    // The visited enquiry's family already applied: link it to the first application.
    const v = this.enquiries[4];
    Object.assign(v, {
      status: 'applied',
      application_id: 'app-1',
      application_no: 'APP-00001',
      next_follow_up: null,
    });
    this.apps[0].enquiry_id = v.id;

    this.forms.set('b-main', {
      branch_id: 'b-main',
      branch_code: 'MAIN',
      academic_year_id: 'y-2627',
      is_open: true,
      class_ids: ['cls-nur', 'cls-prep', 'cls-1', 'cls-2'],
      intro:
        'Admissions for 2026–27 are open. Fill in the form and we will call you to book an assessment.',
      application_fee_minor: 150_000,
      fields: [
        {
          key: 'religion',
          label: 'Religion',
          type: 'select',
          required: true,
          options: ['Islam', 'Christianity', 'Hinduism', 'Other'],
        },
        { key: 'transport', label: 'Needs school transport', type: 'checkbox', required: false },
        {
          key: 'consent',
          label: 'I confirm the details are correct',
          type: 'checkbox',
          required: true,
        },
      ],
      closes_on: null,
      updated_at: this.iso(40),
    });
  }

  private page<T extends { id: string }>(
    rows: T[],
    f: { cursor?: string; limit?: number },
  ): Page<T> {
    const limit = f.limit ?? 25;
    const start = f.cursor ? rows.findIndex((r) => r.id === f.cursor) + 1 : 0;
    const items = rows.slice(start, start + limit);
    const more = start + limit < rows.length;
    return { items, next_cursor: more ? items[items.length - 1].id : null };
  }

  private branch(id: string | undefined) {
    const b = id && BRANCHES[id];
    if (!b) throw fail(404, 'not_found', 'Branch not found.');
    return b;
  }

  // ── Lookups ──

  lookups(branchId: string): Lookups {
    const f = this.form(branchId);
    return {
      academic_year: this.branch(branchId).year,
      classes: CLASSES,
      staff: STAFF,
      fields: f.fields,
      application_fee_minor: f.application_fee_minor,
    };
  }

  summary(branchId: string): Summary {
    const s: Summary = {
      academic_year_id: this.branch(branchId).year.id,
      enquiries: { new: 0, contacted: 0, visited: 0, applied: 0, lost: 0 },
      follow_ups_due: 0,
      applications: {
        submitted: 0,
        test_scheduled: 0,
        accepted: 0,
        waitlisted: 0,
        rejected: 0,
        enrolled: 0,
        withdrawn: 0,
      },
    };
    for (const e of this.enquiries.filter((x) => x.branch_id === branchId)) {
      s.enquiries[e.status]++;
      if (isDue(e, this.today)) s.follow_ups_due++;
    }
    for (const a of this.apps.filter((x) => x.branch_id === branchId)) s.applications[a.status]++;
    return s;
  }

  seats(branchId: string): Seat[] {
    this.branch(branchId);
    return CLASSES.map((c) => {
      const secs = SECTIONS[c.id] ?? [];
      const unlimited = !secs.length || secs.some((s) => s.capacity == null);
      const capacity = unlimited ? null : secs.reduce((n, s) => n + (s.capacity ?? 0), 0);
      const enrolled = secs.reduce((n, s) => n + s.enrolled, 0);
      const mine = this.apps.filter((a) => a.class_id === c.id && a.branch_id === branchId);
      const accepted = mine.filter((a) => a.status === 'accepted').length;
      const pending = mine.filter((a) =>
        ['submitted', 'test_scheduled', 'waitlisted'].includes(a.status),
      ).length;
      return {
        class_id: c.id,
        class_name: c.name,
        capacity,
        enrolled,
        accepted,
        pending,
        available: capacity == null ? null : Math.max(capacity - enrolled - accepted, 0),
      };
    });
  }

  // ── Enquiries ──

  enquiryList(f: EnquiryFilter): Page<EnquirySummary> {
    const q = f.q?.trim().toLowerCase();
    const rows = this.enquiries
      .filter((e) => !f.branch_id || e.branch_id === f.branch_id)
      .filter((e) => !f.status || e.status === f.status)
      .filter((e) => !f.source || e.source === f.source)
      .filter((e) => !f.class_id || e.class_id === f.class_id)
      .filter((e) => !f.assigned_to || e.assigned_to === f.assigned_to)
      .filter((e) => !f.due || isDue(e, this.today))
      .filter(
        (e) =>
          !q ||
          e.student_name.toLowerCase().includes(q) ||
          e.guardian_name.toLowerCase().includes(q) ||
          e.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return this.page(rows, { ...f, limit: f.limit ?? 100 });
  }

  enquiry(id: string): Enquiry {
    const e = this.enquiries.find((x) => x.id === id);
    if (!e) throw fail(404, 'not_found', 'Enquiry not found.');
    return e;
  }

  saveEnquiry(id: string | null, i: EnquiryInput): Enquiry {
    if (!i.student_name.trim() || !i.guardian_name.trim() || i.phone.trim().length < 5)
      throw fail(422, 'validation_failed', 'One or more fields are invalid.');
    const base = id
      ? this.enquiry(id)
      : ({
          id: `enq-${this.seq++}`,
          branch_id: i.branch_id!,
          branch_name: this.branch(i.branch_id).name,
          status: 'new',
          lost_reason: null,
          last_contact_at: null,
          application_id: null,
          application_no: '',
          created_at: new Date().toISOString(),
          followups: [],
        } as unknown as Enquiry);
    const closed = base.status === 'applied' || base.status === 'lost';
    Object.assign(base, {
      academic_year_id: i.academic_year_id ?? null,
      class_id: i.class_id ?? null,
      class_name: className(i.class_id ?? null),
      student_name: i.student_name.trim(),
      dob: i.dob || null,
      gender: i.gender || null,
      guardian_name: i.guardian_name.trim(),
      phone: i.phone.trim(),
      email: i.email?.trim() || null,
      source: i.source || 'walk_in',
      assigned_to: i.assigned_to || null,
      assigned_name: staffName(i.assigned_to ?? null),
      next_follow_up: closed ? null : i.next_follow_up || null,
      notes: i.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    });
    if (!id) this.enquiries.unshift(base);
    return base;
  }

  setEnquiryStatus(id: string, status: EnquiryStatus, reason: string | null): Enquiry {
    const e = this.enquiry(id);
    if (e.application_id)
      throw fail(409, 'enquiry_applied', 'This enquiry already has an application.');
    if (status === 'lost' && !reason?.trim())
      throw fail(422, 'validation_failed', "Say why the family didn't go ahead.");
    e.status = status;
    e.lost_reason = status === 'lost' ? reason!.trim() : null;
    if (status === 'lost') e.next_follow_up = null;
    return e;
  }

  deleteEnquiry(id: string): void {
    const e = this.enquiry(id);
    if (e.application_id)
      throw fail(409, 'enquiry_applied', 'This enquiry already has an application.');
    this.enquiries = this.enquiries.filter((x) => x !== e);
  }

  addFollowup(id: string, i: FollowupInput): Enquiry {
    const e = this.enquiry(id);
    if (!i.note.trim()) throw fail(422, 'validation_failed', 'Write what was discussed.');
    const at = new Date().toISOString();
    e.followups.unshift({
      id: `fu-${this.seq++}`,
      at,
      mode: i.mode,
      note: i.note.trim(),
      by_name: ME,
    });
    e.last_contact_at = at;
    if (e.status === 'new') e.status = 'contacted';
    e.next_follow_up =
      e.status === 'applied' || e.status === 'lost' ? null : i.next_follow_up || null;
    return e;
  }

  // ── Applications ──

  appList(f: ApplicationFilter): Page<ApplicationSummary> {
    const q = f.q?.trim().toLowerCase();
    const rows = this.apps
      .filter((a) => !f.branch_id || a.branch_id === f.branch_id)
      .filter((a) => !f.academic_year_id || a.academic_year_id === f.academic_year_id)
      .filter((a) => !f.class_id || a.class_id === f.class_id)
      .filter((a) => !f.status || a.status === f.status)
      .filter((a) => !f.source || a.source === f.source)
      .filter(
        (a) =>
          !q ||
          `${a.first_name} ${a.last_name}`.toLowerCase().includes(q) ||
          a.application_no.toLowerCase().includes(q) ||
          a.guardian_name.toLowerCase().includes(q),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return this.page(rows, f);
  }

  app(id: string): Application {
    const a = this.apps.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Application not found.');
    return a;
  }

  private dupCheck(i: ApplicationInput, self: string | null): void {
    const d = this.apps.find(
      (a) =>
        a.id !== self &&
        a.first_name.toLowerCase() === i.first_name.trim().toLowerCase() &&
        a.last_name.toLowerCase() === i.last_name.trim().toLowerCase() &&
        a.dob === i.dob &&
        a.status !== 'rejected' &&
        a.status !== 'withdrawn',
    );
    if (d)
      throw fail(
        409,
        'duplicate_application',
        `This child already has application ${d.application_no} for this year.`,
      );
  }

  private fields(i: ApplicationInput) {
    return {
      class_id: i.class_id,
      class_name: className(i.class_id),
      first_name: i.first_name.trim(),
      last_name: i.last_name.trim(),
      dob: i.dob,
      gender: (i.gender || 'other') as Application['gender'],
      previous_school: i.previous_school?.trim() || null,
      guardian_name: i.guardian_name.trim(),
      guardian_relationship: i.guardian_relationship || 'father',
      guardian_phone: i.guardian_phone.trim(),
      guardian_email: i.guardian_email?.trim() || null,
      address: i.address?.trim() || null,
      answers: i.answers ?? {},
      updated_at: new Date().toISOString(),
    };
  }

  createApp(i: ApplicationInput, source: 'office' | 'online' = 'office'): Application {
    const b = this.branch(i.branch_id);
    if (i.enquiry_id && this.enquiry(i.enquiry_id).application_id)
      throw fail(409, 'enquiry_applied', 'This enquiry already has an application.');
    this.dupCheck(i, null);
    const form = this.forms.get(i.branch_id!);
    const a: Application = {
      ...this.apps[0],
      id: `app-${this.appNo}`,
      application_no: `APP-${String(this.appNo++).padStart(5, '0')}`,
      branch_id: i.branch_id!,
      branch_name: b.name,
      academic_year_id: b.year.id,
      year_name: b.year.name,
      enquiry_id: i.enquiry_id ?? null,
      source,
      status: 'submitted',
      test_at: null,
      test_venue: null,
      test_score: null,
      test_max: null,
      test_remarks: null,
      fee_minor: i.fee_minor ?? form?.application_fee_minor ?? 0,
      fee_paid_at: null,
      fee_reference: null,
      decision_note: null,
      decided_at: null,
      decided_by_name: '',
      offer_expires_on: null,
      student_id: null,
      admission_no: '',
      enrolled_at: null,
      created_at: new Date().toISOString(),
      ...this.fields(i),
    };
    this.apps.unshift(a);
    if (i.enquiry_id) {
      Object.assign(this.enquiry(i.enquiry_id), {
        status: 'applied',
        application_id: a.id,
        application_no: a.application_no,
        next_follow_up: null,
        lost_reason: null,
      });
    }
    return a;
  }

  private open(id: string, allowed: ApplicationStatus[] = OPEN): Application {
    const a = this.app(id);
    if (!allowed.includes(a.status))
      throw fail(
        409,
        'application_closed',
        'This application is already decided, enrolled or withdrawn.',
      );
    return a;
  }

  updateApp(id: string, i: ApplicationInput): Application {
    const a = this.open(id);
    this.dupCheck(i, id);
    return Object.assign(a, this.fields(i));
  }

  scheduleTest(id: string, at: string, venue: string | null): Application {
    const a = this.open(id, ['submitted', 'test_scheduled', 'waitlisted']);
    a.test_at = at;
    a.test_venue = venue?.trim() || null;
    if (a.status === 'submitted') a.status = 'test_scheduled';
    return a;
  }

  recordScore(
    id: string,
    score: number | null,
    max: number | null,
    remarks: string | null,
  ): Application {
    const a = this.open(id);
    if (score != null && (!max || score > max))
      throw fail(422, 'validation_failed', "The score can't be more than the maximum.");
    Object.assign(a, {
      test_score: score,
      test_max: score == null ? null : max,
      test_remarks: remarks?.trim() || null,
    });
    return a;
  }

  recordFee(id: string, paid: boolean, reference: string | null): Application {
    const a = this.open(id, [...OPEN, 'rejected', 'enrolled']);
    a.fee_paid_at = paid ? new Date().toISOString() : null;
    a.fee_reference = paid ? reference?.trim() || null : null;
    return a;
  }

  decide(id: string, d: DecisionInput): Application {
    const a = this.open(id);
    if (d.status === 'accepted' && a.status !== 'accepted' && !d.override_capacity) {
      const seat = this.seats(a.branch_id).find((s) => s.class_id === a.class_id);
      if (seat && seat.available === 0)
        throw fail(
          409,
          'class_full',
          'No seats are left in this class; waitlist the applicant or accept anyway.',
        );
    }
    Object.assign(a, {
      status: d.status,
      decision_note: d.note?.trim() || null,
      offer_expires_on: d.status === 'accepted' ? d.offer_expires_on || null : null,
      decided_at: new Date().toISOString(),
      decided_by_name: ME,
    });
    return a;
  }

  withdraw(id: string, reason: string | null): Application {
    const a = this.open(id);
    Object.assign(a, {
      status: 'withdrawn',
      decision_note: reason?.trim() || null,
      decided_at: new Date().toISOString(),
      decided_by_name: ME,
    });
    return a;
  }

  sections(id: string): SectionSeat[] {
    return SECTIONS[this.app(id).class_id] ?? [];
  }

  enrol(id: string, i: EnrolInput): Application {
    const a = this.app(id);
    if (a.status !== 'accepted')
      throw fail(409, 'not_accepted', 'Only accepted applications can be enrolled.');
    const sec = (SECTIONS[a.class_id] ?? []).find((s) => s.id === i.section_id);
    if (sec && sec.capacity != null && sec.enrolled >= sec.capacity)
      throw fail(422, 'section_full', 'That section is full.');
    if (sec) sec.enrolled++;
    Object.assign(a, {
      status: 'enrolled',
      student_id: `stu-${a.id}`,
      admission_no: `ADM-${String(this.admNo++).padStart(5, '0')}`,
      enrolled_at: new Date().toISOString(),
    });
    return a;
  }

  // ── Form ──

  form(branchId: string): AdmissionForm {
    const b = this.branch(branchId);
    return (
      this.forms.get(branchId) ?? {
        branch_id: branchId,
        branch_code: b.code,
        academic_year_id: b.year.id,
        is_open: false,
        class_ids: [],
        intro: '',
        application_fee_minor: 0,
        fields: [],
        closes_on: null,
        updated_at: null,
      }
    );
  }

  saveForm(branchId: string, f: FormInput): AdmissionForm {
    const b = this.branch(branchId);
    const errs = formErrors(f);
    if (errs.length) throw fail(422, 'validation_failed', errs[0]);
    const saved: AdmissionForm = {
      ...f,
      fields: f.fields.map((q) => ({ ...q, options: q.type === 'select' ? q.options : undefined })),
      branch_id: branchId,
      branch_code: b.code,
      updated_at: new Date().toISOString(),
    };
    this.forms.set(branchId, saved);
    return saved;
  }

  // ── Public ──

  private publicBranch(slug: string, code: string): string {
    const id = Object.keys(BRANCHES).find((k) => BRANCHES[k].code === code.toUpperCase());
    if (slug !== DEMO_SLUG || !id) throw fail(404, 'not_found', 'School not found.');
    return id;
  }

  publicForm(slug: string, code: string): PublicForm {
    const id = this.publicBranch(slug, code);
    const b = BRANCHES[id];
    const f = this.form(id);
    const open =
      f.is_open &&
      !!f.academic_year_id &&
      (!f.closes_on || this.today <= f.closes_on) &&
      f.class_ids.length > 0;
    return {
      school: { name: 'Greenfield Grammar School', currency: 'PKR', brand_hue: null },
      branch: { name: b.name, code: b.code },
      academic_year: b.year,
      open,
      closes_on: f.closes_on,
      intro: f.intro,
      application_fee_minor: f.application_fee_minor,
      classes: open ? CLASSES.filter((c) => f.class_ids.includes(c.id)) : [],
      fields: open ? f.fields : [],
    };
  }

  publicApply(slug: string, code: string, i: ApplicationInput): PublicReceipt {
    const branchId = this.publicBranch(slug, code);
    const pf = this.publicForm(slug, code);
    if (!pf.open) throw fail(409, 'admissions_closed', 'Online applications are closed.');
    if (!pf.classes.some((c) => c.id === i.class_id))
      throw fail(422, 'validation_failed', 'Pick a class that takes applications.');
    const errs = answerErrors(pf.fields, i.answers ?? {}, true);
    if (errs.length) throw fail(422, 'validation_failed', errs[0]);
    const keys = new Set(pf.fields.map((f) => f.key));
    const answers = Object.fromEntries(
      Object.entries(i.answers ?? {}).filter(([k, v]) => keys.has(k) && v !== '' && v !== false),
    );
    try {
      for (const d of i.documents ?? [])
        if (!this.uploads.has(d.file_id))
          throw fail(422, 'not_ready', "A document didn't finish uploading; upload it again.");
      const a = this.createApp(
        { ...i, branch_id: branchId, enquiry_id: null, fee_minor: null, answers },
        'online',
      );
      this.attachPublic(a.id, i.documents);
      return {
        application_no: a.application_no,
        application_fee_minor: a.fee_minor,
        currency: 'PKR',
      };
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.error?.code === 'duplicate_application')
        throw fail(
          409,
          'duplicate_application',
          'An application for this child is already on file. Please contact the school.',
        );
      throw e;
    }
  }

  // ── Documents (D045/D046) ──
  private docs = new Map<string, AppDocument[]>();
  private uploads = new Map<string, { file_name: string; mime: string; size_bytes: number }>();
  private docSeq = 0;

  documents(id: string): AppDocument[] {
    this.app(id);
    return this.docs.get(id) ?? [];
  }

  addDocument(
    id: string,
    type: DocumentType,
    fileId: string,
    name = 'document.pdf',
    size = 100_000,
    mime = 'application/pdf',
  ): AppDocument {
    const a = this.app(id);
    if (!OPEN.includes(a.status))
      throw fail(
        409,
        'application_closed',
        'This application is already decided, enrolled or withdrawn.',
      );
    const list = this.documents(id);
    if (list.length >= 20)
      throw fail(422, 'too_many_documents', 'An application can have at most 20 documents.');
    if ([...this.docs.values()].flat().some((d) => d.file_id === fileId))
      throw fail(422, 'not_ready', 'That file is already attached.');
    const doc: AppDocument = {
      id: `adoc-${++this.docSeq}`,
      type,
      file_id: fileId,
      file_name: name,
      mime,
      size_bytes: size,
      created_at: new Date().toISOString(),
    };
    this.docs.set(id, [...list, doc]);
    return doc;
  }

  removeDocument(id: string, docId: string): void {
    const a = this.app(id);
    if (!OPEN.includes(a.status))
      throw fail(
        409,
        'application_closed',
        'This application is already decided, enrolled or withdrawn.',
      );
    const list = this.documents(id);
    if (!list.some((d) => d.id === docId)) throw fail(404, 'not_found', 'Document not found.');
    this.docs.set(
      id,
      list.filter((d) => d.id !== docId),
    );
  }

  publicUpload(
    slug: string,
    code: string,
    meta: { file_name: string; mime: string; size_bytes: number },
  ): PublicUpload {
    if (!this.publicForm(slug, code).open)
      throw fail(409, 'admissions_closed', 'Online applications are closed.');
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(meta.mime))
      throw fail(422, 'validation_failed', "This file type isn't allowed here.");
    if (meta.size_bytes > 10 * 1024 * 1024)
      throw fail(422, 'validation_failed', 'The file is too large (max 10 MB).');
    const id = `f-pub-${++this.docSeq}`;
    this.uploads.set(id, meta);
    return {
      file_id: id,
      file_name: meta.file_name,
      method: 'PUT',
      url: `memory://put/${id}`,
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    };
  }

  /** Attaches the online form's uploads to a new application (createApp runs first). */
  private attachPublic(appId: string, docs: ApplicationInput['documents']): void {
    for (const d of docs ?? []) {
      const u = this.uploads.get(d.file_id);
      if (!u) throw fail(422, 'not_ready', "A document didn't finish uploading; upload it again.");
      this.addDocument(appId, d.type, d.file_id, u.file_name, u.size_bytes, u.mime);
      this.uploads.delete(d.file_id);
    }
  }
}
