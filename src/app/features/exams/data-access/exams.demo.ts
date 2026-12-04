import { HttpErrorResponse } from '@angular/common/http';
import {
  type AssessmentCode,
  type AssessmentType,
  type Band,
  bandErrors,
  cents,
  type ClassSubject,
  type Component,
  entryError,
  entryTotal,
  type ExamDetail,
  type ExamInput,
  type ExamStatus,
  type ExamSummary,
  gradeFor,
  type GradingScale,
  type Lookups,
  type MarkEntry,
  type MarkSheet,
  type Paper,
  type PaperInput,
  paperErrors,
  percent,
  type ScaleInput,
  type SheetProgress,
  type SheetStatus,
  type StudentMark,
  type TypeInput,
} from './exams.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const BRANCH = 'b-main';
const YEAR = 'y-2627';
const YEAR_NAME = '2026–27';
const YEAR_START = '2026-04-01';
const YEAR_END = '2027-03-31';
const ME = 'emp-t3'; // the demo user teaches Mathematics in Class 3–5

const TRANSITIONS: Partial<Record<ExamStatus, ExamStatus[]>> = {
  draft: ['scheduled'],
  scheduled: ['draft', 'ongoing', 'marks_entry'],
  ongoing: ['scheduled', 'marks_entry'],
  marks_entry: ['ongoing', 'scheduled'],
};

const CLASSES: [string, string][] = [
  ['cls-3', 'Class 3'],
  ['cls-4', 'Class 4'],
  ['cls-5', 'Class 5'],
];
const SUBJECTS: [string, string, string, 'marks' | 'grade'][] = [
  ['sub-eng', 'English', 'ENG', 'marks'],
  ['sub-urd', 'Urdu', 'URD', 'marks'],
  ['sub-mat', 'Mathematics', 'MATH', 'marks'],
  ['sub-sci', 'Science', 'SCI', 'marks'],
  ['sub-sst', 'Social Studies', 'SST', 'marks'],
  ['sub-isl', 'Islamiyat', 'ISL', 'marks'],
  ['sub-art', 'Art', 'ART', 'grade'],
];
const STAFF: [string, string, string[]][] = [
  ['emp-t1', 'Ayesha Khan', ['sub-eng']],
  ['emp-t2', 'Bilal Ahmed', ['sub-urd']],
  ['emp-t3', 'Sana Malik', ['sub-mat']],
  ['emp-t4', 'Usman Tariq', ['sub-sci']],
  ['emp-t5', 'Hina Raza', ['sub-sst']],
  ['emp-t6', 'Qari Imran', ['sub-isl']],
  ['emp-t7', 'Mehwish Ali', ['sub-art']],
  ['emp-t8', 'Fahad Iqbal', []],
  ['emp-t9', 'Nadia Saleem', []],
];
const ROOMS: [string, string, string, number][] = [
  ['room-hall', 'Examination Hall', 'HALL', 120],
  ['room-101', 'Room 101', 'R101', 35],
  ['room-102', 'Room 102', 'R102', 35],
  ['room-lab', 'Science Lab', 'LAB', 30],
];
const FIRST = [
  'Ali',
  'Fatima',
  'Hamza',
  'Zainab',
  'Ahmed',
  'Maryam',
  'Hassan',
  'Ayesha',
  'Usman',
  'Khadija',
  'Bilal',
  'Hira',
  'Omar',
  'Sana',
  'Saad',
  'Iqra',
  'Taha',
  'Noor',
  'Rayan',
  'Eman',
];
const LAST = [
  'Khan',
  'Ahmed',
  'Malik',
  'Raza',
  'Iqbal',
  'Hussain',
  'Shah',
  'Butt',
  'Chaudhry',
  'Siddiqui',
];

const DEFAULT_BANDS: Band[] = [
  {
    min_percent: 90,
    max_percent: 100,
    grade: 'A+',
    grade_point: 4,
    remark: 'Outstanding',
    is_fail: false,
  },
  {
    min_percent: 80,
    max_percent: 89.99,
    grade: 'A',
    grade_point: 3.6,
    remark: 'Excellent',
    is_fail: false,
  },
  {
    min_percent: 70,
    max_percent: 79.99,
    grade: 'B',
    grade_point: 3,
    remark: 'Very good',
    is_fail: false,
  },
  {
    min_percent: 60,
    max_percent: 69.99,
    grade: 'C',
    grade_point: 2.5,
    remark: 'Good',
    is_fail: false,
  },
  {
    min_percent: 50,
    max_percent: 59.99,
    grade: 'D',
    grade_point: 2,
    remark: 'Satisfactory',
    is_fail: false,
  },
  {
    min_percent: 33,
    max_percent: 49.99,
    grade: 'E',
    grade_point: 1,
    remark: 'Pass',
    is_fail: false,
  },
  { min_percent: 0, max_percent: 32.99, grade: 'F', grade_point: 0, remark: 'Fail', is_fail: true },
];

interface DemoExam {
  id: string;
  name: string;
  status: ExamStatus;
  start_date: string | null;
  end_date: string | null;
  term_id: string | null;
  assessment_type_id: string;
  grading_scale_id: string;
  block_defaulters: boolean;
  class_ids: string[];
  papers: Paper[];
  updated_at: string;
}

interface DemoStudent {
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  section_id: string;
}

interface DemoSheet {
  status: SheetStatus;
  submitted_at: string | null;
  submitted_by_name: string;
  approved_at: string | null;
  approved_by_name: string;
  returned_reason: string;
}

/** Deterministic pseudo-random numbers so the demo looks the same every load. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const sectionsOf = (classId: string) =>
  ['A', 'B'].map((l) => ({ id: `sec-${classId.slice(4)}-${l.toLowerCase()}`, name: l }));

/** In-memory exams backend for the demo workspace. */
export class ExamsDemoBackend {
  private seq = 0;
  private scales: GradingScale[] = [];
  private types: AssessmentType[] = [];
  private exams: DemoExam[] = [];
  private students: DemoStudent[] = [];
  private marks = new Map<string, MarkEntry & { version: number }>();
  private sheetState = new Map<string, DemoSheet>();
  private readonly now = new Date().toISOString();

  constructor() {
    this.scales = [
      {
        id: 'gs-std',
        name: 'Standard',
        type: 'grade',
        is_default: true,
        in_use: true,
        bands: DEFAULT_BANDS,
        updated_at: this.now,
      },
      {
        id: 'gs-gpa',
        name: 'GPA 4.0',
        type: 'gpa',
        is_default: false,
        in_use: false,
        bands: [
          {
            min_percent: 85,
            max_percent: 100,
            grade: 'A',
            grade_point: 4,
            remark: '',
            is_fail: false,
          },
          {
            min_percent: 70,
            max_percent: 84.99,
            grade: 'B',
            grade_point: 3,
            remark: '',
            is_fail: false,
          },
          {
            min_percent: 55,
            max_percent: 69.99,
            grade: 'C',
            grade_point: 2,
            remark: '',
            is_fail: false,
          },
          {
            min_percent: 40,
            max_percent: 54.99,
            grade: 'D',
            grade_point: 1,
            remark: '',
            is_fail: false,
          },
          {
            min_percent: 0,
            max_percent: 39.99,
            grade: 'F',
            grade_point: 0,
            remark: '',
            is_fail: true,
          },
        ],
        updated_at: this.now,
      },
    ];
    const types: [string, AssessmentCode, number | null][] = [
      ['Mid-term', 'midterm', 30],
      ['Final term', 'final', 70],
      ['Monthly test', 'monthly_test', null],
      ['Class test', 'class_test', null],
      ['Quiz', 'quiz', null],
      ['Practical', 'practical', null],
      ['Project', 'project', null],
      ['Assignment', 'assignment', null],
    ];
    this.types = types.map(([name, code, w], i) => ({
      id: `at-${i + 1}`,
      name,
      code,
      default_weight: w,
      in_use: false,
    }));
    const r = rng(7);
    let n = 0;
    for (const [cid] of CLASSES) {
      for (const sec of sectionsOf(cid)) {
        const size = 9 + Math.floor(r() * 4);
        for (let i = 0; i < size; i++) {
          n++;
          const name = `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
          this.students.push({
            enrollment_id: `enr-${n}`,
            student_id: `stu-${n}`,
            full_name: name,
            admission_no: `ADM-${String(1000 + n)}`,
            roll_no: String(i + 1),
            section_id: sec.id,
          });
        }
      }
    }
    this.seedExams(r);
  }

  private id(prefix: string): string {
    return `${prefix}-${++this.seq}`;
  }

  private classSubjects(classId: string): ClassSubject[] {
    return SUBJECTS.map(([id, name, code, mode]) => ({
      subject_id: id,
      name,
      code,
      assessment_mode: mode,
      max_marks: mode === 'grade' ? 50 : classId === 'cls-3' ? 75 : 100,
      pass_marks: mode === 'grade' ? 17 : classId === 'cls-3' ? 25 : 33,
    }));
  }

  private paper(classId: string, s: ClassSubject, date: string | null, i: number): Paper {
    const room = ROOMS[i % ROOMS.length];
    const sci = s.subject_id === 'sub-sci' && classId !== 'cls-3';
    return {
      id: this.id('pap'),
      class_id: classId,
      class_name: CLASSES.find((c) => c[0] === classId)![1],
      subject_id: s.subject_id,
      subject_name: s.name,
      subject_code: s.code,
      assessment_mode: s.assessment_mode,
      date,
      start_time: date ? '09:00' : '',
      end_time: date ? (s.assessment_mode === 'grade' ? '10:30' : '11:30') : '',
      room_id: date ? room[0] : null,
      room_name: date ? room[1] : '',
      max_marks: s.max_marks,
      pass_marks: s.pass_marks,
      components: sci
        ? [
            { code: 'theory', name: 'Theory', max: 75 },
            { code: 'practical', name: 'Practical', max: 25 },
          ]
        : [],
      has_marks: false,
      invigilators: date
        ? [
            {
              employee_id: STAFF[(i + 7) % STAFF.length][0],
              full_name: STAFF[(i + 7) % STAFF.length][1],
              room_id: room[0],
            },
          ]
        : [],
    };
  }

  private addDays(iso: string, n: number): string {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  private seedExams(r: () => number): void {
    const mk = (
      name: string,
      status: ExamStatus,
      type: string,
      start: string | null,
      end: string | null,
      dated: boolean,
    ): DemoExam => {
      const ex: DemoExam = {
        id: this.id('exam'),
        name,
        status,
        start_date: start,
        end_date: end,
        term_id: null,
        assessment_type_id: type,
        grading_scale_id: 'gs-std',
        block_defaulters: false,
        class_ids: CLASSES.map((c) => c[0]),
        papers: [],
        updated_at: this.now,
      };
      for (const [cid] of CLASSES) {
        this.classSubjects(cid).forEach((s, i) => {
          // One paper a day, skipping Sundays.
          let date: string | null = null;
          if (dated && start) {
            date = this.addDays(start, i);
            if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) date = this.addDays(date, 1);
          }
          ex.papers.push(this.paper(cid, s, date, i));
        });
      }
      this.exams.push(ex);
      return ex;
    };
    const first = mk('First Term 2026', 'marks_entry', 'at-1', '2026-09-14', '2026-09-23', true);
    mk('Monthly Test — November', 'scheduled', 'at-3', '2026-11-16', '2026-11-25', true);
    mk('Final Term 2027', 'draft', 'at-2', '2027-02-15', '2027-02-26', false);
    this.types[0].in_use = this.types[1].in_use = this.types[2].in_use = true;

    // First term: most sheets approved, some submitted, a few in progress — Maths in Class 5 untouched.
    for (const p of first.papers) {
      for (const sec of sectionsOf(p.class_id)) {
        const key = `${p.id}|${sec.id}`;
        const roll = this.roster(p, sec.id);
        const roll01 = r();
        const fillAll = !(p.subject_id === 'sub-mat' && p.class_id === 'cls-5');
        const partial = p.subject_id === 'sub-mat' && p.class_id === 'cls-4' && sec.name === 'B';
        if (!fillAll) continue;
        roll.forEach((st, i) => {
          if (partial && i > roll.length / 2) return;
          const e: MarkEntry & { version: number } = {
            enrollment_id: st.enrollment_id,
            is_absent: false,
            is_exempt: false,
            version: 1,
          };
          if (r() < 0.04) e.is_absent = true;
          else if (p.assessment_mode === 'grade')
            e.grade = ['A+', 'A', 'B', 'B', 'C'][Math.floor(r() * 5)];
          else {
            const pct = Math.min(1, Math.max(0.18, 0.55 + (r() - 0.35) * 0.9));
            if (p.components.length) {
              e.component_marks = Object.fromEntries(
                p.components.map((c) => [
                  c.code,
                  Math.round(c.max * Math.min(1, pct + (r() - 0.5) * 0.1) * 2) / 2,
                ]),
              );
            } else e.marks_obtained = Math.round(p.max_marks * pct * 2) / 2;
          }
          this.marks.set(`${p.id}|${st.enrollment_id}`, e);
        });
        p.has_marks = true;
        const status: SheetStatus = partial
          ? 'draft'
          : roll01 < 0.6
            ? 'approved'
            : roll01 < 0.85
              ? 'submitted'
              : 'draft';
        this.sheetState.set(key, {
          status,
          submitted_at: status !== 'draft' ? '2026-09-28T10:15:00Z' : null,
          submitted_by_name: status !== 'draft' ? this.teacherOf(p.subject_id) : '',
          approved_at: status === 'approved' ? '2026-09-30T09:00:00Z' : null,
          approved_by_name: status === 'approved' ? 'Principal Shazia' : '',
          returned_reason: '',
        });
      }
    }
  }

  private teacherOf(subjectId: string): string {
    return STAFF.find((s) => s[2].includes(subjectId))?.[1] ?? '';
  }

  private roster(p: Paper, sectionId: string): DemoStudent[] {
    return this.students.filter(
      (s) => s.section_id === sectionId && sectionsOf(p.class_id).some((x) => x.id === sectionId),
    );
  }

  private scope(branchId: string, yearId: string): void {
    if (branchId !== BRANCH || yearId !== YEAR)
      throw fail(404, 'not_found', 'Academic year not found.');
  }

  // ── Setup ──

  lookups(branchId: string, yearId: string): Lookups {
    this.scope(branchId, yearId);
    return {
      terms: [
        { id: 'term-1', name: 'First term', start_date: YEAR_START, end_date: '2026-09-30' },
        { id: 'term-2', name: 'Second term', start_date: '2026-10-01', end_date: YEAR_END },
      ],
      classes: CLASSES.map(([id, name]) => ({
        id,
        name,
        sections: sectionsOf(id),
        subjects: this.classSubjects(id),
      })),
      staff: STAFF.map(([id, full_name], i) => ({
        id,
        full_name,
        employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
      })),
      rooms: ROOMS.map(([id, name, code, capacity]) => ({ id, name, code, capacity })),
      grading_scales: this.listScales(),
      assessment_types: this.listTypes(),
    };
  }

  listScales(): GradingScale[] {
    for (const s of this.scales) s.in_use = this.exams.some((e) => e.grading_scale_id === s.id);
    return this.scales;
  }

  saveScale(id: string | null, input: ScaleInput): GradingScale {
    const errs = bandErrors(input.type, input.bands);
    if (errs.length) throw fail(422, 'validation', errs[0]);
    if (
      this.scales.some(
        (s) => s.id !== id && s.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    ) {
      throw fail(409, 'name_taken', 'That name is already in use.');
    }
    const cur = id ? this.scales.find((s) => s.id === id) : undefined;
    if (id && !cur) throw fail(404, 'not_found', 'Grading scale not found.');
    if (cur?.is_default && !input.is_default)
      throw fail(409, 'scale_default', 'Make another scale the default first.');
    if (input.is_default) for (const s of this.scales) s.is_default = false;
    const next: GradingScale = {
      id: id ?? this.id('gs'),
      in_use: cur?.in_use ?? false,
      updated_at: new Date().toISOString(),
      ...input,
      name: input.name.trim(),
    };
    this.scales = cur ? this.scales.map((s) => (s.id === id ? next : s)) : [...this.scales, next];
    return next;
  }

  deleteScale(id: string): void {
    const s = this.listScales().find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Grading scale not found.');
    if (s.is_default) throw fail(409, 'scale_default', 'Make another scale the default first.');
    if (s.in_use) throw fail(409, 'scale_in_use', 'Exams use this grading scale.');
    this.scales = this.scales.filter((x) => x.id !== id);
  }

  listTypes(): AssessmentType[] {
    for (const t of this.types) t.in_use = this.exams.some((e) => e.assessment_type_id === t.id);
    return this.types;
  }

  saveType(id: string | null, input: TypeInput): AssessmentType {
    if (
      this.types.some(
        (t) => t.id !== id && t.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    ) {
      throw fail(409, 'name_taken', 'That name is already in use.');
    }
    const cur = id ? this.types.find((t) => t.id === id) : undefined;
    if (id && !cur) throw fail(404, 'not_found', 'Assessment type not found.');
    const next: AssessmentType = {
      id: id ?? this.id('at'),
      in_use: cur?.in_use ?? false,
      ...input,
      name: input.name.trim(),
    };
    this.types = cur ? this.types.map((t) => (t.id === id ? next : t)) : [...this.types, next];
    return next;
  }

  deleteType(id: string): void {
    const t = this.listTypes().find((x) => x.id === id);
    if (!t) throw fail(404, 'not_found', 'Assessment type not found.');
    if (t.in_use) throw fail(409, 'type_in_use', 'Exams use this assessment type.');
    this.types = this.types.filter((x) => x.id !== id);
  }

  // ── Exams ──

  private summary(e: DemoExam): ExamSummary {
    const t = this.types.find((x) => x.id === e.assessment_type_id)!;
    const s = this.scales.find((x) => x.id === e.grading_scale_id)!;
    return {
      id: e.id,
      name: e.name,
      status: e.status,
      start_date: e.start_date,
      end_date: e.end_date,
      term_id: e.term_id,
      term_name:
        e.term_id === 'term-1' ? 'First term' : e.term_id === 'term-2' ? 'Second term' : '',
      assessment_type_id: t.id,
      assessment_type_name: t.name,
      assessment_type_code: t.code,
      grading_scale_id: s.id,
      grading_scale_name: s.name,
      block_defaulters: e.block_defaulters,
      classes: e.class_ids.length,
      papers: e.papers.length,
      updated_at: e.updated_at,
    };
  }

  list(branchId: string, yearId: string, status?: string): ExamSummary[] {
    this.scope(branchId, yearId);
    return this.exams.filter((e) => !status || e.status === status).map((e) => this.summary(e));
  }

  private exam(id: string): DemoExam {
    const e = this.exams.find((x) => x.id === id);
    if (!e) throw fail(404, 'not_found', 'Exam not found.');
    return e;
  }

  private progress(e: DemoExam, mine = false): SheetProgress[] {
    const out: SheetProgress[] = [];
    for (const p of e.papers) {
      if (mine && !STAFF.find((s) => s[0] === ME)![2].includes(p.subject_id)) continue;
      for (const sec of sectionsOf(p.class_id)) {
        const roll = this.roster(p, sec.id);
        out.push({
          exam_id: e.id,
          exam_name: e.name,
          exam_status: e.status,
          paper_id: p.id,
          class_id: p.class_id,
          class_name: p.class_name,
          subject_id: p.subject_id,
          subject_name: p.subject_name,
          date: p.date,
          section_id: sec.id,
          section_name: sec.name,
          teacher_name: this.teacherOf(p.subject_id),
          status: this.sheetState.get(`${p.id}|${sec.id}`)?.status ?? 'draft',
          students: roll.length,
          entered: roll.filter((st) => this.marks.has(`${p.id}|${st.enrollment_id}`)).length,
        });
      }
    }
    return out;
  }

  get(id: string): ExamDetail {
    const e = this.exam(id);
    return {
      ...this.summary(e),
      branch_id: BRANCH,
      academic_year_id: YEAR,
      academic_year_name: YEAR_NAME,
      year_closed: false,
      class_list: e.class_ids.map((c) => ({ id: c, name: CLASSES.find((x) => x[0] === c)![1] })),
      paper_list: e.papers,
      sheets: this.progress(e),
      transitions: TRANSITIONS[e.status] ?? [],
    };
  }

  private checkInput(input: ExamInput, ignore?: string): void {
    if (!input.name.trim()) throw fail(422, 'validation', 'Name the exam.');
    if (!input.class_ids.length) throw fail(422, 'validation', 'Pick at least one class.');
    if (input.start_date && input.end_date && input.end_date < input.start_date) {
      throw fail(422, 'validation', 'The exam must end on or after its start date.');
    }
    for (const d of [input.start_date, input.end_date]) {
      if (d && (d < YEAR_START || d > YEAR_END))
        throw fail(422, 'validation', 'Pick dates inside the academic year.');
    }
    if (
      this.exams.some(
        (e) => e.id !== ignore && e.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    ) {
      throw fail(409, 'name_taken', 'That name is already in use.');
    }
  }

  create(input: ExamInput): ExamDetail {
    this.checkInput(input);
    const e: DemoExam = {
      id: this.id('exam'),
      name: input.name.trim(),
      status: 'draft',
      start_date: input.start_date,
      end_date: input.end_date,
      term_id: input.term_id,
      assessment_type_id: input.assessment_type_id,
      grading_scale_id: input.grading_scale_id ?? this.scales.find((s) => s.is_default)!.id,
      block_defaulters: input.block_defaulters,
      class_ids: [...input.class_ids],
      papers: [],
      updated_at: new Date().toISOString(),
    };
    if (input.with_papers) {
      for (const c of e.class_ids)
        this.classSubjects(c).forEach((s, i) => e.papers.push(this.paper(c, s, null, i)));
    }
    this.exams.unshift(e);
    return this.get(e.id);
  }

  update(id: string, input: ExamInput): ExamDetail {
    const e = this.exam(id);
    this.checkInput(input, id);
    const removed = e.class_ids.filter((c) => !input.class_ids.includes(c));
    if (e.papers.some((p) => removed.includes(p.class_id) && p.has_marks)) {
      throw fail(409, 'class_has_marks', 'Marks have been entered for a class you removed.');
    }
    Object.assign(e, {
      name: input.name.trim(),
      start_date: input.start_date,
      end_date: input.end_date,
      term_id: input.term_id,
      assessment_type_id: input.assessment_type_id,
      grading_scale_id: input.grading_scale_id ?? e.grading_scale_id,
      block_defaulters: input.block_defaulters,
      class_ids: [...input.class_ids],
      papers: e.papers.filter((p) => input.class_ids.includes(p.class_id)),
      updated_at: new Date().toISOString(),
    });
    return this.get(id);
  }

  remove(id: string): void {
    const e = this.exam(id);
    if (e.papers.some((p) => p.has_marks))
      throw fail(409, 'exam_has_marks', 'Marks have been entered for this exam.');
    this.exams = this.exams.filter((x) => x.id !== id);
  }

  setStatus(id: string, to: ExamStatus): ExamDetail {
    const e = this.exam(id);
    if (e.status !== to) {
      if (!(TRANSITIONS[e.status] ?? []).includes(to)) {
        throw fail(409, 'invalid_transition', 'The exam can’t move to that stage from here.');
      }
      if (to !== 'draft') {
        if (!e.papers.length) throw fail(409, 'no_papers', 'Add papers to the date sheet first.');
        if (e.papers.some((p) => !p.date))
          throw fail(409, 'date_sheet_incomplete', 'Give every paper a date first.');
      } else if (e.papers.some((p) => p.has_marks)) {
        throw fail(409, 'exam_has_marks', 'Marks have been entered for this exam.');
      }
      e.status = to;
      e.updated_at = new Date().toISOString();
    }
    return this.get(id);
  }

  savePapers(id: string, papers: PaperInput[]): ExamDetail {
    const e = this.exam(id);
    const seen = new Set<string>();
    for (const p of papers) {
      const subj = this.classSubjects(p.class_id).find((s) => s.subject_id === p.subject_id);
      const label = `${CLASSES.find((c) => c[0] === p.class_id)?.[1]} ${subj?.name ?? ''}`.trim();
      if (!e.class_ids.includes(p.class_id) || !subj)
        throw fail(422, 'validation', `${label}: not part of this exam.`);
      const k = `${p.class_id}|${p.subject_id}`;
      if (seen.has(k)) throw fail(422, 'validation', `${label} appears twice.`);
      seen.add(k);
      const errs = paperErrors(p);
      if (errs.length) throw fail(422, 'validation', `${label}: ${errs[0]}`);
      if (
        p.date &&
        ((e.start_date && p.date < e.start_date) || (e.end_date && p.date > e.end_date))
      ) {
        throw fail(422, 'validation', `${label}: pick a date between the exam's start and end.`);
      }
      const old = e.papers.find((x) => x.class_id === p.class_id && x.subject_id === p.subject_id);
      const sameComps = (a: Component[], b: Component[]) =>
        JSON.stringify(a.map((c) => [c.code, c.max])) ===
        JSON.stringify(b.map((c) => [c.code, c.max]));
      if (
        old?.has_marks &&
        (cents(old.max_marks) !== cents(p.max_marks) || !sameComps(old.components, p.components))
      ) {
        throw fail(
          422,
          'validation',
          `${label}: marks have been entered; the maximum and components can't change.`,
        );
      }
      for (const o of papers) {
        if (
          o !== p &&
          o.class_id === p.class_id &&
          o.date &&
          o.date === p.date &&
          o.start_time &&
          p.start_time &&
          o.start_time < p.end_time &&
          p.start_time < o.end_time
        ) {
          throw fail(
            422,
            'validation',
            `${label}: the class already sits another paper at this time.`,
          );
        }
      }
    }
    for (const old of e.papers) {
      if (old.has_marks && !seen.has(`${old.class_id}|${old.subject_id}`)) {
        throw fail(
          422,
          'validation',
          `${old.class_name} ${old.subject_name} has marks and can't be removed.`,
        );
      }
    }
    e.papers = papers.map((p) => {
      const old = e.papers.find((x) => x.class_id === p.class_id && x.subject_id === p.subject_id);
      const subj = this.classSubjects(p.class_id).find((s) => s.subject_id === p.subject_id)!;
      const room = ROOMS.find((r) => r[0] === p.room_id);
      return {
        id: old?.id ?? this.id('pap'),
        class_id: p.class_id,
        class_name: CLASSES.find((c) => c[0] === p.class_id)![1],
        subject_id: p.subject_id,
        subject_name: subj.name,
        subject_code: subj.code,
        assessment_mode: subj.assessment_mode,
        date: p.date,
        start_time: p.start_time,
        end_time: p.end_time,
        room_id: p.room_id,
        room_name: room?.[1] ?? '',
        max_marks: p.max_marks,
        pass_marks: p.pass_marks,
        components: p.components,
        has_marks: old?.has_marks ?? false,
        invigilators: p.invigilators.map((v) => ({
          ...v,
          full_name: STAFF.find((s) => s[0] === v.employee_id)?.[1] ?? '',
        })),
      };
    });
    e.updated_at = new Date().toISOString();
    return this.get(id);
  }

  approveAll(id: string): ExamDetail {
    const e = this.exam(id);
    for (const p of e.papers) {
      for (const sec of sectionsOf(p.class_id)) {
        const s = this.sheetState.get(`${p.id}|${sec.id}`);
        if (s?.status === 'submitted')
          Object.assign(s, {
            status: 'approved',
            approved_at: new Date().toISOString(),
            approved_by_name: 'Sana Malik',
            returned_reason: '',
          });
      }
    }
    return this.get(id);
  }

  // ── Marks ──

  sheets(branchId: string, yearId: string, mine: boolean): SheetProgress[] {
    this.scope(branchId, yearId);
    return this.exams.flatMap((e) => this.progress(e, mine));
  }

  private locate(paperId: string, sectionId: string): { e: DemoExam; p: Paper } {
    for (const e of this.exams) {
      const p = e.papers.find((x) => x.id === paperId);
      if (p) {
        if (!sectionsOf(p.class_id).some((s) => s.id === sectionId))
          throw fail(404, 'not_found', 'Section not found.');
        return { e, p };
      }
    }
    throw fail(404, 'not_found', 'Paper not found.');
  }

  sheet(paperId: string, sectionId: string): MarkSheet {
    const { e, p } = this.locate(paperId, sectionId);
    const st = this.sheetState.get(`${p.id}|${sectionId}`) ?? {
      status: 'draft' as SheetStatus,
      submitted_at: null,
      submitted_by_name: '',
      approved_at: null,
      approved_by_name: '',
      returned_reason: '',
    };
    const open = e.status === 'ongoing' || e.status === 'marks_entry';
    const block = !open ? 'marks_closed' : st.status === 'approved' ? 'sheet_approved' : '';
    const bands = this.scales.find((s) => s.id === e.grading_scale_id)!.bands;
    const sheet: MarkSheet = {
      exam: { id: e.id, name: e.name, status: e.status },
      paper: {
        id: p.id,
        class_id: p.class_id,
        class_name: p.class_name,
        subject_id: p.subject_id,
        subject_name: p.subject_name,
        assessment_mode: p.assessment_mode,
        date: p.date,
        max_marks: p.max_marks,
        pass_marks: p.pass_marks,
        components: p.components,
      },
      section: sectionsOf(p.class_id).find((s) => s.id === sectionId)!,
      ...st,
      editable: !block,
      edit_block: block,
      can_submit: !block && st.status === 'draft',
      can_approve: true,
      grades: bands,
      students: [],
      summary: {
        students: 0,
        entered: 0,
        absent: 0,
        exempt: 0,
        passed: 0,
        failed: 0,
        average: null,
        highest: null,
        lowest: null,
      },
    };
    let sum = 0;
    let scored = 0;
    for (const s of this.roster(p, sectionId)) {
      const m = this.marks.get(`${p.id}|${s.enrollment_id}`);
      const total = m ? entryTotal(sheet, m) : null;
      const row: StudentMark = {
        enrollment_id: s.enrollment_id,
        student_id: s.student_id,
        full_name: s.full_name,
        admission_no: s.admission_no,
        roll_no: s.roll_no,
        enrollment_status: 'active',
        entered: !!m,
        marks_obtained: total,
        component_marks: m?.component_marks ?? null,
        grade: m?.grade ?? '',
        percentage: null,
        passed: null,
        is_absent: m?.is_absent ?? false,
        is_exempt: m?.is_exempt ?? false,
        remarks: m?.remarks ?? '',
        version: m?.version ?? 0,
      };
      const sm = sheet.summary;
      if (m && (row.is_absent || row.is_exempt || total != null || row.grade)) sm.entered++;
      if (row.is_absent) sm.absent++;
      else if (row.is_exempt) sm.exempt++;
      else if (total != null && p.assessment_mode === 'marks') {
        row.percentage = percent(total, p.max_marks);
        row.grade = gradeFor(bands, row.percentage)?.grade ?? '';
        row.passed = cents(total) >= cents(p.pass_marks);
        if (row.passed) sm.passed++;
        else sm.failed++;
        sum += cents(total);
        scored++;
        sm.highest = sm.highest == null ? total : Math.max(sm.highest, total);
        sm.lowest = sm.lowest == null ? total : Math.min(sm.lowest, total);
      } else if (row.grade) {
        row.passed = !bands.find((b) => b.grade === row.grade)?.is_fail;
        if (row.passed) sm.passed++;
        else sm.failed++;
      }
      sheet.students.push(row);
    }
    sheet.summary.students = sheet.students.length;
    if (scored) sheet.summary.average = Math.round(sum / scored) / 100;
    return sheet;
  }

  saveMarks(paperId: string, sectionId: string, records: MarkEntry[], submit: boolean): MarkSheet {
    const cur = this.sheet(paperId, sectionId);
    if (!cur.editable)
      throw fail(
        409,
        cur.edit_block,
        cur.edit_block === 'marks_closed'
          ? 'Marks entry isn’t open for this exam.'
          : 'This mark sheet is approved and locked.',
      );
    const { p } = this.locate(paperId, sectionId);
    for (const r of records) {
      if (!cur.students.some((s) => s.enrollment_id === r.enrollment_id))
        throw fail(422, 'validation', 'A student isn’t on this sheet.');
      const err = entryError(cur, r);
      if (err) throw fail(422, 'validation', err);
    }
    for (const r of records) {
      const key = `${p.id}|${r.enrollment_id}`;
      const blank =
        r.marks_obtained == null &&
        !r.component_marks &&
        !r.grade &&
        !r.is_absent &&
        !r.is_exempt &&
        !r.remarks?.trim();
      if (blank) {
        this.marks.delete(key);
        continue;
      }
      const old = this.marks.get(key);
      const comps = p.components.length && r.component_marks ? r.component_marks : null;
      this.marks.set(key, {
        enrollment_id: r.enrollment_id,
        marks_obtained:
          r.is_absent || r.is_exempt || p.assessment_mode === 'grade'
            ? null
            : comps
              ? entryTotal(cur, r)
              : (r.marks_obtained ?? null),
        component_marks: r.is_absent || r.is_exempt ? null : comps,
        grade: p.assessment_mode === 'grade' && !r.is_absent && !r.is_exempt ? (r.grade ?? '') : '',
        is_absent: r.is_absent,
        is_exempt: r.is_exempt,
        remarks: r.remarks?.trim() ?? '',
        version: (old?.version ?? 0) + 1,
      });
    }
    p.has_marks = [...this.marks.keys()].some((k) => k.startsWith(`${p.id}|`));
    if (!this.sheetState.has(`${p.id}|${sectionId}`)) {
      this.sheetState.set(`${p.id}|${sectionId}`, {
        status: 'draft',
        submitted_at: null,
        submitted_by_name: '',
        approved_at: null,
        approved_by_name: '',
        returned_reason: '',
      });
    }
    return submit ? this.submit(paperId, sectionId) : this.sheet(paperId, sectionId);
  }

  submit(paperId: string, sectionId: string): MarkSheet {
    const cur = this.sheet(paperId, sectionId);
    if (cur.status !== 'draft')
      throw fail(409, 'sheet_submitted', 'This mark sheet has been submitted.');
    const missing = cur.summary.students - cur.summary.entered;
    if (missing > 0) {
      throw fail(
        409,
        'marks_incomplete',
        `${missing} ${missing === 1 ? 'student has' : 'students have'} no marks yet. Mark them absent or exempt if they didn't sit the paper.`,
      );
    }
    this.sheetState.set(`${paperId}|${sectionId}`, {
      status: 'submitted',
      submitted_at: new Date().toISOString(),
      submitted_by_name: 'Sana Malik',
      approved_at: null,
      approved_by_name: '',
      returned_reason: '',
    });
    return this.sheet(paperId, sectionId);
  }

  approve(paperId: string, sectionId: string): MarkSheet {
    const cur = this.sheet(paperId, sectionId);
    if (cur.status !== 'submitted')
      throw fail(409, 'not_submitted', 'Only submitted mark sheets can be approved.');
    const s = this.sheetState.get(`${paperId}|${sectionId}`)!;
    Object.assign(s, {
      status: 'approved',
      approved_at: new Date().toISOString(),
      approved_by_name: 'Sana Malik',
      returned_reason: '',
    });
    return this.sheet(paperId, sectionId);
  }

  returnSheet(paperId: string, sectionId: string, reason: string): MarkSheet {
    const cur = this.sheet(paperId, sectionId);
    if (cur.status === 'draft')
      throw fail(409, 'not_submitted', 'This mark sheet is already a draft.');
    this.sheetState.set(`${paperId}|${sectionId}`, {
      status: 'draft',
      submitted_at: null,
      submitted_by_name: '',
      approved_at: null,
      approved_by_name: '',
      returned_reason: reason.trim(),
    });
    return this.sheet(paperId, sectionId);
  }
}
