import { HttpErrorResponse } from '@angular/common/http';
import type { Child } from '../core/models';
import { DEMO_ME } from './demo-me';
import type {
  MyTranscript,
  TranscriptYear,
  AppNotification,
  AttendanceCounts,
  AttendanceStatus,
  Invoice,
  InvoiceSummary,
  Behaviour,
  EventPhoto,
  Health,
  MyAttendance,
  MyEvent,
  MyLibrary,
  MyTransport,
  StorePurchase,
  FileLink,
  MyFees,
  MyHomework,
  MyHomeworkSummary,
  MyMaterial,
  MyExam,
  MyResult,
  MyTimetable,
  Notice,
  Message,
  Payment,
  Recipients,
  Slot,
  MyRechecks,
  StudentResult,
  Thread,
  ThreadSummary,
} from './family.models';
import { CampusDemo, demoLibrary, demoPurchases, demoTransport } from './demo-campus';
import { ymd } from './labels';

export { DEMO_ME };

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { status, code, detail } });

const iso = (daysAgo: number, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return ymd(d);
};

const monthName = (offset: number) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};

function invoice(
  id: string,
  kid: { student_id: string; full_name: string },
  n: number,
  monthOffset: number,
  dueOffset: number,
  tuition: number,
  paid: number,
): Invoice {
  const transport = kid.student_id === 'stu-1' ? 300000 : 0;
  const net = tuition + transport;
  const balance = net - paid;
  return {
    id,
    student_id: kid.student_id,
    student_name: kid.full_name,
    number: `INV-${String(n).padStart(5, '0')}`,
    period_label: monthName(monthOffset),
    issue_date: day(dueOffset - 10),
    due_date: day(dueOffset),
    gross_minor: net,
    discount_minor: 0,
    fine_minor: 0,
    net_minor: net,
    paid_minor: paid,
    balance_minor: balance,
    status: balance === 0 ? 'paid' : paid > 0 ? 'partially_paid' : 'issued',
    lines: [
      {
        id: `${id}-1`,
        fee_head_code: 'TUITION',
        description: 'Tuition fee',
        gross_minor: tuition,
        discount_minor: 0,
        net_minor: tuition,
      },
      ...(transport
        ? [
            {
              id: `${id}-2`,
              fee_head_code: 'TRANSPORT',
              description: 'Transport — Route 2, Model Town stop',
              gross_minor: transport,
              discount_minor: 0,
              net_minor: transport,
            },
          ]
        : []),
    ],
    fines: [],
  };
}

const COUNTS: AttendanceCounts = {
  present: 0,
  absent: 0,
  late: 0,
  half_day: 0,
  leave: 0,
  excused: 0,
  total: 0,
};

function percentage(c: AttendanceCounts): number | null {
  const den = c.total - c.excused;
  if (den <= 0) return null;
  return Math.round(((c.present + c.late + c.half_day / 2) / den) * 1000) / 10;
}

const PERIODS = [
  ['P1', '08:00', '08:40'],
  ['P2', '08:40', '09:20'],
  ['P3', '09:20', '10:00'],
  ['P4', '10:30', '11:10'],
  ['P5', '11:10', '11:50'],
];
const SUBJECTS: Record<string, [string, string, string][]> = {
  // subject, teacher, colour
  'stu-1': [
    ['English', 'Ms. Sana Iqbal', '#2563eb'],
    ['Maths', 'Mr. Bilal Ahmed', '#16a34a'],
    ['Urdu', 'Ms. Hina Riaz', '#d97706'],
    ['Science', 'Ms. Ayesha Noor', '#9333ea'],
    ['Art', 'Mr. Kamran Ali', '#db2777'],
  ],
  'stu-5': [
    ['Maths', 'Mr. Bilal Ahmed', '#16a34a'],
    ['English', 'Ms. Sana Iqbal', '#2563eb'],
    ['Science', 'Ms. Ayesha Noor', '#9333ea'],
    ['Islamiat', 'Mr. Usman Tariq', '#0891b2'],
    ['Computer', 'Mr. Fahad Javed', '#475569'],
  ],
};

/** Monday of the week around a date. */
function mondayOf(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

/** In-memory family backend for demo mode; follows the API's rules. */
export class FamilyDemo {
  private readonly kids: Child[] = [
    { student_id: 'stu-1', full_name: 'Ahmed Khan', class_name: 'Class 1', section_name: 'A' },
    { student_id: 'stu-5', full_name: 'Ayesha Khan', class_name: 'Class 4', section_name: 'B' },
  ];
  private readonly notices: Notice[] = [
    {
      id: 'n-1',
      title: 'Winter vacation',
      body: 'The school will be closed from 22 December to 2 January. Classes resume on Monday 5 January.',
      attachments: [],
      requires_ack: true,
      published_at: iso(1),
      expires_at: null,
      created_by_name: 'Principal',
      read_at: null,
      acknowledged_at: null,
    },
    {
      id: 'n-2',
      title: 'Sports day',
      body: 'Sports day is on Friday. Children should come in their house T-shirts with water bottles.',
      attachments: [],
      requires_ack: false,
      published_at: iso(4),
      expires_at: null,
      created_by_name: 'Sports department',
      read_at: iso(3),
      acknowledged_at: null,
    },
    {
      id: 'n-3',
      title: 'Fee voucher for December',
      body: 'December fee vouchers have been issued. Please pay by the 10th to avoid the late fee.',
      attachments: [],
      requires_ack: false,
      published_at: iso(9),
      expires_at: null,
      created_by_name: 'Accounts office',
      read_at: iso(8),
      acknowledged_at: null,
    },
  ];

  children(): Child[] {
    return this.kids;
  }

  listNotices(unread = false): Notice[] {
    return this.notices.filter((n) => !unread || !n.read_at);
  }

  notice(id: string): Notice {
    const n = this.notices.find((x) => x.id === id);
    if (!n) throw fail(404, 'not_found', 'Notice not found.');
    n.read_at ??= new Date().toISOString();
    return n;
  }

  acknowledge(id: string): Notice {
    const n = this.notice(id);
    if (!n.requires_ack)
      throw fail(409, 'no_ack_needed', 'This notice doesn’t need acknowledging.');
    n.acknowledged_at ??= new Date().toISOString();
    return n;
  }

  private readonly invoices: Invoice[] = [
    invoice('inv-1', this.kids[0], 101, -2, -50, 1200000, 1500000),
    invoice('inv-2', this.kids[0], 131, -1, -20, 1200000, 300000),
    invoice('inv-3', this.kids[0], 161, 0, 8, 1200000, 0),
    invoice('inv-4', this.kids[1], 102, -2, -50, 1400000, 1400000),
    invoice('inv-5', this.kids[1], 132, -1, -20, 1400000, 1400000),
    invoice('inv-6', this.kids[1], 162, 0, 8, 1400000, 0),
  ];
  private readonly payments: Payment[] = [
    this.receipt('pay-1', 'RCT-00088', this.kids[0], -48, 1500000, 'cash', [['inv-1', 1500000]]),
    this.receipt('pay-2', 'RCT-00112', this.kids[0], -15, 300000, 'bank_transfer', [
      ['inv-2', 300000],
    ]),
    this.receipt('pay-3', 'RCT-00089', this.kids[1], -48, 1400000, 'cash', [['inv-4', 1400000]]),
    this.receipt(
      'pay-4',
      'RCT-00113',
      this.kids[1],
      -18,
      1600000,
      'online',
      [['inv-5', 1400000]],
      200000,
    ),
  ];

  private receipt(
    id: string,
    no: string,
    kid: Child,
    daysOffset: number,
    amount: number,
    mode: string,
    allocs: [string, number][],
    credit = 0,
  ): Payment {
    return {
      id,
      student_id: kid.student_id,
      student_name: kid.full_name,
      receipt_no: no,
      amount_minor: amount,
      mode,
      reference: mode === 'cash' ? null : 'TXN-' + no.slice(4),
      paid_at: iso(-daysOffset, 11),
      status: 'completed',
      payer_name: DEMO_ME.full_name,
      credit_minor: credit,
      allocations: allocs.map(([invId, amt]) => {
        const inv = this.invoices.find((i) => i.id === invId)!;
        return {
          invoice_id: invId,
          invoice_number: inv.number,
          period_label: inv.period_label,
          amount_minor: amt,
        };
      }),
    };
  }

  private kid(studentId: string): Child {
    const k = this.kids.find((c) => c.student_id === studentId);
    if (!k) throw fail(404, 'not_found', 'Student not found.');
    return k;
  }

  fees(studentId: string): MyFees {
    const k = this.kid(studentId);
    const today = day(0);
    const invs = this.invoices
      .filter((i) => i.student_id === studentId)
      .sort((a, b) => b.issue_date.localeCompare(a.issue_date));
    const pays = this.payments
      .filter((p) => p.student_id === studentId)
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at));
    const credit = pays.reduce((n, p) => n + p.credit_minor, 0);
    let overdue = 0;
    let next: string | null = null;
    for (const i of invs) {
      if (i.balance_minor <= 0) continue;
      if (i.due_date < today) overdue += i.balance_minor;
      else if (!next || i.due_date < next) next = i.due_date;
    }
    const strip = ({ lines: _l, fines: _f, ...rest }: Invoice): InvoiceSummary => rest;
    return {
      student: {
        id: k.student_id,
        full_name: k.full_name,
        admission_no: k.student_id.toUpperCase(),
      },
      balance_minor: invs.reduce((n, i) => n + i.balance_minor, 0) - credit,
      available_credit_minor: credit,
      overdue_minor: overdue,
      next_due: next,
      invoices: invs.map(strip),
      payments: pays.map(({ payer_name: _p, credit_minor: _c, allocations: _a, ...rest }) => rest),
    };
  }

  invoice(id: string): Invoice {
    const i = this.invoices.find((x) => x.id === id);
    if (!i) throw fail(404, 'not_found', 'Invoice not found.');
    return i;
  }

  payment(id: string): Payment {
    const p = this.payments.find((x) => x.id === id);
    if (!p) throw fail(404, 'not_found', 'Payment not found.');
    return p;
  }

  /** Weekdays up to today are marked; Ahmed was late once and absent once a month, Ayesha's register isn't taken today. */
  attendance(studentId: string, month?: string): MyAttendance {
    const k = this.kid(studentId);
    const now = new Date();
    const today = ymd(now);
    const m = month || today.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) throw fail(400, 'invalid_month', 'month must look like 2026-03.');
    const [y, mo] = m.split('-').map(Number);
    // The demo year started six months ago.
    const start = new Date(now.getFullYear(), now.getMonth() - 6, 1);
    const first = new Date(y, mo - 1, 1);
    const days: MyAttendance['days'] = [];
    const counts = { ...COUNTS };
    for (let d = first; d >= start && d.getMonth() === mo - 1; d.setDate(d.getDate() + 1)) {
      const date = ymd(d);
      if (date > today || d.getDay() === 0 || d.getDay() === 6) continue;
      if (date === today && studentId === 'stu-5') continue;
      const n = d.getDate();
      let status: AttendanceStatus = 'present';
      let remarks: string | null = null;
      if (studentId === 'stu-1' && n === 7) [status, remarks] = ['absent', 'Fever'];
      else if (studentId === 'stu-1' && n === 14) [status, remarks] = ['late', 'Traffic'];
      else if (studentId === 'stu-5' && n === 9) [status, remarks] = ['leave', 'Family wedding'];
      days.push({ date, status, remarks });
      counts[status]++;
      counts.total++;
    }
    const year = { ...COUNTS, present: 62, absent: 2, late: 3, total: 67 };
    return {
      student_id: k.student_id,
      full_name: k.full_name,
      month: m,
      today: days.find((d) => d.date === today)?.status ?? null,
      days,
      counts,
      percentage: percentage(counts),
      year: {
        academic_year: { id: 'y-1', name: '2026–27', status: 'active' },
        counts: year,
        percentage: percentage(year),
      },
    };
  }

  /** Five lessons a day, Monday to Friday, rotating subjects; today's first lesson is covered. */
  timetable(studentId: string, date?: string): MyTimetable {
    const k = this.kid(studentId);
    const [y, m, dd] = (date || ymd(new Date())).split('-').map(Number);
    const d = new Date(y, m - 1, dd);
    const subjects = SUBJECTS[studentId];
    const slots: Slot[] = [];
    for (let wd = 1; wd <= 5; wd++) {
      PERIODS.forEach(([name, start, end], i) => {
        const [subject, teacher, color] = subjects[(i + wd - 1) % subjects.length];
        slots.push({
          id: `${studentId}-${wd}-${i}`,
          weekday: wd,
          period_id: name,
          period_name: name,
          start_time: start,
          end_time: end,
          section_id: `sec-${studentId}`,
          subject_name: subject,
          subject_color: color,
          employee_name: teacher,
          room_name: `Room ${studentId === 'stu-1' ? 3 : 11}`,
        });
      });
    }
    const today = new Date();
    const wd = today.getDay();
    const sameWeek = ymd(mondayOf(today)) === ymd(mondayOf(d));
    const covered = slots.find((s) => s.weekday === wd && s.period_name === 'P1');
    return {
      student_id: k.student_id,
      full_name: k.full_name,
      section: {
        id: `sec-${studentId}`,
        name: k.section_name ?? 'A',
        class_name: k.class_name ?? '',
      },
      date: ymd(d),
      week_start: ymd(mondayOf(d)),
      slots,
      substitutions:
        sameWeek && covered && studentId === 'stu-1'
          ? [
              {
                id: 'sub-1',
                date: ymd(today),
                slot: covered,
                original_employee_name: covered.employee_name,
                substitute_employee_name: 'Ms. Rabia Saleem',
                reason: 'Teacher on leave',
              },
            ]
          : [],
    };
  }

  private readonly resultList: (MyResult & { student_id: string; detail: StudentResult })[] = [
    this.makeResult('res-1', 'stu-1', 'Mid-term', 78.5, 'B+', 4, -30, [
      ['English', 82, 'A'],
      ['Maths', 91, 'A+'],
      ['Urdu', 68, 'B'],
      ['Science', 73, 'B+'],
    ]),
    this.makeResult('res-2', 'stu-1', 'First term', 72, 'B', 6, -110, [
      ['English', 75, 'B+'],
      ['Maths', 80, 'A'],
      ['Urdu', 61, 'B'],
      ['Science', 72, 'B'],
    ]),
    this.makeResult('res-3', 'stu-5', 'Mid-term', 88, 'A', 2, -30, [
      ['Maths', 92, 'A+'],
      ['English', 86, 'A'],
      ['Science', 89, 'A'],
      ['Islamiat', 85, 'A'],
    ]),
  ];

  private makeResult(
    id: string,
    studentId: string,
    title: string,
    pct: number,
    grade: string,
    rank: number,
    daysOffset: number,
    subjects: [string, number, string][],
  ) {
    const k = this.kids.find((c) => c.student_id === studentId)!;
    const obtained = subjects.reduce((n, [, m]) => n + m, 0);
    const published = iso(-daysOffset, 14);
    return {
      id,
      student_id: studentId,
      kind: 'exam' as const,
      title,
      year_name: '2026–27',
      class_name: k.class_name ?? '',
      percentage: pct,
      grade,
      result: 'pass' as const,
      section_rank: rank,
      published_at: published,
      // The older result was acknowledged already; the latest one waits for the family.
      acknowledged_at: id === 'res-2' ? published : (null as string | null),
      detail: {
        id,
        full_name: k.full_name,
        class_name: k.class_name ?? '',
        section_name: k.section_name ?? '',
        total_obtained: obtained,
        total_max: subjects.length * 100,
        percentage: pct,
        grade,
        result: 'pass' as const,
        section_rank: rank,
        class_rank: rank + 3,
        attendance_percent: 96.5,
        teacher_remarks: `${k.full_name.split(' ')[0]} works hard and takes part in class.`,
        principal_remarks: '',
        published_at: published,
        acknowledged_at: id === 'res-2' ? published : (null as string | null),
        ack_comment: '',
        subjects: subjects.map(([name, marks, g], i) => ({
          subject_id: `${id}-s${i}`,
          subject_name: name,
          mode: 'marks' as const,
          status: 'sat',
          obtained: marks,
          max: 100,
          percentage: marks,
          grade: g,
          is_pass: marks >= 40,
        })),
      },
    };
  }

  /** Each child has the coming mid-term date sheet; Ahmed is seated, Ayesha not yet. */
  exams(studentId: string): MyExam[] {
    const k = this.kid(studentId);
    const subjects =
      studentId === 'stu-1'
        ? ['English', 'Mathematics', 'Urdu', 'Science']
        : ['English', 'Mathematics', 'Urdu', 'Science', 'Social Studies'];
    const seated = studentId === 'stu-1';
    return [
      {
        id: 'ex-mid-' + studentId,
        name: 'Mid-term examination',
        status: 'scheduled',
        start_date: day(7),
        end_date: day(7 + subjects.length - 1),
        class_name: `${k.class_name} ${k.section_name}`,
        seat_no: seated ? 14 : 0,
        seat_room: seated ? 'Assembly Hall' : '',
        papers: subjects.map((subject, i) => ({
          subject,
          date: day(7 + i),
          start: '09:00',
          end: '11:00',
          room: seated ? 'Assembly Hall' : 'Room 12',
        })),
      },
    ];
  }

  results(studentId: string): MyResult[] {
    this.kid(studentId);
    return this.resultList
      .filter((r) => r.student_id === studentId)
      .map(({ student_id: _s, detail: _d, ...r }) => r);
  }

  /** A transcript (E10): a fixed 2025–26 year result plus this year's published exams averaged. */
  transcript(studentId: string): MyTranscript {
    const k = this.kid(studentId);
    const earlier: Record<string, number> = { 'stu-1': 74.2, 'stu-5': 85.6 };
    const prev = earlier[studentId] ?? 70;
    const mine = this.resultList
      .filter((r) => r.student_id === studentId)
      .sort((a, b) => a.published_at.localeCompare(b.published_at));
    const years: TranscriptYear[] = [
      {
        year_id: 'y-2526',
        year_name: '2025–26',
        class_name: (k.class_name ?? '').replace(/\d+$/, (n) => String(Math.max(1, +n - 1))),
        section_name: k.section_name ?? '',
        basis: 'year',
        percentage: prev,
        gpa: null,
        outcome: 'pass',
        cumulative_percentage: prev,
        cgpa: null,
        results: [
          {
            id: `prev-${studentId}`,
            title: 'Annual result',
            kind: 'year',
            percentage: prev,
            gpa: null,
            grade: prev >= 80 ? 'A' : 'B',
            result: 'pass',
            section_rank: 5,
            published_at: '2026-03-28T09:00:00Z',
          },
        ],
      },
    ];
    if (mine.length) {
      const pct = meanHalfUp(mine.map((r) => r.percentage))!;
      years.push({
        year_id: 'y-2627',
        year_name: '2026–27',
        class_name: k.class_name ?? '',
        section_name: k.section_name ?? '',
        basis: 'exam',
        percentage: pct,
        gpa: null,
        outcome: '',
        cumulative_percentage: meanHalfUp([prev, pct]),
        cgpa: null,
        results: mine.map((r) => ({
          id: r.id,
          title: r.title,
          kind: 'exam' as const,
          percentage: r.percentage,
          gpa: null,
          grade: r.grade,
          result: r.result,
          section_rank: r.section_rank,
          published_at: r.published_at,
        })),
      });
    }
    return {
      school: 'Demo School',
      student: {
        id: studentId,
        full_name: k.full_name,
        admission_no: 'ADM-' + studentId,
        class_name: k.class_name ?? '',
      },
      years,
      cumulative_percentage: years.at(-1)!.cumulative_percentage,
      cgpa: null,
    };
  }

  result(id: string): StudentResult {
    const r = this.resultList.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Result not found.');
    return r.detail;
  }

  acknowledgeResult(id: string, comment: string): { acknowledged_at: string; comment: string } {
    const r = this.resultList.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Result not found.');
    if (comment.trim().length > 500)
      throw fail(422, 'validation', 'Keep the note under 500 characters.');
    const at = new Date().toISOString();
    r.acknowledged_at = at;
    r.detail = { ...r.detail, acknowledged_at: at, ack_comment: comment.trim() };
    return { acknowledged_at: at, comment: comment.trim() };
  }

  /** Recheck requests by result (E9): the latest result's window is open, Rs 500 a paper. */
  private readonly rechecksBy = new Map<string, MyRechecks['papers'][number]['request'][]>();
  private recheckSeq = 0;

  rechecks(resultId: string): MyRechecks {
    const r = this.resultList.find((x) => x.id === resultId);
    if (!r) throw fail(404, 'not_found', 'Result not found.');
    const open = r.id !== 'res-2';
    const reqs = this.rechecksBy.get(resultId) ?? [];
    return {
      result_id: r.id,
      exam_name: r.title,
      window: { until: open ? day(10) : day(-20), fee_minor: 50_000, open },
      papers: r.detail.subjects.map((s, i) => {
        const req = [...reqs].reverse().find((q) => q!.id.startsWith(`${r.id}:${i}:`)) ?? null;
        const decided = !!req && ['changed', 'unchanged'].includes(req.status);
        const live = !!req && ['pending', 'in_review'].includes(req.status);
        return {
          paper_id: `${r.id}:${i}`,
          subject_name: s.subject_name,
          assessment_mode: s.mode,
          max_marks: s.max ?? 100,
          marks: s.obtained,
          grade: s.mode === 'grade' ? s.grade : '',
          eligible: s.status === 'sat' && !live && !decided,
          request: req,
        };
      }),
    };
  }

  requestRechecks(resultId: string, paperIds: string[], reason: string): MyRechecks {
    const cur = this.rechecks(resultId);
    if (!cur.window.open) throw fail(409, 'recheck_closed', 'Rechecks for this exam are closed.');
    if (!reason.trim())
      throw fail(422, 'validation', 'Say briefly why the paper should be rechecked.');
    if (reason.trim().length > 500)
      throw fail(422, 'validation', 'Keep the reason under 500 characters.');
    if (!paperIds.length) throw fail(422, 'validation', 'Choose at least one paper.');
    const papers = paperIds.map((id) => cur.papers.find((p) => p.paper_id === id));
    if (papers.some((p) => !p?.eligible))
      throw fail(422, 'validation', "One of these papers can't be rechecked.");
    const list = this.rechecksBy.get(resultId) ?? [];
    const invoice = `INV-0${900 + ++this.recheckSeq}`;
    for (const p of papers)
      list.push({
        id: `${p!.paper_id}:${this.recheckSeq}`,
        status: 'pending',
        reason: reason.trim(),
        marks_before: p!.marks,
        grade_before: p!.grade,
        marks_after: null,
        grade_after: '',
        outcome_note: '',
        fee_minor: cur.window.fee_minor,
        invoice_no: invoice,
        created_at: new Date().toISOString(),
        reviewed_at: null,
      });
    this.rechecksBy.set(resultId, list);
    return this.rechecks(resultId);
  }

  cancelRecheck(id: string): MyRechecks {
    for (const [resultId, list] of this.rechecksBy) {
      const q = list.find((x) => x!.id === id);
      if (!q) continue;
      if (q.status !== 'pending')
        throw fail(
          409,
          'recheck_started',
          "The school has started on this recheck, so it can't be cancelled.",
        );
      q.status = 'cancelled';
      return this.rechecks(resultId);
    }
    throw fail(404, 'not_found', 'Recheck request not found.');
  }

  private readonly hw: (MyHomework & { student_id: string })[] = [
    this.makeHomework(
      'hw-1',
      'stu-1',
      'Maths',
      'Number bonds to 20',
      2,
      'Complete page 14 of the workbook. Show your working.',
      10,
    ),
    this.makeHomework(
      'hw-2',
      'stu-1',
      'English',
      'My weekend — a short paragraph',
      1,
      'Write five sentences about your weekend.',
      null,
    ),
    this.makeHomework(
      'hw-3',
      'stu-1',
      'Science',
      'Parts of a plant',
      -3,
      'Label the drawing and colour it.',
      10,
      {
        status: 'graded',
        content: 'Done in the notebook.',
        marks: 9,
        feedback: 'Neat labels — well done!',
      },
    ),
    this.makeHomework(
      'hw-4',
      'stu-5',
      'Maths',
      'Fractions worksheet',
      3,
      'Questions 1–12 on the sheet.',
      20,
    ),
  ];

  private makeHomework(
    id: string,
    studentId: string,
    subject: string,
    title: string,
    dueDays: number,
    description: string,
    maxMarks: number | null,
    done?: { status: 'graded'; content: string; marks: number; feedback: string },
  ): MyHomework & { student_id: string } {
    const k = this.kids.find((c) => c.student_id === studentId)!;
    const due = new Date();
    due.setDate(due.getDate() + dueDays);
    due.setHours(20, 0, 0, 0);
    return {
      id,
      student_id: studentId,
      subject_name: subject,
      section_name: k.section_name ?? '',
      class_name: k.class_name ?? '',
      title,
      description,
      assigned_on: day(Math.min(dueDays, 0) - 3),
      due_at: due.toISOString(),
      max_marks: maxMarks,
      allow_late: false,
      attachments:
        id === 'hw-1'
          ? [
              {
                id: 'f-hw-1',
                file_name: 'number-bonds.pdf',
                mime: 'application/pdf',
                size_bytes: 182000,
              },
            ]
          : [],
      submission: {
        status: done?.status ?? 'pending',
        submitted_at: done ? iso(4, 18) : null,
        late: false,
        content: done?.content ?? null,
        attachments: [],
        marks: done?.marks ?? null,
        feedback: done?.feedback ?? null,
        graded_at: done ? iso(2, 12) : null,
      },
      can_submit: !done && dueDays >= 0,
    };
  }

  homeworkList(studentId: string): MyHomeworkSummary[] {
    this.kid(studentId);
    return this.hw
      .filter((h) => h.student_id === studentId)
      .sort((a, b) => b.due_at.localeCompare(a.due_at))
      .map((h) => ({
        id: h.id,
        subject_name: h.subject_name,
        title: h.title,
        assigned_on: h.assigned_on,
        due_at: h.due_at,
        max_marks: h.max_marks,
        allow_late: h.allow_late,
        attachment_count: h.attachments.length,
        status: h.submission.status,
        submitted_at: h.submission.submitted_at,
        marks: h.submission.marks,
      }));
  }

  homework(id: string, studentId: string): MyHomework {
    const h = this.hw.find((x) => x.id === id && x.student_id === studentId);
    if (!h) throw fail(404, 'not_found', 'Homework not found.');
    const { student_id: _s, ...rest } = h;
    return rest;
  }

  submit(id: string, studentId: string, content: string): MyHomework {
    const h = this.hw.find((x) => x.id === id && x.student_id === studentId);
    if (!h) throw fail(404, 'not_found', 'Homework not found.');
    if (h.submission.status === 'graded')
      throw fail(409, 'already_graded', 'This work has been graded; it can’t be changed now.');
    if (!h.can_submit)
      throw fail(422, 'past_due', 'The due time has passed and late work isn’t accepted.');
    h.submission = {
      ...h.submission,
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      content: content || null,
    };
    return this.homework(id, studentId);
  }

  private readonly mats: (MyMaterial & { student_id: string })[] = [
    {
      id: 'm-1',
      student_id: 'stu-1',
      subject_id: 'sub-maths',
      subject_name: 'Maths',
      title: 'Counting to 100 chart',
      description: 'Print and stick it in the notebook.',
      kind: 'file',
      file: {
        id: 'f-m-1',
        file_name: 'hundred-chart.pdf',
        mime: 'application/pdf',
        size_bytes: 96000,
      },
      url: null,
      body: null,
      created_at: iso(6),
    },
    {
      id: 'm-2',
      student_id: 'stu-1',
      subject_id: 'sub-eng',
      subject_name: 'English',
      title: 'Phonics songs',
      description: null,
      kind: 'link',
      file: null,
      url: 'https://example.com/phonics',
      body: null,
      created_at: iso(10),
    },
    {
      id: 'm-3',
      student_id: 'stu-1',
      subject_id: 'sub-sci',
      subject_name: 'Science',
      title: 'Plant words to learn',
      description: null,
      kind: 'note',
      file: null,
      url: null,
      body: 'Root, stem, leaf, flower, seed. Roots drink water; leaves make food from sunlight.',
      created_at: iso(12),
    },
  ];

  materials(studentId: string): MyMaterial[] {
    this.kid(studentId);
    return this.mats.filter((m) => m.student_id === studentId).map(({ student_id: _s, ...m }) => m);
  }

  /** Demo files have no real content. */
  fileLink(id: string): FileLink {
    throw fail(409, 'demo_file', `Files can’t be opened in the demo (${id}).`);
  }

  private readonly teachers: Record<string, string> = {
    'stu-1': 'Ms. Sana Iqbal',
    'stu-5': 'Mr. Bilal Ahmed',
  };
  private nextId = 100;
  private readonly convos: Thread[] = [
    {
      id: 't-1',
      student_id: 'stu-1',
      student_name: 'Ahmed Khan',
      subject: 'Reading at home',
      participants: [
        { user_id: 'u-guardian', full_name: DEMO_ME.full_name, role: 'guardian' },
        { user_id: 'u-sana', full_name: 'Ms. Sana Iqbal', role: 'staff' },
      ],
      messages: [
        this.msg(
          'm-1',
          'u-sana',
          'Ms. Sana Iqbal',
          'Ahmed is doing well with phonics. Please read with him for 10 minutes each evening.',
          3,
          15,
        ),
        this.msg(
          'm-2',
          'u-guardian',
          DEMO_ME.full_name,
          'Thank you, we will. Which books do you suggest?',
          3,
          19,
        ),
        this.msg(
          'm-3',
          'u-sana',
          'Ms. Sana Iqbal',
          'The green level readers from the library are perfect.',
          1,
          10,
        ),
      ],
      older_cursor: '',
      created_at: iso(3, 15),
    },
  ];
  private readonly lastRead: Record<string, string> = { 't-1': iso(2, 9) };
  private readonly alerts: AppNotification[] = [
    {
      id: 'an-1',
      event_key: 'fees.payment_received',
      title: 'Payment received',
      body: 'Rs 3,000 received for Ahmed Khan (RCT-00112). Thank you.',
      link: '',
      read_at: null,
      created_at: iso(15, 11),
    },
    {
      id: 'an-2',
      event_key: 'homework.graded',
      title: 'Homework marked',
      body: 'Parts of a plant (Science) was marked 9/10.',
      link: '',
      read_at: null,
      created_at: iso(2, 12),
    },
    {
      id: 'an-3',
      event_key: 'attendance.absent',
      title: 'Ahmed was absent',
      body: 'Ahmed Khan was marked absent on the 7th.',
      link: '',
      read_at: iso(20),
      created_at: iso(25),
    },
  ];

  private msg(
    id: string,
    sender: string,
    name: string,
    body: string,
    daysAgo: number,
    hour: number,
  ): Message {
    return {
      id,
      sender_id: sender,
      sender_name: name,
      body,
      mine: sender === 'u-guardian',
      created_at: iso(daysAgo, hour),
    };
  }

  threads(): ThreadSummary[] {
    return [...this.convos]
      .sort((a, b) => b.messages.at(-1)!.created_at.localeCompare(a.messages.at(-1)!.created_at))
      .map((t) => {
        const last = t.messages.at(-1)!;
        const seen = this.lastRead[t.id] ?? '';
        return {
          id: t.id,
          student_id: t.student_id,
          student_name: t.student_name,
          subject: t.subject,
          with: t.participants
            .filter((p) => p.role === 'staff')
            .map((p) => p.full_name)
            .join(', '),
          last_message: last.body,
          last_sender: last.sender_name,
          last_message_at: last.created_at,
          unread: t.messages.filter((m) => !m.mine && m.created_at > seen).length,
        };
      });
  }

  thread(id: string): Thread {
    const t = this.convos.find((x) => x.id === id);
    if (!t) throw fail(404, 'not_found', 'Conversation not found.');
    this.lastRead[id] = new Date().toISOString();
    return t;
  }

  reply(id: string, body: string): Message {
    const t = this.thread(id);
    if (!body.trim()) throw fail(422, 'validation', 'Write a message.');
    const m = this.msg(`m-${this.nextId++}`, 'u-guardian', DEMO_ME.full_name, body.trim(), 0, 0);
    m.created_at = new Date().toISOString();
    t.messages.push(m);
    return m;
  }

  recipients(studentId: string): Recipients {
    const k = this.kid(studentId);
    return {
      student_name: k.full_name,
      to: [{ user_id: `u-ct-${studentId}`, full_name: this.teachers[studentId], role: 'staff' }],
    };
  }

  startThread(studentId: string, subject: string, body: string): Thread {
    const r = this.recipients(studentId);
    if (!body.trim()) throw fail(422, 'validation', 'Write a message.');
    const id = `t-${this.nextId++}`;
    const t: Thread = {
      id,
      student_id: studentId,
      student_name: r.student_name,
      subject: subject.trim(),
      participants: [
        { user_id: 'u-guardian', full_name: DEMO_ME.full_name, role: 'guardian' },
        ...r.to,
      ],
      messages: [],
      older_cursor: '',
      created_at: new Date().toISOString(),
    };
    this.convos.push(t);
    this.reply(id, body);
    return t;
  }

  notifications(): AppNotification[] {
    return this.alerts;
  }

  unread(): { notifications: number; notices: number } {
    return {
      notifications: this.alerts.filter((a) => !a.read_at).length,
      notices: this.notices.filter((n) => !n.read_at).length,
    };
  }

  readNotification(id: string): void {
    const a = this.alerts.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Notification not found.');
    a.read_at ??= new Date().toISOString();
  }

  readAll(): void {
    for (const a of this.alerts) a.read_at ??= new Date().toISOString();
  }

  transport(studentId: string): MyTransport {
    this.kid(studentId);
    return demoTransport(studentId);
  }

  library(studentId: string): MyLibrary {
    this.kid(studentId);
    return demoLibrary(studentId);
  }

  purchases(): StorePurchase[] {
    return demoPurchases();
  }

  private readonly campus = new CampusDemo();

  events(studentId: string): MyEvent[] {
    this.kid(studentId);
    return this.campus.events(studentId);
  }

  consent(eventId: string, studentId: string, decision: 'given' | 'declined', note: string): void {
    this.kid(studentId);
    try {
      this.campus.consent(eventId, studentId, decision, note);
    } catch {
      throw fail(404, 'not_found', 'Event not found.');
    }
  }

  eventPhotos(eventId: string): EventPhoto[] {
    return this.campus.photos(eventId);
  }

  health(studentId: string): Health {
    this.kid(studentId);
    return this.campus.health(studentId);
  }

  behaviour(studentId: string): Behaviour {
    this.kid(studentId);
    return this.campus.behaviour(studentId);
  }
}

/** Mean to 2 decimals, half up (as the school's server works it out); null when empty. */
export function meanHalfUp(vs: number[]): number | null {
  if (!vs.length) return null;
  const sum = vs.reduce((s, v) => s + Math.round(v * 100), 0);
  return Math.floor((sum * 2 + vs.length) / (2 * vs.length)) / 100;
}
