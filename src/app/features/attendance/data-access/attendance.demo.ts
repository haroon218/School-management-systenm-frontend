import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  type AttendanceStatus,
  countMarks,
  type Daily,
  type DayStudent,
  type EditBlock,
  type MarkRequest,
  percentage,
  type Register,
  type SectionDay,
  type SectionRef,
  STAFF_STATUSES,
  type StaffDay,
  type StaffMarkRequest,
  type StudentAttendance,
  STUDENT_STATUSES,
} from './attendance.models';

export const fail = (status: number, code: string, detail: string, field?: string) =>
  new HttpErrorResponse({
    status,
    error: {
      type: '',
      title: detail,
      status,
      code,
      detail,
      ...(field ? { errors: [{ field, code, message: detail }] } : {}),
    },
  });

/** A staff mark in the demo (early leaving and overtime: D106). */
interface StaffMark {
  status: AttendanceStatus;
  remarks: string | null;
  early_leave: boolean;
  overtime_minutes: number;
}
const YEAR = {
  id: 'y-2627',
  name: '2026–27',
  start: '2026-04-01',
  end: '2027-03-31',
};
const EDIT_WINDOW_DAYS = 7;
/** Seeded history reaches this many days back from today. */
const HISTORY_DAYS = 75;

const CLASSES: [string, string, string[]][] = [
  ['cls-nur', 'Nursery', ['A']],
  ['cls-prep', 'Prep', ['A']],
  ['cls-1', 'Class 1', ['A', 'B']],
  ['cls-2', 'Class 2', ['A', 'B']],
  ['cls-3', 'Class 3', ['A', 'B']],
  ['cls-4', 'Class 4', ['A', 'B']],
  ['cls-5', 'Class 5', ['A', 'B']],
  ['cls-6', 'Class 6', ['A']],
];
const NORTH: [string, string, string[]][] = [
  ['cls-n1', 'Class 1', ['A']],
  ['cls-n2', 'Class 2', ['A']],
];
const FIRST = [
  'Ahmed',
  'Aisha',
  'Ali',
  'Fatima',
  'Hassan',
  'Hira',
  'Ibrahim',
  'Inaya',
  'Musa',
  'Maryam',
  'Rayan',
  'Noor',
  'Saad',
  'Sana',
  'Taha',
  'Zara',
  'Zayan',
  'Amna',
  'Yusuf',
  'Hafsa',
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
];
const STAFF: [string, string][] = [
  ['Ayesha Khan', 'Teacher'],
  ['Bilal Ahmed', 'Senior Teacher'],
  ['Farah Naz', 'Teacher'],
  ['Imran Ali', 'Teacher'],
  ['Kiran Shah', 'Coordinator'],
  ['Nadia Hussain', 'Teacher'],
  ['Omar Farooq', 'Accountant'],
  ['Rabia Anwar', 'Teacher'],
  ['Shahid Mehmood', 'Clerk'],
  ['Tariq Javed', 'Driver'],
];
/** Non-working events (weekly off is Sunday). */
const CLOSURES: { start: string; end: string; title: string }[] = [
  { start: '2026-08-14', end: '2026-08-14', title: 'Independence Day' },
  { start: '2026-11-09', end: '2026-11-09', title: 'Iqbal Day' },
  { start: '2026-12-25', end: '2026-12-31', title: 'Winter break' },
];

interface DemoSection extends SectionRef {
  idx: number;
}
interface DemoStudent {
  id: string;
  section_id: string;
  admission_no: string;
  full_name: string;
  roll_no: string;
}
interface Session {
  taken_at: string;
  updated_at: string;
  marks: Map<string, { status: AttendanceStatus; remarks: string | null }>;
}

/** Small deterministic hash → [0, 1). */
function rand(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Typical day: mostly present, a few absent or late, the odd half day, leave or excused. */
function seededStatus(r: number): AttendanceStatus {
  if (r < 0.88) return 'present';
  if (r < 0.93) return 'absent';
  if (r < 0.96) return 'late';
  if (r < 0.975) return 'half_day';
  if (r < 0.99) return 'leave';
  return 'excused';
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** In-memory attendance for demo mode: seeded history plus whatever the visitor marks. */
export class AttendanceDemoBackend {
  readonly sections: DemoSection[] = [];
  readonly students: DemoStudent[] = [];
  private readonly sessions = new Map<string, Session>(); // `${section}|${date}`
  private readonly staffMarks = new Map<string, Map<string, StaffMark>>(); // `${branch}|${date}`
  private readonly today: string;

  constructor(today = todayIso()) {
    this.today = today;
    let n = 0;
    const add = (branch: string, classes: [string, string, string[]][]) => {
      for (const [cid, cname, names] of classes) {
        for (const name of names) {
          const sec: DemoSection = {
            id: `sec-${branch === 'b-main' ? '' : 'n-'}${cid.replace('cls-', '')}-${name.toLowerCase()}`,
            name,
            class_id: cid,
            class_name: cname,
            branch_id: branch,
            academic_year_id: branch === 'b-main' ? YEAR.id : 'y-2627n',
            academic_year_name: YEAR.name,
            idx: this.sections.length,
          };
          this.sections.push(sec);
          const size = 14 + Math.floor(rand(sec.id) * 7);
          const names = Array.from({ length: size }, (_, i) => {
            const k = n + i;
            return `${FIRST[(k * 7) % FIRST.length]} ${LAST[(k * 5 + sec.idx) % LAST.length]}`;
          }).sort();
          names.forEach((full_name, i) => {
            n++;
            this.students.push({
              id: `ast-${n}`,
              section_id: sec.id,
              admission_no: `GGS-${String(2000 + n).padStart(5, '0')}`,
              full_name,
              roll_no: String(i + 1),
            });
          });
        }
      }
    };
    add('b-main', CLASSES);
    add('b-north', NORTH);
  }

  // ── Calendar ──────────────────────────────────────────────────────────

  closedReason(date: string): string | null {
    const c = CLOSURES.find((x) => date >= x.start && date <= x.end);
    if (c) return c.title;
    return weekday(date) === 0 ? 'weekly_off' : null;
  }

  private daysAgo(date: string): number {
    return Math.round((Date.parse(this.today) - Date.parse(date)) / 86_400_000);
  }

  private block(date: string, locked = false, inYear = true): EditBlock | null {
    if (date > this.today) return 'future';
    if (!inYear) return 'out_of_year';
    if (this.closedReason(date)) return 'closed_day';
    if (locked) return 'locked';
    if (this.daysAgo(date) > EDIT_WINDOW_DAYS) return 'edit_window';
    return null;
  }

  // ── Student registers ─────────────────────────────────────────────────

  private section(id: string): DemoSection {
    const s = this.sections.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Section not found.');
    return s;
  }

  private roster(sectionId: string): DemoStudent[] {
    return this.students.filter((s) => s.section_id === sectionId);
  }

  /** The stored session, or the seeded one for a past open day (most sections take today's register too). */
  private session(sec: DemoSection, date: string): Session | null {
    const key = `${sec.id}|${date}`;
    const stored = this.sessions.get(key);
    if (stored) return stored;
    if (date > this.today || date < YEAR.start || this.closedReason(date)) return null;
    const ago = this.daysAgo(date);
    if (ago > HISTORY_DAYS) return null;
    if (ago === 0 && sec.idx % 3 === 0) return null; // a third of sections haven't marked today yet
    const marks = new Map<string, { status: AttendanceStatus; remarks: string | null }>();
    for (const st of this.roster(sec.id)) {
      const status = seededStatus(rand(st.id, date));
      marks.set(st.id, { status, remarks: status === 'leave' ? 'Family event' : null });
    }
    const at = new Date(
      `${date}T08:${String(10 + (sec.idx % 40)).padStart(2, '0')}:00`,
    ).toISOString();
    return { taken_at: at, updated_at: at, marks };
  }

  sectionDay(sectionId: string, date = this.today): SectionDay {
    const sec = this.section(sectionId);
    const ses = this.session(sec, date);
    const students: DayStudent[] = this.roster(sec.id).map((st) => {
      const m = ses?.marks.get(st.id);
      return {
        student_id: st.id,
        admission_no: st.admission_no,
        full_name: st.full_name,
        roll_no: st.roll_no,
        photo_file_id: null,
        status: m?.status ?? null,
        remarks: m?.remarks ?? null,
      };
    });
    const counts = countMarks(students.map((s) => s.status));
    const block = this.block(date, false, date >= YEAR.start && date <= YEAR.end);
    const { idx: _idx, ...ref } = sec;
    return {
      section: ref,
      date,
      closed_reason: this.closedReason(date),
      session: ses
        ? {
            id: `ses-${sec.id}-${date}`,
            taken_by: 'demo-user',
            taken_by_name: 'Sana Malik',
            taken_at: ses.taken_at,
            updated_at: ses.updated_at,
            is_locked: false,
          }
        : null,
      edit_block: block,
      editable: !block || (block !== 'future' && block !== 'out_of_year'),
      can_override: true,
      counts,
      percentage: percentage(counts),
      students,
      mode: 'daily',
      lessons: [],
      period: null,
    };
  }

  mark(sectionId: string, req: MarkRequest): SectionDay {
    const sec = this.section(sectionId);
    const date = req.date;
    if (date > this.today)
      throw fail(422, 'validation', "Attendance can't be taken for a future date.", 'date');
    if (date < YEAR.start || date > YEAR.end)
      throw fail(422, 'validation', "This date is outside the section's academic year.", 'date');
    const roster = this.roster(sec.id);
    const listed = new Map<string, { status: AttendanceStatus; remarks: string | null }>();
    req.records.forEach((r, i) => {
      const id = r.student_id ?? '';
      if (!roster.some((s) => s.id === id))
        throw fail(
          422,
          'validation',
          'Not on this register for the date.',
          `records.${i}.student_id`,
        );
      if (listed.has(id))
        throw fail(422, 'validation', 'Listed more than once.', `records.${i}.student_id`);
      if (!STUDENT_STATUSES.includes(r.status))
        throw fail(422, 'validation', 'Unknown status.', `records.${i}.status`);
      listed.set(id, { status: r.status, remarks: r.remarks?.trim() || null });
    });
    const def = req.default_status ?? 'present';
    const marks = new Map(
      roster.map((s) => [s.id, listed.get(s.id) ?? { status: def, remarks: null }] as const),
    );
    const prev = this.session(sec, date);
    const now = new Date().toISOString();
    this.sessions.set(`${sec.id}|${date}`, {
      taken_at: prev?.taken_at ?? now,
      updated_at: now,
      marks,
    });
    return this.sectionDay(sec.id, date);
  }

  register(sectionId: string, month: string): Register {
    const sec = this.section(sectionId);
    const first = `${month}-01`;
    const days: string[] = [];
    for (let d = first; d.startsWith(month); d = addDays(d, 1)) {
      if (d >= YEAR.start && d <= YEAR.end) days.push(d);
    }
    if (!days.length)
      throw fail(422, 'validation', 'This month is outside the academic year.', 'month');
    const sessions = days.map((d) => this.session(sec, d));
    const students = this.roster(sec.id).map((st) => {
      const statuses = sessions.map((s) => s?.marks.get(st.id)?.status ?? ('' as const));
      const counts = countMarks(statuses);
      return {
        student_id: st.id,
        admission_no: st.admission_no,
        full_name: st.full_name,
        roll_no: st.roll_no,
        statuses,
        counts,
        percentage: percentage(counts),
      };
    });
    const totals = countMarks(students.flatMap((s) => s.statuses));
    const { idx: _idx, ...ref } = sec;
    return {
      section: ref,
      month,
      days: days.map((d, i) => ({
        date: d,
        closed_reason: this.closedReason(d),
        marked: !!sessions[i],
      })),
      working_days: days.filter((d) => d <= this.today && !this.closedReason(d)).length,
      marked_days: sessions.filter(Boolean).length,
      totals,
      percentage: percentage(totals),
      students,
    };
  }

  student(studentId: string, _yearId?: string): StudentAttendance {
    const st = this.students.find((s) => s.id === studentId);
    if (!st) throw fail(404, 'not_found', 'Student not found.');
    const sec = this.section(st.section_id);
    const months = new Map<string, (AttendanceStatus | null)[]>();
    const recent: StudentAttendance['recent'] = [];
    for (let i = 0; i <= HISTORY_DAYS + 7; i++) {
      const d = addDays(this.today, -i);
      if (d < YEAR.start) break;
      const m = this.session(sec, d)?.marks.get(st.id);
      if (!m) continue;
      const key = d.slice(0, 7);
      months.set(key, [...(months.get(key) ?? []), m.status]);
      if (m.status !== 'present' && recent.length < 20)
        recent.push({ date: d, status: m.status, remarks: m.remarks });
    }
    const all = [...months.values()].flat();
    const counts = countMarks(all);
    const year = { id: sec.academic_year_id, name: YEAR.name, status: 'active' };
    return {
      student_id: st.id,
      full_name: st.full_name,
      admission_no: st.admission_no,
      academic_year: year,
      years: [year],
      counts,
      percentage: percentage(counts),
      months: [...months.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, s]) => {
          const c = countMarks(s);
          return { month, counts: c, percentage: percentage(c) };
        }),
      recent,
    };
  }

  daily(branchId: string, date = this.today): Daily {
    const sections = this.sections
      .filter((s) => s.branch_id === branchId)
      .map((sec) => {
        const ses = this.session(sec, date);
        const counts = countMarks([...(ses?.marks.values() ?? [])].map((m) => m.status));
        return {
          section_id: sec.id,
          section_name: sec.name,
          class_id: sec.class_id,
          class_name: sec.class_name,
          students: this.roster(sec.id).length,
          marked: !!ses,
          taken_at: ses?.taken_at ?? null,
          counts,
          percentage: percentage(counts),
        };
      });
    const totals = countMarks(
      sections.flatMap((s) =>
        STUDENT_STATUSES.flatMap((k) => Array<AttendanceStatus>(s.counts[k]).fill(k)),
      ),
    );
    return {
      branch_id: branchId,
      date,
      closed_reason: this.closedReason(date),
      sections_total: sections.length,
      sections_marked: sections.filter((s) => s.marked).length,
      totals,
      percentage: percentage(totals),
      sections,
    };
  }

  // ── Staff ─────────────────────────────────────────────────────────────

  private staffMarksFor(branchId: string, date: string) {
    const key = `${branchId}|${date}`;
    const stored = this.staffMarks.get(key);
    if (stored) return stored;
    if (branchId !== 'b-main' || date >= this.today || this.closedReason(date)) return null;
    if (this.daysAgo(date) > HISTORY_DAYS) return null;
    return new Map(
      STAFF.map((_, i) => {
        const r = rand('staff', i, date);
        const status: AttendanceStatus = r < 0.9 ? 'present' : r < 0.95 ? 'late' : 'leave';
        return [
          `emp-${i + 1}`,
          { status, remarks: null, early_leave: false, overtime_minutes: 0 },
        ] as const;
      }),
    );
  }

  staffDay(branchId: string, date = this.today): StaffDay {
    const marks = this.staffMarksFor(branchId, date);
    const employees =
      branchId === 'b-main'
        ? STAFF.map(([full_name, designation_name], i) => {
            const m = marks?.get(`emp-${i + 1}`);
            return {
              employee_id: `emp-${i + 1}`,
              employee_code: `EMP-${String(i + 1).padStart(5, '0')}`,
              full_name,
              designation_name,
              status: m?.status ?? null,
              remarks: m?.remarks ?? null,
              early_leave: m?.early_leave ?? false,
              overtime_minutes: m?.overtime_minutes ?? 0,
            };
          })
        : [];
    const counts = countMarks(employees.map((e) => e.status));
    const block = this.block(date);
    return {
      branch_id: branchId,
      date,
      closed_reason: this.closedReason(date),
      edit_block: block,
      editable: !block || block !== 'future',
      can_override: true,
      marked: !!marks,
      counts,
      employees,
    };
  }

  markStaff(req: StaffMarkRequest): StaffDay {
    if (req.date > this.today)
      throw fail(422, 'validation', "Attendance can't be taken for a future date.", 'date');
    const day = this.staffDay(req.branch_id, req.date);
    if (!day.employees.length)
      throw fail(422, 'no_staff', 'This branch has no staff on this date.');
    const listed = new Map<string, StaffMark>();
    req.records.forEach((r, i) => {
      const id = r.employee_id ?? '';
      if (!day.employees.some((e) => e.employee_id === id))
        throw fail(
          422,
          'validation',
          'Not on this register for the date.',
          `records.${i}.employee_id`,
        );
      if (!STAFF_STATUSES.includes(r.status))
        throw fail(422, 'validation', 'Not a staff status.', `records.${i}.status`);
      const ot = r.overtime_minutes ?? 0;
      if (!Number.isInteger(ot) || ot < 0 || ot > 960)
        throw fail(
          422,
          'validation',
          'Overtime is 0 to 16 hours.',
          `records.${i}.overtime_minutes`,
        );
      if ((r.early_leave || ot) && (r.status === 'absent' || r.status === 'leave'))
        throw fail(
          422,
          'validation',
          'Early leaving and overtime need someone who came in.',
          `records.${i}.status`,
        );
      listed.set(id, {
        status: r.status,
        remarks: r.remarks?.trim() || null,
        early_leave: !!r.early_leave,
        overtime_minutes: ot,
      });
    });
    const def = req.default_status ?? 'present';
    this.staffMarks.set(
      `${req.branch_id}|${req.date}`,
      new Map(
        day.employees.map(
          (e) =>
            [
              e.employee_id,
              listed.get(e.employee_id) ?? {
                status: def,
                remarks: null,
                early_leave: false,
                overtime_minutes: 0,
              },
            ] as const,
        ),
      ),
    );
    return this.staffDay(req.branch_id, req.date);
  }
}
