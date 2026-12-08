import { RechecksDemo } from './recheck.demo';
import type { RecheckWindow } from './recheck.models';
import { HttpErrorResponse } from '@angular/common/http';
import {
  arrangeSeats,
  type DateSheetCheck,
  type Roster,
  type Seating,
  type SeatingOptions,
  type SeatingRoomInput,
  type Session,
  usableSeats,
} from './seating.models';
import type { AdmitCards, AdmitFilter } from './admit.models';
import type { Analysis, AnalysisFilter } from './analysis.models';
import { analyzeDemo, compareDemo, gradeOrder } from './analysis.demo';
import { QuestionsDemo } from './questions.demo';
import {
  type BankRemark,
  type BankRemarkInput,
  bankErrors,
  BUILTIN_LAYOUT,
  type BulkRemarkRow,
  type CardLayout,
  DEFAULT_SIGNATURES,
  type Layout,
  layoutErrors,
  type LayoutInput,
  layoutPayload,
  toLayoutInput,
} from './cards.models';
import type { CandidateInput, CandidateList, ExamKind, PoolStudent } from './reexam.models';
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
  type ImportPreview,
  type MarkEntry,
  type MarkSheet,
  type Moderation,
  moderationErrors,
  type ModerationInput,
  type ModerationResult,
  parseMarkCsv,
  type Paper,
  type PaperInput,
  paperErrors,
  percent,
  type ScaleInput,
  type SheetProgress,
  sortBands,
  type SheetStatus,
  type StudentMark,
  type TypeInput,
} from './exams.models';
import { demoCumulative, type DemoPupil, type DemoSource, demoTranscript } from './cumulative.demo';
import { type AggKind, AGG_KINDS, type CumulativeList, type Transcript } from './cumulative.models';
import {
  type AggComponent,
  type Aggregation,
  type AggregationInput,
  aggregationErrors,
  type AggregationList,
  type CalcStudent,
  type CalcSubject,
  type CoRecord,
  type CoSheet,
  computeResults,
  type PromotionSuggestion,
  type RemarksInput,
  type ReportCard,
  type ResultAction,
  type ResultSheet,
  resultStats,
  type StudentResult,
  type Suggestion,
  weighted,
} from './results.models';
import {
  type IdName,
  ruleErrors,
  type RuleSet,
  type RuleSetInput,
  toRuleInput,
} from './rules.models';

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
  marks_due_on?: string | null;
  class_ids: string[];
  papers: Paper[];
  updated_at: string;
  sessions?: Session[];
  date_sheet_published_at?: string | null;
  seating?: SeatingOptions;
  seating_rooms?: SeatingRoomInput[];
  seats?: { room_id: string; enrollment_id: string; seat_no: number; row: number; col: number }[];
  admit_instructions?: string;
  admit_released?: Record<string, string>;
  kind?: ExamKind;
  parent_exam_id?: string | null;
  /** enrollment → chosen subjects and how they were entered (E5). */
  cands?: Record<string, { subjects: string[]; source: 'compartment' | 'manual' }>;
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
  unlock?: { requested_at: string; requested_by_name: string; reason: string } | null;
  unlock_declined?: string;
}

/** A demo moderation with the marks it changed (mark key → previous entry and the moderated total). */
interface DemoModeration extends Moderation {
  paper_id: string;
  previous: Record<string, { entry: MarkEntry & { version: number }; moderated: number | null }>;
}

const isoDay = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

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
  /** source (exam or aggregation) id → results */
  private results = new Map<string, StudentResult[]>();
  private resultState = new Map<
    string,
    { computed_at: string | null; published_at: string | null }
  >();
  private aggs: Aggregation[] = [];
  private coGrades = new Map<string, Record<string, string>>(); // `${enrollment}|${term}`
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
    const july = mk('Class Test — July', 'marks_entry', 'at-4', '2026-07-13', '2026-07-21', true);
    const unit = mk('Unit Test — August', 'marks_entry', 'at-4', '2026-08-10', '2026-08-18', true);
    const first = mk('First Term 2026', 'marks_entry', 'at-1', '2026-09-14', '2026-09-23', true);
    // The marks deadline passed two days ago: the unfinished sheets show as overdue.
    first.marks_due_on = isoDay(-2);
    mk('Monthly Test — November', 'scheduled', 'at-3', '2026-11-16', '2026-11-25', true);
    mk('Final Term 2027', 'draft', 'at-2', '2027-02-15', '2027-02-26', false);
    this.types[0].in_use =
      this.types[1].in_use =
      this.types[2].in_use =
      this.types[3].in_use =
        true;

    // Unit test: every sheet approved, results computed and published.
    // First term: most sheets approved, some submitted, a few in progress — Maths in Class 5 untouched.
    const done = new Set([...july.papers, ...unit.papers]);
    for (const p of [...july.papers, ...unit.papers, ...first.papers]) {
      const isUnit = done.has(p);
      for (const sec of sectionsOf(p.class_id)) {
        const key = `${p.id}|${sec.id}`;
        const roll = this.roster(p, sec.id);
        const roll01 = r();
        const fillAll = isUnit || !(p.subject_id === 'sub-mat' && p.class_id === 'cls-5');
        const partial =
          !isUnit && p.subject_id === 'sub-mat' && p.class_id === 'cls-4' && sec.name === 'B';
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
            const pct = Math.min(1, Math.max(0.2, 0.62 + (r() - 0.4) * 0.8));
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
        const status: SheetStatus = isUnit
          ? 'approved'
          : partial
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
    // Current exams first; the finished summer tests after them.
    this.exams = [...this.exams.filter((e) => e !== july && e !== unit), unit, july];
    for (const e of [july, unit]) {
      this.computeExam(e.id);
      this.examAction(e.id, 'publish');
    }
    this.examAction(july.id, 'lock');
    const notes = [
      'A bright start to the year.',
      'Works hard; keep it up.',
      'Needs to revise tables daily.',
    ];
    this.results
      .get(unit.id)!
      .slice(0, 3)
      .forEach((x, i) => (x.teacher_remarks = notes[i]));
    this.rc = new RechecksDemo(unit.id, unit.name, this.results.get(unit.id)!);
    const agg = (
      id: string,
      name: string,
      kind: AggKind,
      components: AggComponent[],
    ): Aggregation => ({
      id,
      name,
      kind,
      class_ids: CLASSES.map((c) => c[0]),
      components,
      grading_scale_id: 'gs-std',
      grading_scale_name: 'Standard',
      status: 'draft',
      computed_at: null,
      published_at: null,
      updated_at: this.now,
    });
    this.aggs.push(
      agg('agg-1', 'Summer Tests Combined', 'other', [
        { exam_id: july.id, weight: 40 },
        { exam_id: unit.id, weight: 60 },
      ]),
      agg('agg-2', 'Term 1 Combined', 'term', [
        { exam_id: unit.id, weight: 25 },
        { exam_id: first.id, weight: 75 },
      ]),
    );
    this.computeAggregation('agg-1');
  }

  private teacherOf(subjectId: string): string {
    return STAFF.find((s) => s[2].includes(subjectId))?.[1] ?? '';
  }

  private roster(p: Paper, sectionId: string): DemoStudent[] {
    const cands = this.exams.find((e) => e.cands && e.papers.some((x) => x.id === p.id))?.cands;
    return this.students.filter(
      (s) =>
        s.section_id === sectionId &&
        sectionsOf(p.class_id).some((x) => x.id === sectionId) &&
        (!cands || !!cands[s.enrollment_id]?.subjects.includes(p.subject_id)),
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

  // ── Result rules (E1) ──

  private ruleSets: RuleSet[] = [
    {
      ...toRuleInput(null),
      id: 'rr-std',
      name: 'Standard',
      is_default: true,
      updated_at: '2026-04-01T09:00:00Z',
    },
    {
      ...toRuleInput(null),
      id: 'rr-junior',
      name: 'Junior school',
      pass_mode: 'percent',
      pass_percent: 40,
      grace_enabled: true,
      grace_max_percent: 3,
      grace_max_subjects: 2,
      medical_policy: 'exempt',
      rank_method: 'dense',
      class_level_ids: ['lvl-junior'],
      updated_at: '2026-04-01T09:00:00Z',
    },
  ];

  /** Question bank and papers (E8). */
  /** Recheck requests on the published exam (E9). */
  rc!: RechecksDemo;

  setRecheckWindow(examId: string, until: string | null, fee: number): RecheckWindow {
    return this.rc.setWindow(examId, this.exam(examId).status, until, fee);
  }

  readonly qb = new QuestionsDemo(this.subjectList(), this.classLevels());

  classLevels(): IdName[] {
    return [
      { id: 'lvl-junior', name: 'Junior (Class 1–5)' },
      { id: 'lvl-middle', name: 'Middle (Class 6–8)' },
      { id: 'lvl-senior', name: 'Senior (Class 9–10)' },
    ];
  }

  subjectList(): IdName[] {
    return SUBJECTS.map(([id, name]) => ({ id, name }));
  }

  listRuleSets(): RuleSet[] {
    return this.ruleSets;
  }

  saveRuleSet(id: string | null, input: RuleSetInput): RuleSet {
    const errs = Object.values(ruleErrors(input));
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    if (
      this.ruleSets.some(
        (s) => s.id !== id && s.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    )
      throw fail(409, 'name_taken', 'That name is already in use.');
    const cur = id ? this.ruleSets.find((s) => s.id === id) : undefined;
    if (id && !cur) throw fail(404, 'not_found', 'Rule set not found.');
    if (!id && this.ruleSets.length >= 20)
      throw fail(409, 'too_many_rule_sets', 'A school can have up to 20 result rule sets.');
    if (cur?.is_default && !input.is_default)
      throw fail(409, 'default_rule_set', 'Make another set the default instead.');
    const isDefault = input.is_default || !this.ruleSets.length;
    const next: RuleSet = {
      ...input,
      id: id ?? this.id('rr'),
      name: input.name.trim(),
      is_default: isDefault,
      pass_subject_ids: input.pass_subjects === 'all' ? [] : [...new Set(input.pass_subject_ids)],
      class_level_ids: [...new Set(input.class_level_ids)],
      updated_at: new Date().toISOString(),
    };
    this.ruleSets = this.ruleSets.map((s) => ({
      ...s,
      is_default: isDefault ? false : s.is_default,
      // A class level belongs to one set: it moves to the one just saved.
      class_level_ids: s.class_level_ids.filter((l) => !next.class_level_ids.includes(l)),
    }));
    this.ruleSets = cur
      ? this.ruleSets.map((s) => (s.id === id ? next : s))
      : [...this.ruleSets, next];
    return next;
  }

  deleteRuleSet(id: string): void {
    const s = this.ruleSets.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Rule set not found.');
    if (s.is_default) throw fail(409, 'default_rule_set', "The default rules can't be deleted.");
    this.ruleSets = this.ruleSets.filter((x) => x.id !== id);
  }

  // ── Report card designer (E7) ──

  private layouts: Layout[] = [
    {
      ...toLayoutInput(null),
      id: 'rcl-std',
      name: 'Standard',
      is_default: true,
      updated_at: '2026-04-01T09:00:00Z',
    },
    {
      ...toLayoutInput(null),
      id: 'rcl-junior',
      name: 'Junior school',
      blocks: [
        'marks',
        'summary',
        'rank',
        'attendance',
        'graph',
        'graded',
        'co_scholastic',
        'remarks',
        'grade_key',
        'signatures',
      ],
      footer_note: 'Please sign and return the acknowledgement in the parent app.',
      class_level_ids: ['lvl-junior'],
      updated_at: '2026-04-01T09:00:00Z',
    },
  ];

  private bank: BankRemark[] = [
    {
      id: 'rb-1',
      body: 'Outstanding work this term. Keep it up!',
      kind: 'both',
      min_percent: 90,
      max_percent: 100,
    },
    {
      id: 'rb-2',
      body: 'Very good progress; reads and writes with confidence.',
      kind: 'teacher',
      min_percent: 75,
      max_percent: 89.99,
    },
    {
      id: 'rb-3',
      body: 'Good effort. More practice in weaker subjects will help.',
      kind: 'teacher',
      min_percent: 50,
      max_percent: 74.99,
    },
    {
      id: 'rb-4',
      body: 'Needs regular practice at home; please meet the class teacher.',
      kind: 'both',
      min_percent: 0,
      max_percent: 49.99,
    },
    {
      id: 'rb-5',
      body: 'Well done. We are proud of your achievement.',
      kind: 'principal',
      min_percent: 80,
      max_percent: 100,
    },
  ];

  private issueDates = new Map<string, string | null>();

  listLayouts(): Layout[] {
    return this.layouts;
  }

  saveLayout(id: string | null, input: LayoutInput): Layout {
    const errs = Object.values(layoutErrors(input));
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    const f = layoutPayload(input);
    if (this.layouts.some((l) => l.id !== id && l.name.toLowerCase() === f.name.toLowerCase()))
      throw fail(422, 'name_taken', 'Another layout has this name.');
    const cur = id ? this.layouts.find((l) => l.id === id) : undefined;
    if (id && !cur) throw fail(404, 'not_found', 'Report card layout not found.');
    if (!id && this.layouts.length >= 20)
      throw fail(409, 'too_many_layouts', 'A school can have up to 20 report card layouts.');
    if (cur?.is_default && !f.is_default)
      throw fail(409, 'default_layout', 'Make another layout the default instead.');
    const isDefault = f.is_default || !this.layouts.length;
    const next: Layout = {
      ...f,
      id: id ?? this.id('rcl'),
      is_default: isDefault,
      blocks: [...new Set(f.blocks)],
      signatures:
        f.blocks.includes('signatures') && !f.signatures.length
          ? [...DEFAULT_SIGNATURES]
          : f.signatures,
      class_level_ids: [...new Set(f.class_level_ids)],
      updated_at: new Date().toISOString(),
    };
    this.layouts = this.layouts.map((l) => ({
      ...l,
      is_default: isDefault ? false : l.is_default,
      class_level_ids: l.class_level_ids.filter((x) => !next.class_level_ids.includes(x)),
    }));
    this.layouts = cur
      ? this.layouts.map((l) => (l.id === id ? next : l))
      : [...this.layouts, next];
    return next;
  }

  deleteLayout(id: string): void {
    const l = this.layouts.find((x) => x.id === id);
    if (!l) throw fail(404, 'not_found', 'Report card layout not found.');
    if (l.is_default) throw fail(409, 'default_layout', "The default layout can't be deleted.");
    this.layouts = this.layouts.filter((x) => x.id !== id);
  }

  /** Every demo class is in the junior level. */
  private layoutFor(): CardLayout {
    const l =
      this.layouts.find((x) => x.class_level_ids.includes('lvl-junior')) ??
      this.layouts.find((x) => x.is_default);
    return l
      ? {
          id: l.id,
          name: l.name,
          blocks: l.blocks,
          heading: l.heading,
          footer_note: l.footer_note,
          signatures: l.signatures,
        }
      : BUILTIN_LAYOUT;
  }

  remarkBank(): BankRemark[] {
    return [...this.bank].sort(
      (a, b) =>
        b.max_percent - a.max_percent ||
        b.min_percent - a.min_percent ||
        a.body.localeCompare(b.body),
    );
  }

  saveBankRemark(id: string | null, input: BankRemarkInput): BankRemark {
    const errs = Object.values(bankErrors(input));
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    if (id && !this.bank.some((b) => b.id === id))
      throw fail(404, 'not_found', 'Remark not found.');
    if (!id && this.bank.length >= 300)
      throw fail(409, 'too_many_remarks', 'The remarks bank holds up to 300 remarks.');
    const next: BankRemark = { ...input, body: input.body.trim(), id: id ?? this.id('rb') };
    this.bank = id ? this.bank.map((b) => (b.id === id ? next : b)) : [...this.bank, next];
    return next;
  }

  deleteBankRemark(id: string): void {
    if (!this.bank.some((b) => b.id === id)) throw fail(404, 'not_found', 'Remark not found.');
    this.bank = this.bank.filter((b) => b.id !== id);
  }

  bulkRemarks(items: BulkRemarkRow[]): { updated: number } {
    if (!items.length || items.length > 300)
      throw fail(422, 'validation', 'Send between 1 and 300 remarks.');
    const found = items.map((it) => ({ it, ...this.findResult(it.result_id) }));
    for (const { status, it } of found) {
      if (status === 'locked') throw fail(409, 'results_locked', 'These results are locked.');
      for (const v of [it.teacher_remarks, it.principal_remarks])
        if (v != null && v.trim().length > 500)
          throw fail(422, 'validation', 'Keep remarks under 500 characters.');
    }
    let updated = 0;
    for (const { it, r } of found) {
      const t = it.teacher_remarks?.trim() ?? r.teacher_remarks;
      const pr = it.principal_remarks?.trim() ?? r.principal_remarks;
      if (t !== r.teacher_remarks || pr !== r.principal_remarks) updated++;
      r.teacher_remarks = t;
      r.principal_remarks = pr;
    }
    return { updated };
  }

  setIssueDate(source: string, date: string | null): { issue_date: string | null } {
    if (!this.exams.some((e) => e.id === source) && !this.aggs.some((a) => a.id === source))
      throw fail(404, 'not_found', 'Exam not found.');
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date))
      throw fail(422, 'validation', 'Enter a date as YYYY-MM-DD.');
    this.issueDates.set(source, date || null);
    return { issue_date: date || null };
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
      marks_due_on: e.marks_due_on ?? null,
      date_sheet_published_at: e.date_sheet_published_at ?? null,
      classes: e.class_ids.length,
      papers: e.papers.length,
      updated_at: e.updated_at,
      kind: e.kind ?? 'regular',
      parent_exam_id: e.parent_exam_id ?? null,
      candidates: Object.keys(e.cands ?? {}).length,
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
        const st = this.sheetState.get(`${p.id}|${sec.id}`);
        const due = e.marks_due_on ?? null;
        const status = st?.status ?? 'draft';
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
          teacher_id: STAFF.find((x) => x[2].includes(p.subject_id))?.[0] ?? null,
          teacher_name: this.teacherOf(p.subject_id),
          status,
          students: roll.length,
          entered: roll.filter((r) => this.marks.has(`${p.id}|${r.enrollment_id}`)).length,
          marks_due_on: due,
          overdue: !!due && status === 'draft' && isoDay(0) > due,
          submitted_late: !!due && !!st?.submitted_at && st.submitted_at.slice(0, 10) > due,
          unlock_requested: !!st?.unlock,
          unlock_reason: st?.unlock?.reason ?? '',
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
      sessions: e.sessions ?? [],
      parent_name: e.parent_exam_id ? this.exam(e.parent_exam_id).name : '',
      reexams: this.exams
        .filter((x) => x.parent_exam_id === e.id)
        .map((x) => ({ id: x.id, name: x.name, kind: x.kind ?? 'regular', status: x.status })),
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
    const kind = input.kind ?? 'regular';
    if (kind !== 'regular') {
      if (!input.parent_exam_id) throw fail(422, 'validation', 'Pick the exam being re-taken.');
      const px = this.exam(input.parent_exam_id);
      if ((px.kind ?? 'regular') !== 'regular')
        throw fail(422, 'parent_not_regular', 'Only a regular exam can be re-taken.');
      if (!['computed', 'published', 'locked'].includes(px.status))
        throw fail(422, 'parent_not_computed', 'Compute the earlier exam’s results first.');
    }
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
      marks_due_on: input.marks_due_on ?? null,
      sessions: input.sessions ?? [],
      class_ids: [...input.class_ids],
      papers: [],
      updated_at: new Date().toISOString(),
      ...(kind === 'regular' ? {} : { kind, parent_exam_id: input.parent_exam_id, cands: {} }),
    };
    if (input.with_papers && kind === 'regular') {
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
      marks_due_on: input.marks_due_on ?? null,
      sessions: input.sessions ?? [],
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
        if (e.cands && e.status === 'draft' && !Object.keys(e.cands).length)
          throw fail(409, 'no_candidates', 'Enter at least one candidate first.');
        if (!e.papers.length) throw fail(409, 'no_papers', 'Add papers to the date sheet first.');
        if (e.papers.some((p) => !p.date))
          throw fail(409, 'date_sheet_incomplete', 'Give every paper a date first.');
      } else if (e.papers.some((p) => p.has_marks)) {
        throw fail(409, 'exam_has_marks', 'Marks have been entered for this exam.');
      }
      e.status = to;
      e.updated_at = new Date().toISOString();
      if (to !== 'draft') e.date_sheet_published_at ??= e.updated_at;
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
      can_moderate: open && p.assessment_mode !== 'grade',
      can_request_unlock:
        open &&
        st.status !== 'draft' &&
        !st.unlock &&
        STAFF.find((x) => x[0] === ME)![2].includes(p.subject_id),
      marks_due_on: e.marks_due_on ?? null,
      overdue: !!e.marks_due_on && st.status === 'draft' && isoDay(0) > e.marks_due_on,
      submitted_late:
        !!e.marks_due_on && !!st.submitted_at && st.submitted_at.slice(0, 10) > e.marks_due_on,
      unlock: st.unlock ?? null,
      unlock_declined: st.unlock_declined ?? '',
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
        absence_reason: m?.is_absent ? (m.absence_reason ?? 'absent') : '',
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
        absence_reason: r.is_absent ? (r.absence_reason ?? 'absent') : undefined,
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

  // ── Mark entry controls (E2, D095) ──

  private moderationLog: DemoModeration[] = [];

  requestUnlock(paperId: string, sectionId: string, reason: string): MarkSheet {
    const cur = this.sheet(paperId, sectionId);
    if (!reason.trim()) throw fail(422, 'validation', 'Say why the sheet needs to change.');
    if (cur.status === 'draft')
      throw fail(409, 'sheet_is_draft', 'This sheet is a draft already; it can be edited.');
    const key = `${paperId}|${sectionId}`;
    this.sheetState.set(key, {
      ...this.sheetState.get(key)!,
      unlock: {
        requested_at: new Date().toISOString(),
        requested_by_name: 'Sana Malik',
        reason: reason.trim(),
      },
      unlock_declined: '',
    });
    return this.sheet(paperId, sectionId);
  }

  declineUnlock(paperId: string, sectionId: string, note: string): MarkSheet {
    const key = `${paperId}|${sectionId}`;
    const st = this.sheetState.get(key);
    if (!st?.unlock)
      throw fail(409, 'no_unlock_request', "There's no open unlock request on this sheet.");
    this.sheetState.set(key, { ...st, unlock: null, unlock_declined: note.trim() || 'Declined' });
    return this.sheet(paperId, sectionId);
  }

  remind(examId: string): { reminded: number } {
    const e = this.exam(examId);
    if (e.status !== 'ongoing' && e.status !== 'marks_entry')
      throw fail(409, 'marks_closed', "Marks entry isn't open for this exam.");
    const teachers = new Set(
      this.progress(e)
        .filter((s) => s.status === 'draft' && s.teacher_id)
        .map((s) => s.teacher_id),
    );
    return { reminded: teachers.size };
  }

  moderations(paperId: string): Moderation[] {
    return this.moderationLog
      .filter((m) => m.paper_id === paperId)
      .map(({ paper_id: _p, previous: _x, ...m }) => m);
  }

  moderate(paperId: string, input: ModerationInput, apply: boolean): ModerationResult {
    const { e, p } = this.locateAny(paperId);
    if (e.status !== 'ongoing' && e.status !== 'marks_entry')
      throw fail(409, 'marks_closed', 'Marks can only be moderated while the exam accepts marks.');
    const { reason, ...rest } = moderationErrors(
      input,
      p.max_marks,
      p.components,
      p.assessment_mode === 'grade',
    );
    // A preview needs no reason yet.
    const errs = Object.values(apply && reason ? { reason, ...rest } : rest);
    if (errs.length) throw fail(422, 'validation', errs[0]!);
    const part = p.components.find((c) => c.code === input.component);
    const top = part?.max ?? p.max_marks;
    const cap = input.cap ?? top;
    const move = (cur: number) => {
      if (input.only_below != null && cur >= input.only_below) return cur;
      let next =
        input.method === 'add'
          ? Math.round((cur + input.value) * 100) / 100
          : Math.round(cur * input.value * 100) / 100;
      if (next > cur && next > cap) next = Math.max(cap, cur);
      return Math.min(Math.max(next, 0), top);
    };
    const res: ModerationResult = { affected: 0, unchanged: 0, changes: [], moderations: [] };
    const previous: DemoModeration['previous'] = {};
    for (const [key, m] of this.marks) {
      if (!key.startsWith(`${paperId}|`) || m.is_absent || m.is_exempt || m.marks_obtained == null)
        continue;
      if (
        input.section_id &&
        this.students.find((s) => s.enrollment_id === m.enrollment_id)?.section_id !==
          input.section_id
      )
        continue;
      const cur = m.marks_obtained;
      let next = cur;
      let comps = m.component_marks ?? null;
      if (part) {
        const c = comps?.[part.code] ?? 0;
        const nc = move(c);
        if (nc !== c) {
          comps = { ...(comps ?? {}), [part.code]: nc };
          next = Math.round(Object.values(comps).reduce((a, b) => a + b, 0) * 100) / 100;
        }
      } else next = move(cur);
      if (next === cur) {
        res.unchanged++;
        continue;
      }
      res.affected++;
      res.changes.push({ mark_id: key, from: cur, to: next });
      if (apply) {
        previous[key] = { entry: { ...m }, moderated: next };
        this.marks.set(key, {
          ...m,
          marks_obtained: next,
          component_marks: comps,
          version: m.version + 1,
        });
      }
    }
    if (apply) {
      if (!res.affected)
        throw fail(409, 'nothing_to_moderate', 'No marks would change with these settings.');
      this.moderationLog.unshift({
        ...input,
        id: this.id('mod'),
        paper_id: paperId,
        section_name: input.section_id
          ? (sectionsOf(p.class_id).find((s) => s.id === input.section_id)?.name ?? '')
          : '',
        affected: res.affected,
        applied_by_name: 'Sana Malik',
        created_at: new Date().toISOString(),
        undone_at: null,
        previous,
      });
    }
    res.moderations = this.moderations(paperId);
    return res;
  }

  undoModeration(paperId: string): ModerationResult {
    const last = this.moderationLog.find((m) => m.paper_id === paperId && !m.undone_at);
    if (!last) throw fail(409, 'nothing_to_undo', "There's no moderation to undo on this paper.");
    const res: ModerationResult = { affected: 0, unchanged: 0, changes: [], moderations: [] };
    for (const [key, pv] of Object.entries(last.previous)) {
      const cur = this.marks.get(key);
      if (!cur || cur.marks_obtained !== pv.moderated) {
        res.unchanged++;
        continue;
      }
      this.marks.set(key, { ...pv.entry, version: cur.version + 1 });
      res.affected++;
      res.changes.push({
        mark_id: key,
        from: cur.marks_obtained ?? 0,
        to: pv.entry.marks_obtained ?? 0,
      });
    }
    last.undone_at = new Date().toISOString();
    res.moderations = this.moderations(paperId);
    return res;
  }

  /** CSV only in the demo (the live system also reads Excel files). */
  importMarks(paperId: string, sectionId: string, text: string): ImportPreview {
    const sheet = this.sheet(paperId, sectionId);
    if (!sheet.editable) throw fail(409, sheet.edit_block, "This sheet can't be edited.");
    return parseMarkCsv(text, sheet);
  }

  // ── Date sheet checks, seating and invigilation (E3) ──

  private examStudents(e: DemoExam) {
    return e.class_ids.flatMap((cid) => {
      const cname = CLASSES.find((c) => c[0] === cid)![1];
      const secs = sectionsOf(cid);
      return this.studentsOf(cid)
        .map((st) => ({
          ...st,
          class_id: cid,
          class_name: cname,
          section_name: secs.find((x) => x.id === st.section_id)?.name ?? '',
        }))
        .sort(
          (a, b) =>
            a.section_name.localeCompare(b.section_name) ||
            a.roll_no.padStart(12, '0').localeCompare(b.roll_no.padStart(12, '0')),
        );
    });
  }

  dateSheetChecks(id: string): DateSheetCheck[] {
    const e = this.exam(id);
    const out: DateSheetCheck[] = [];
    const byDay = new Map<string, Paper[]>();
    for (const p of e.papers) {
      if (!p.date) continue;
      const k = `${p.class_id}|${p.date}`;
      byDay.set(k, [...(byDay.get(k) ?? []), p]);
    }
    for (const list of byDay.values()) {
      if (list.length < 2) continue;
      const cls = CLASSES.find((c) => c[0] === list[0].class_id)?.[1];
      out.push({
        kind: 'same_day',
        paper_ids: list.map((p) => p.id),
        message: `${cls} sits ${list.length} papers on ${list[0].date} (${list.map((p) => p.subject_name).join(', ')}).`,
      });
    }
    const noTime = e.papers.filter((p) => p.date && !p.start_time);
    if (noTime.length)
      out.push({
        kind: 'no_time',
        paper_ids: noTime.map((p) => p.id),
        message: `${noTime.length} ${noTime.length === 1 ? 'paper has' : 'papers have'} a date but no time.`,
      });
    const noInv = e.papers.filter((p) => p.date && p.start_time && !p.invigilators.length);
    if (noInv.length)
      out.push({
        kind: 'no_invigilator',
        paper_ids: noInv.map((p) => p.id),
        message: `${noInv.length} timed ${noInv.length === 1 ? 'paper has' : 'papers have'} no invigilator.`,
      });
    const students = this.examStudents(e).length;
    if (e.seating_rooms?.length) {
      const total = e.seating_rooms.reduce(
        (n, r) => n + usableSeats(r.rows, r.cols, !!e.seating?.gap).length,
        0,
      );
      if (total < students)
        out.push({
          kind: 'seating_short',
          paper_ids: [],
          message: `The seating rooms hold ${total} but ${students} students sit the exam.`,
        });
    }
    return out;
  }

  notifyDateSheet(id: string): { students: number } {
    const e = this.exam(id);
    if (e.status === 'draft')
      throw fail(409, 'date_sheet_draft', 'Schedule the exam before sending its date sheet.');
    return { students: this.examStudents(e).length };
  }

  seating(id: string): Seating {
    const e = this.exam(id);
    const opts = e.seating ?? { mix: true, gap: false, order: 'roll' };
    const who = new Map(this.examStudents(e).map((s) => [s.enrollment_id, s]));
    const rooms = (e.seating_rooms ?? []).map((r) => {
      const room = ROOMS.find((x) => x[0] === r.room_id)!;
      return {
        room_id: r.room_id,
        name: room[1],
        code: room[2],
        capacity: room[3],
        rows: r.rows,
        cols: r.cols,
        usable: usableSeats(r.rows, r.cols, opts.gap).length,
        seats: (e.seats ?? [])
          .filter((x) => x.room_id === r.room_id && who.has(x.enrollment_id))
          .map((x) => {
            const st = who.get(x.enrollment_id)!;
            return {
              seat_no: x.seat_no,
              row: x.row,
              col: x.col,
              enrollment_id: st.enrollment_id,
              student_id: st.student_id,
              full_name: st.full_name,
              admission_no: st.admission_no,
              roll_no: st.roll_no,
              class_id: st.class_id,
              class_name: st.class_name,
              section_name: st.section_name,
            };
          })
          .sort((a, b) => a.seat_no - b.seat_no),
      };
    });
    return {
      options: opts,
      rooms,
      students: who.size,
      seated: rooms.reduce((n, r) => n + r.seats.length, 0),
      editable: ['draft', 'scheduled', 'ongoing'].includes(e.status),
    };
  }

  private seatingOpen(e: DemoExam): void {
    if (!['draft', 'scheduled', 'ongoing'].includes(e.status))
      throw fail(409, 'seating_closed', 'Seating can only change before marks entry starts.');
  }

  saveSeatingRooms(id: string, rooms: SeatingRoomInput[]): Seating {
    const e = this.exam(id);
    this.seatingOpen(e);
    if (new Set(rooms.map((r) => r.room_id)).size !== rooms.length)
      throw fail(422, 'validation', 'A room is listed twice.');
    if (rooms.some((r) => r.rows < 1 || r.rows > 50 || r.cols < 1 || r.cols > 30))
      throw fail(422, 'validation', 'Rows run from 1 to 50 and seats in a row from 1 to 30.');
    e.seating_rooms = rooms.map((r) => ({ ...r }));
    e.seats = [];
    return this.seating(id);
  }

  generateSeating(id: string, opts: SeatingOptions): Seating {
    const e = this.exam(id);
    this.seatingOpen(e);
    if (!e.seating_rooms?.length)
      throw fail(409, 'no_seating_rooms', 'Add the rooms students sit in first.');
    const students = this.examStudents(e);
    if (!students.length) throw fail(409, 'no_students', 'No students sit this exam yet.');
    const key = (s: (typeof students)[number]) =>
      opts.order === 'name'
        ? s.full_name.toLowerCase()
        : opts.order === 'admission'
          ? s.admission_no.padStart(20, '0')
          : `${s.section_name}|${s.roll_no.padStart(12, '0')}`;
    const ordered = e.class_ids.flatMap((c) =>
      students.filter((s) => s.class_id === c).sort((a, b) => key(a).localeCompare(key(b))),
    );
    const { placed, short } = arrangeSeats(
      e.seating_rooms.map((r) => ({ id: r.room_id, rows: r.rows, cols: r.cols })),
      ordered,
      opts.mix,
      opts.gap,
    );
    if (short)
      throw fail(
        409,
        'seating_short',
        `${ordered.length} students sit the exam but the rooms seat ${ordered.length - short}. Add a room or more rows.`,
      );
    e.seating = { ...opts };
    e.seats = placed.map((p) => ({
      room_id: p.room,
      enrollment_id: p.student.enrollment_id,
      seat_no: p.seat_no,
      row: p.row,
      col: p.col,
    }));
    return this.seating(id);
  }

  clearSeating(id: string): Seating {
    const e = this.exam(id);
    this.seatingOpen(e);
    e.seats = [];
    return this.seating(id);
  }

  /** Timed papers grouped by sitting, with the rooms each uses (seating first, else the paper's room). */
  private sittingsOf(e: DemoExam) {
    const roomName = (id: string) => ROOMS.find((r) => r[0] === id)?.[1] ?? '';
    const classOf = new Map(this.examStudents(e).map((s) => [s.enrollment_id, s.class_id]));
    const classRooms = new Map<string, Map<string, number>>();
    for (const st of e.seats ?? []) {
      const c = classOf.get(st.enrollment_id);
      if (!c) continue;
      const m = classRooms.get(c) ?? new Map<string, number>();
      m.set(st.room_id, (m.get(st.room_id) ?? 0) + 1);
      classRooms.set(c, m);
    }
    const out: {
      date: string;
      start: string;
      end: string;
      papers: Paper[];
      rooms: Map<string, { name: string; students: number; papers: Paper[] }>;
    }[] = [];
    for (const p of e.papers) {
      if (!p.date || !p.start_time) continue;
      let sp = out.find(
        (x) => x.date === p.date && x.start === p.start_time && x.end === p.end_time,
      );
      if (!sp) {
        sp = { date: p.date, start: p.start_time, end: p.end_time, papers: [], rooms: new Map() };
        out.push(sp);
      }
      sp.papers.push(p);
      const add = (room: string, n: number) => {
        const r = sp!.rooms.get(room) ?? { name: roomName(room), students: 0, papers: [] };
        r.students += n;
        r.papers.push(p);
        sp!.rooms.set(room, r);
      };
      const seated = classRooms.get(p.class_id);
      if (seated?.size) for (const [room, n] of seated) add(room, n);
      else if (p.room_id) add(p.room_id, this.studentsOf(p.class_id).length);
    }
    return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  }

  invigilation(id: string): Roster {
    const e = this.exam(id);
    const load = new Map<string, { employee_id: string; full_name: string; duties: number }>();
    const sittings = this.sittingsOf(e).map((sp) => ({
      date: sp.date,
      start: sp.start,
      end: sp.end,
      papers: sp.papers.map(
        (p) => `${CLASSES.find((c) => c[0] === p.class_id)?.[1]} ${p.subject_name}`,
      ),
      rooms: [...sp.rooms].map(([room, r]) => {
        const staff = new Map<string, string>();
        for (const p of r.papers)
          for (const v of p.invigilators)
            if ((v.room_id ?? p.room_id) === room) staff.set(v.employee_id, v.full_name);
        for (const [sid, name] of staff) {
          const l = load.get(sid) ?? { employee_id: sid, full_name: name, duties: 0 };
          l.duties++;
          load.set(sid, l);
        }
        return {
          room_id: room,
          room_name: r.name,
          students: r.students,
          staff: [...staff].map(([sid, name]) => ({ id: sid, name })),
        };
      }),
    }));
    return {
      sittings,
      load: [...load.values()].sort(
        (a, b) => b.duties - a.duties || a.full_name.localeCompare(b.full_name),
      ),
    };
  }

  autoInvigilate(id: string, staffIds: string[], perRoom: number): Roster {
    const e = this.exam(id);
    if (perRoom < 1 || perRoom > 3)
      throw fail(422, 'validation', 'Put one to three invigilators in a room.');
    if (!staffIds.length) throw fail(422, 'validation', 'Pick the staff who can invigilate.');
    const plans = this.sittingsOf(e);
    if (!plans.length)
      throw fail(
        409,
        'no_timed_papers',
        'Give papers a date and time before planning invigilation.',
      );
    const pool = STAFF.filter((s) => staffIds.includes(s[0])).map((s) => ({
      id: s[0],
      name: s[1],
    }));
    const duties = new Map<string, number>();
    let short = 0;
    for (const p of e.papers) p.invigilators = [];
    for (const sp of plans) {
      const used = new Set<string>();
      for (const [room, r] of sp.rooms) {
        for (let n = 0; n < perRoom; n++) {
          const best = pool
            .filter((c) => !used.has(c.id))
            .sort(
              (a, b) =>
                (duties.get(a.id) ?? 0) - (duties.get(b.id) ?? 0) || a.name.localeCompare(b.name),
            )[0];
          if (!best) {
            short++;
            break;
          }
          used.add(best.id);
          duties.set(best.id, (duties.get(best.id) ?? 0) + 1);
          for (const p of r.papers)
            if (!p.invigilators.some((v) => v.employee_id === best.id))
              p.invigilators.push({ employee_id: best.id, full_name: best.name, room_id: room });
        }
      }
    }
    return { ...this.invigilation(id), short };
  }

  private locateAny(paperId: string): { e: DemoExam; p: Paper } {
    for (const e of this.exams) {
      const p = e.papers.find((x) => x.id === paperId);
      if (p) return { e, p };
    }
    throw fail(404, 'not_found', 'Paper not found.');
  }

  // ── Results (2.4, D036/D037) ──

  private static actionsFor(status: string, aggregation: boolean): ResultAction[] {
    switch (status) {
      case 'marks_entry':
        return aggregation ? [] : ['compute'];
      case 'draft':
        return aggregation ? ['compute'] : [];
      case 'computed':
        return aggregation ? ['compute', 'publish'] : ['compute', 'publish', 'reopen'];
      case 'published':
        return ['unpublish', 'lock'];
      default:
        return [];
    }
  }

  private className(id: string): string {
    return CLASSES.find((c) => c[0] === id)?.[1] ?? '';
  }

  private sectionName(id: string | null): string {
    for (const [cid] of CLASSES) {
      const s = sectionsOf(cid).find((x) => x.id === id);
      if (s) return s.name;
    }
    return '';
  }

  private studentsOf(classId: string): DemoStudent[] {
    const secs = sectionsOf(classId).map((s) => s.id);
    return this.students.filter((s) => secs.includes(s.section_id));
  }

  private attendanceOf(enrollment: string): number {
    const n = Number(enrollment.slice(4));
    return 82 + ((n * 37) % 18) + ((n * 13) % 10) / 10;
  }

  /** Turns computed rows into stored results, keeping ids and remarks of earlier runs. */
  private store(source: string, calc: ReturnType<typeof computeResults>): void {
    const prev = new Map((this.results.get(source) ?? []).map((r) => [r.enrollment_id, r]));
    this.results.set(
      source,
      calc.map((c): StudentResult => {
        const st = this.students.find((x) => x.enrollment_id === c.enrollment_id)!;
        const old = prev.get(c.enrollment_id);
        return {
          ...c,
          id: old?.id ?? this.id('res'),
          student_id: st.student_id,
          full_name: st.full_name,
          admission_no: st.admission_no,
          roll_no: st.roll_no,
          class_name: this.className(c.class_id),
          section_name: this.sectionName(c.section_id),
          subjects: c.subjects.map((sj) => ({
            ...sj,
            subject_code: SUBJECTS.find((x) => x[0] === sj.subject_id)?.[2] ?? '',
          })),
          attendance_percent: this.attendanceOf(c.enrollment_id),
          teacher_remarks: old?.teacher_remarks ?? '',
          principal_remarks: old?.principal_remarks ?? '',
          published_at: null,
        };
      }),
    );
    this.resultState.set(source, { computed_at: new Date().toISOString(), published_at: null });
  }

  private sheetOf(
    source: 'exam' | 'aggregation',
    id: string,
    name: string,
    status: string,
    classIds: string[],
    classId?: string,
    sectionId?: string,
  ): ResultSheet {
    const st = this.resultState.get(id);
    const all = this.results.get(id) ?? [];
    const results = all
      .filter(
        (r) => (!classId || r.class_id === classId) && (!sectionId || r.section_id === sectionId),
      )
      .sort(
        (a, b) =>
          a.class_name.localeCompare(b.class_name) ||
          a.section_name.localeCompare(b.section_name) ||
          Number(a.roll_no) - Number(b.roll_no),
      );
    const done = ['computed', 'published', 'locked'].includes(status);
    return {
      source,
      id,
      name,
      status,
      computed_at: st?.computed_at ?? null,
      published_at: st?.published_at ?? null,
      stale: !!st?.computed_at && !done,
      actions: ExamsDemoBackend.actionsFor(status, source === 'aggregation'),
      classes: classIds.map((c) => ({ id: c, name: this.className(c) })),
      sections: classIds.flatMap((c) => sectionsOf(c).map((s) => ({ ...s, class_id: c }))),
      ...resultStats(results),
      results,
      report_issue_date: this.issueDates.get(id) ?? null,
      recheck: source === 'exam' && this.rc ? this.rc.window(id) : null,
    };
  }

  private bands(scaleId: string) {
    const s = this.scales.find((x) => x.id === scaleId) ?? this.scales[0];
    return { bands: s.bands, gpa: s.type === 'gpa' };
  }

  analysis(id: string, f: AnalysisFilter = {}): Analysis {
    const e = this.exam(id);
    const sheet = this.examResults(id, f.class_id, f.section_id);
    const all = this.examResults(id);
    const base = analyzeDemo(
      sheet.results,
      gradeOrder(this.bands(e.grading_scale_id).bands),
      (_sec, subj) => this.teacherOf(subj),
      f.weak_below ?? 40,
    );
    const options = this.exams
      .filter(
        (x) =>
          x.id !== id &&
          ['computed', 'published', 'locked'].includes(x.status) &&
          this.results.has(x.id),
      )
      .map((x) => ({ id: x.id, name: x.name, year_name: YEAR_NAME }));
    let compare: Analysis['compare'] = null;
    if (f.compare_exam_id) {
      const o = options.find((x) => x.id === f.compare_exam_id);
      if (!o) throw fail(404, 'not_found', 'Exam to compare with not found.');
      const prev = this.examResults(o.id, f.class_id).results;
      compare = {
        exam_id: o.id,
        name: o.name,
        year_name: o.year_name,
        ...compareDemo(sheet.results, prev, !!f.section_id),
      };
    }
    return {
      exam_id: e.id,
      name: e.name,
      status: e.status,
      classes: all.classes,
      section_list: all.sections,
      ...base,
      compare,
      compare_options: options,
    };
  }

  examResults(id: string, classId?: string, sectionId?: string): ResultSheet {
    const e = this.exam(id);
    return this.sheetOf('exam', e.id, e.name, e.status, e.class_ids, classId, sectionId);
  }

  computeExam(id: string): ResultSheet {
    const e = this.exam(id);
    if (e.status === 'locked') throw fail(409, 'results_locked', 'These results are locked.');
    if (e.status !== 'marks_entry' && e.status !== 'computed')
      throw fail(409, 'not_computable', 'Results can be computed once the exam is in marks entry.');
    let pending = 0;
    for (const p of e.papers)
      for (const sec of sectionsOf(p.class_id))
        if (
          this.roster(p, sec.id).length &&
          this.sheetState.get(`${p.id}|${sec.id}`)?.status !== 'approved'
        )
          pending++;
    if (pending)
      throw fail(
        409,
        'sheets_pending',
        `${pending} mark sheet${pending === 1 ? ' isn’t' : 's aren’t'} approved yet.`,
      );
    if (e.cands) return this.computeReexam(e);
    const students: CalcStudent[] = e.class_ids.flatMap((cid) =>
      this.studentsOf(cid).map((st) => ({
        enrollment_id: st.enrollment_id,
        class_id: cid,
        section_id: st.section_id,
        subjects: e.papers
          .filter((p) => p.class_id === cid)
          .map((p): CalcSubject => {
            const m = this.marks.get(`${p.id}|${st.enrollment_id}`);
            const total = m ? entryTotal({ paper: p } as Pick<MarkSheet, 'paper'>, m) : null;
            return {
              subject_id: p.subject_id,
              subject_name: p.subject_name,
              mode: p.assessment_mode,
              status: !m
                ? 'missing'
                : m.is_exempt
                  ? 'exempt'
                  : m.is_absent
                    ? 'absent'
                    : p.assessment_mode === 'grade'
                      ? m.grade
                        ? 'sat'
                        : 'missing'
                      : total == null
                        ? 'missing'
                        : 'sat',
              obtained: total ?? 0,
              max: p.max_marks,
              pass: p.pass_marks,
              grade: m?.grade ?? '',
            };
          }),
      })),
    );
    const { bands, gpa } = this.bands(e.grading_scale_id);
    this.store(e.id, computeResults(students, bands, gpa, 2));
    e.status = 'computed';
    e.updated_at = new Date().toISOString();
    return this.examResults(id);
  }

  private nextState(status: string, action: ResultAction, aggregation: boolean): string {
    if (
      action === 'compute' ||
      !ExamsDemoBackend.actionsFor(status, aggregation).includes(action)
    ) {
      if (status === 'locked') throw fail(409, 'results_locked', 'These results are locked.');
      throw fail(
        409,
        'invalid_transition',
        `Results that are ${status.replace('_', ' ')} can’t be changed that way.`,
      );
    }
    return { publish: 'published', unpublish: 'computed', lock: 'locked', reopen: 'marks_entry' }[
      action
    ];
  }

  private applyPublish(source: string, to: string): void {
    const st = this.resultState.get(source)!;
    if (to === 'published') st.published_at = new Date().toISOString();
    if (to === 'computed' || to === 'marks_entry') st.published_at = null;
    for (const r of this.results.get(source) ?? []) r.published_at = st.published_at;
  }

  examAction(id: string, action: ResultAction): ResultSheet {
    const e = this.exam(id);
    const to = this.nextState(e.status, action, false);
    e.status = to as ExamStatus;
    e.updated_at = new Date().toISOString();
    this.applyPublish(e.id, to);
    return this.examResults(id);
  }

  private findResult(id: string): { source: string; status: string; r: StudentResult } {
    for (const [source, list] of this.results) {
      const r = list.find((x) => x.id === id);
      if (r) {
        const status =
          this.exams.find((e) => e.id === source)?.status ??
          this.aggs.find((a) => a.id === source)!.status;
        return { source, status, r };
      }
    }
    throw fail(404, 'not_found', 'Result not found.');
  }

  result(id: string): StudentResult {
    return this.findResult(id).r;
  }

  setRemarks(id: string, input: RemarksInput): StudentResult {
    const { status, r } = this.findResult(id);
    if (status === 'locked') throw fail(409, 'results_locked', 'These results are locked.');
    for (const k of ['teacher_remarks', 'principal_remarks'] as const) {
      const v = input[k];
      if (v == null) continue;
      if (v.length > 1000) throw fail(422, 'validation', 'Remarks can be at most 1000 characters.');
      r[k] = v.trim();
    }
    return r;
  }

  // ── Aggregations ──

  aggregations(branchId: string, yearId: string): AggregationList {
    this.scope(branchId, yearId);
    return {
      items: this.aggs,
      exams: this.exams.map((e) => ({
        id: e.id,
        name: e.name,
        status: e.status,
        default_weight:
          this.types.find((t) => t.id === e.assessment_type_id)?.default_weight ?? null,
        class_ids: e.class_ids,
      })),
    };
  }

  private aggregation(id: string): Aggregation {
    const a = this.aggs.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Combined result not found.');
    return a;
  }

  saveAggregation(id: string | null, input: AggregationInput): Aggregation {
    const errs = aggregationErrors(input, this.aggregations(BRANCH, YEAR).exams);
    if (errs.length) throw fail(422, 'validation', errs[0]);
    const name = input.name.trim();
    if (this.aggs.some((a) => a.id !== id && a.name.toLowerCase() === name.toLowerCase()))
      throw fail(409, 'name_taken', 'That name is already in use.');
    const scale =
      this.scales.find((s) => s.id === input.grading_scale_id) ??
      this.scales.find((s) => s.is_default)!;
    const fields = {
      name,
      class_ids: [...input.class_ids],
      components: input.components.map((c) => ({ ...c })),
      grading_scale_id: scale.id,
      grading_scale_name: scale.name,
      kind: input.kind ?? 'other',
      updated_at: new Date().toISOString(),
    };
    if (!id) {
      const a: Aggregation = {
        id: this.id('agg'),
        ...fields,
        status: 'draft',
        computed_at: null,
        published_at: null,
      };
      this.aggs.unshift(a);
      return a;
    }
    const a = this.aggregation(id);
    if (a.status === 'published' || a.status === 'locked')
      throw fail(409, 'aggregation_published', 'Unpublish the result before changing it.');
    Object.assign(a, fields, { status: 'draft' });
    return a;
  }

  deleteAggregation(id: string): void {
    const a = this.aggregation(id);
    if (a.status === 'published' || a.status === 'locked')
      throw fail(409, 'aggregation_published', 'Unpublish the result before changing it.');
    this.aggs = this.aggs.filter((x) => x.id !== id);
    this.results.delete(id);
    this.resultState.delete(id);
  }

  aggregationResults(id: string, classId?: string, sectionId?: string): ResultSheet {
    const a = this.aggregation(id);
    return this.sheetOf('aggregation', a.id, a.name, a.status, a.class_ids, classId, sectionId);
  }

  computeAggregation(id: string): ResultSheet {
    const a = this.aggregation(id);
    if (!ExamsDemoBackend.actionsFor(a.status, true).includes('compute')) {
      if (a.status === 'locked') throw fail(409, 'results_locked', 'These results are locked.');
      throw fail(409, 'aggregation_published', 'Unpublish the result before changing it.');
    }
    const comps = a.components.map((c) => {
      const e = this.exams.find((x) => x.id === c.exam_id);
      if (!e)
        throw fail(
          409,
          'component_missing',
          'An exam in this result was deleted; edit the result.',
        );
      if (!['computed', 'published', 'locked'].includes(e.status))
        throw fail(409, 'component_not_computed', `Compute the results of ${e.name} first.`);
      return {
        ...c,
        e,
        byEnr: new Map((this.results.get(e.id) ?? []).map((r) => [r.enrollment_id, r])),
      };
    });
    const students: CalcStudent[] = [];
    for (const cid of a.class_ids) {
      const sat = comps.filter((c) => c.e.class_ids.includes(cid));
      for (const st of this.studentsOf(cid)) {
        const rs = sat.map((c) => c.byEnr.get(st.enrollment_id));
        const withheld = rs.some((r) => !r || r.result === 'withheld');
        const subjects: CalcSubject[] = SUBJECTS.flatMap(([sid, sname, , mode]): CalcSubject[] => {
          const parts = sat
            .map((c, i) => ({ w: c.weight, sj: rs[i]?.subjects.find((x) => x.subject_id === sid) }))
            .filter((x) => x.sj);
          if (!parts.length) return [];
          if (mode === 'grade') {
            const last = parts[parts.length - 1].sj!;
            return [
              {
                subject_id: sid,
                subject_name: sname,
                mode,
                status: last.status,
                obtained: 0,
                max: 0,
                pass: 0,
                grade: last.grade,
              },
            ];
          }
          const counted = parts.filter((x) => x.sj!.status === 'sat' || x.sj!.status === 'absent');
          if (!counted.length)
            return [
              {
                subject_id: sid,
                subject_name: sname,
                mode,
                status: parts.some((x) => x.sj!.status === 'missing') ? 'missing' : 'exempt',
                obtained: 0,
                max: 100,
                pass: 0,
                grade: '',
              },
            ];
          const ws = counted.map((x) => x.w);
          const pct = weighted(
            counted.map((x) => x.sj!.percentage ?? 0),
            ws,
          );
          const pass = weighted(
            counted.map((x) => (100 * (x.sj!.pass_marks ?? 0)) / (x.sj!.max || 1)),
            ws,
          );
          const absentAll = counted.every((x) => x.sj!.status === 'absent');
          return [
            {
              subject_id: sid,
              subject_name: sname,
              mode,
              status: absentAll ? 'absent' : 'sat',
              obtained: pct,
              max: 100,
              pass,
              grade: '',
            },
          ];
        });
        students.push({
          enrollment_id: st.enrollment_id,
          class_id: cid,
          section_id: st.section_id,
          subjects,
          withheld,
          overall: withheld
            ? 0
            : weighted(
                rs.map((r) => r!.percentage),
                sat.map((c) => c.weight),
              ),
        });
      }
    }
    const { bands, gpa } = this.bands(a.grading_scale_id);
    this.store(a.id, computeResults(students, bands, gpa, 0));
    a.status = 'computed';
    a.computed_at = this.resultState.get(a.id)!.computed_at;
    a.published_at = null;
    return this.aggregationResults(id);
  }

  // ── Cumulative results and transcripts (E10) ──

  private publishedSources(): DemoSource[] {
    const out: DemoSource[] = [];
    for (const e of this.exams) {
      if (e.status !== 'published' && e.status !== 'locked') continue;
      out.push({
        id: e.id,
        title: e.name,
        kind: 'exam',
        sort: e.start_date ?? '',
        results: this.results.get(e.id) ?? [],
      });
    }
    for (const a of this.aggs) {
      if (a.status !== 'published' && a.status !== 'locked') continue;
      out.push({
        id: a.id,
        title: a.name,
        kind: a.kind ?? 'other',
        sort: a.published_at ?? '',
        results: this.results.get(a.id) ?? [],
      });
    }
    return out;
  }

  private pupil(st: DemoStudent): DemoPupil {
    const cls = CLASSES.find(([cid]) => sectionsOf(cid).some((x) => x.id === st.section_id));
    return {
      student_id: st.student_id,
      full_name: st.full_name,
      admission_no: st.admission_no,
      roll_no: st.roll_no,
      class_name: cls?.[1] ?? '',
      section_name: this.sectionName(st.section_id),
    };
  }

  transcript(studentId: string): Transcript {
    const st = this.students.find((x) => x.student_id === studentId);
    if (!st) throw fail(404, 'not_found', 'Student not found.');
    return demoTranscript(
      'Demo School',
      this.pupil(st),
      { id: YEAR, name: YEAR_NAME },
      this.publishedSources(),
      new Date().toISOString().slice(0, 10),
    );
  }

  cumulative(sectionId: string): CumulativeList {
    const cls = CLASSES.find(([cid]) => sectionsOf(cid).some((x) => x.id === sectionId));
    if (!cls) throw fail(404, 'not_found', 'Section not found.');
    const sources = this.publishedSources();
    const today = new Date().toISOString().slice(0, 10);
    const ts = this.students
      .filter((x) => x.section_id === sectionId)
      .map((st) =>
        demoTranscript(
          'Demo School',
          this.pupil(st),
          { id: YEAR, name: YEAR_NAME },
          sources,
          today,
        ),
      );
    return demoCumulative(
      {
        id: sectionId,
        name: this.sectionName(sectionId),
        class_name: cls[1],
        year_name: YEAR_NAME,
      },
      ts,
    );
  }

  setAggregationKind(id: string, kind: AggKind): Aggregation {
    if (!AGG_KINDS.includes(kind)) throw fail(422, 'validation', 'Pick term, year or other.');
    const a = this.aggregation(id);
    a.kind = kind;
    a.updated_at = new Date().toISOString();
    return a;
  }

  aggregationAction(id: string, action: ResultAction): ResultSheet {
    const a = this.aggregation(id);
    a.status = this.nextState(a.status, action, true) as Aggregation['status'];
    this.applyPublish(a.id, a.status);
    a.published_at = this.resultState.get(a.id)!.published_at;
    return this.aggregationResults(id);
  }

  // ── Co-scholastic grades & report cards ──

  private static readonly CO_AREAS = [
    'Discipline',
    'Punctuality',
    'Neatness',
    'Sports',
    'Communication',
  ];
  private static readonly CO_GRADES = ['A', 'B', 'C', 'D'];

  coScholastic(sectionId: string, termId: string | null): CoSheet {
    const cid = CLASSES.find(([c]) => sectionsOf(c).some((s) => s.id === sectionId))?.[0];
    if (!cid) throw fail(404, 'not_found', 'Section not found.');
    return {
      section_id: sectionId,
      section_name: this.sectionName(sectionId),
      class_name: this.className(cid),
      term_id: termId,
      areas: ExamsDemoBackend.CO_AREAS,
      grades: ExamsDemoBackend.CO_GRADES,
      editable: true,
      students: this.students
        .filter((s) => s.section_id === sectionId)
        .map((s) => ({
          enrollment_id: s.enrollment_id,
          full_name: s.full_name,
          admission_no: s.admission_no,
          roll_no: s.roll_no,
          grades: { ...(this.coGrades.get(`${s.enrollment_id}|${termId ?? ''}`) ?? {}) },
        })),
    };
  }

  saveCoScholastic(sectionId: string, termId: string | null, records: CoRecord[]): CoSheet {
    const sheet = this.coScholastic(sectionId, termId);
    for (const rec of records) {
      if (!sheet.students.some((s) => s.enrollment_id === rec.enrollment_id))
        throw fail(422, 'validation', 'A student isn’t in this section.');
      const key = `${rec.enrollment_id}|${termId ?? ''}`;
      const cur = { ...(this.coGrades.get(key) ?? {}) };
      for (const [area, g] of Object.entries(rec.grades)) {
        if (!sheet.areas.includes(area)) throw fail(422, 'validation', `Unknown area “${area}”.`);
        if (!g) delete cur[area];
        else if (!sheet.grades.includes(g)) throw fail(422, 'validation', `Unknown grade “${g}”.`);
        else cur[area] = g;
      }
      this.coGrades.set(key, cur);
    }
    return this.coScholastic(sectionId, termId);
  }

  reportCard(resultId: string): ReportCard {
    const { source, r } = this.findResult(resultId);
    const exam = this.exams.find((e) => e.id === source);
    const agg = this.aggs.find((a) => a.id === source);
    const columns = (agg?.components ?? []).map((c) => ({
      exam_id: c.exam_id,
      name: this.exams.find((e) => e.id === c.exam_id)?.name ?? '',
      weight: c.weight,
    }));
    const component_scores: Record<string, (number | null)[]> = {};
    for (const sj of r.subjects) {
      component_scores[sj.subject_id] = columns.map((col) => {
        const cr = this.results.get(col.exam_id)?.find((x) => x.enrollment_id === r.enrollment_id);
        return cr?.subjects.find((x) => x.subject_id === sj.subject_id)?.percentage ?? null;
      });
    }
    const co = this.coGrades.get(`${r.enrollment_id}|`) ?? {};
    return {
      school: {
        name: 'Greenfield Grammar School',
        motto: 'Learn · Lead · Serve',
        affiliation: 'Affiliated with the Federal Board',
        branch: 'Main campus',
        address: '12 Canal Road, Lahore',
        phone: '042-1234567',
        email: 'office@greenfield.example',
        principal_name: 'Shazia Hameed',
      },
      title: exam?.name ?? agg!.name,
      academic_year_name: YEAR_NAME,
      term_name: '',
      published: !!r.published_at,
      dob: null,
      guardian_name: '',
      class_teacher_name: STAFF[Number(r.enrollment_id.slice(4)) % STAFF.length][1],
      result: r,
      columns,
      component_scores,
      co_scholastic: ExamsDemoBackend.CO_AREAS.filter((a) => co[a]).map((a) => ({
        area: a,
        grade: co[a],
      })),
      achievements: [],
      layout: this.layoutFor(),
      issued_on: this.issueDates.get(source) ?? r.published_at?.slice(0, 10) ?? null,
      grade_key: sortBands(
        this.bands(exam?.grading_scale_id ?? agg?.grading_scale_id ?? '').bands,
      ).map((b) => ({
        grade: b.grade,
        min_percent: b.min_percent,
        max_percent: b.max_percent,
        remark: b.remark,
      })),
    };
  }

  promotion(aggId: string): PromotionSuggestion[] {
    const a = this.aggregation(aggId);
    if (a.status === 'draft' || !a.computed_at)
      throw fail(409, 'not_computed', 'Compute this result first.');
    return (this.results.get(a.id) ?? []).map((r) => {
      const idx = CLASSES.findIndex((c) => c[0] === r.class_id);
      const next = CLASSES[idx + 1];
      let suggestion: Suggestion;
      let reason: string;
      if (r.result === 'pass') {
        suggestion = next ? 'promote' : 'graduate';
        reason = next ? `Passed with ${r.percentage}%.` : 'Passed the final class.';
      } else if (r.result === 'fail') {
        suggestion = 'detain';
        reason = `Below pass in ${r.failed_subjects} subject${r.failed_subjects === 1 ? '' : 's'}.`;
      } else {
        suggestion = 'review';
        reason =
          r.result === 'withheld'
            ? 'Result withheld — marks are missing.'
            : 'Compartment — re-exam due.';
      }
      return {
        enrollment_id: r.enrollment_id,
        student_id: r.student_id,
        full_name: r.full_name,
        admission_no: r.admission_no,
        roll_no: r.roll_no,
        class_id: r.class_id,
        class_name: r.class_name,
        section_name: r.section_name,
        result: r.result,
        percentage: r.percentage,
        class_rank: r.class_rank,
        suggestion,
        reason,
        next_class_id: suggestion === 'promote' ? next[0] : null,
        next_class_name: suggestion === 'promote' ? next[1] : '',
      };
    });
  }

  // ── Admit cards (E4) ──

  /** Every seventh student owes fees in the demo, so holds show up. */
  private overdueOf(index: number): number {
    return index % 7 === 3 ? 450000 + (index % 3) * 125000 : 0;
  }

  // ── Re-exams (E5) ──

  private reexam(id: string): DemoExam & { cands: NonNullable<DemoExam['cands']> } {
    const e = this.exam(id);
    if (!e.cands) throw fail(409, 'not_reexam', 'This exam isn’t a re-exam.');
    return e as DemoExam & { cands: NonNullable<DemoExam['cands']> };
  }

  candidates(id: string): CandidateList {
    const e = this.reexam(id);
    const parent = this.exam(e.parent_exam_id!);
    const kind = e.kind as ExamKind;
    const students: PoolStudent[] = [];
    let compartment = 0;
    for (const r of this.results.get(parent.id) ?? []) {
      if (!e.class_ids.includes(r.class_id)) continue;
      if (r.result === 'compartment') compartment++;
      const c = e.cands[r.enrollment_id];
      if (kind === 'supplementary' && r.result !== 'compartment' && !c) continue;
      const marked = r.subjects.filter((x) => x.mode === 'marks');
      students.push({
        enrollment_id: r.enrollment_id,
        full_name: r.full_name,
        admission_no: r.admission_no,
        roll_no: r.roll_no,
        class_id: r.class_id,
        class_name: r.class_name,
        section_name: r.section_name,
        result: r.result as PoolStudent['result'],
        percentage: r.percentage,
        failed_subjects: marked
          .filter((x) => !x.is_pass)
          .map((x) => ({ id: x.subject_id, name: x.subject_name })),
        subjects: marked.map((x) => ({ id: x.subject_id, name: x.subject_name })),
        chosen: c ? [...c.subjects] : [],
        source: c?.source ?? '',
      });
    }
    return {
      kind,
      parent_exam_id: parent.id,
      parent_name: parent.name,
      editable: e.status === 'draft' || e.status === 'scheduled',
      candidates: Object.keys(e.cands).length,
      compartment,
      students,
    };
  }

  saveCandidates(id: string, input: CandidateInput[]): CandidateList {
    const e = this.reexam(id);
    if (e.status !== 'draft' && e.status !== 'scheduled')
      throw fail(
        409,
        'candidates_closed',
        'Candidates can only change while the exam is a draft or scheduled.',
      );
    const pool = new Map(this.candidates(id).students.map((s) => [s.enrollment_id, s]));
    const all = new Map(
      (this.results.get(e.parent_exam_id!) ?? []).map((r) => [r.enrollment_id, r]),
    );
    const next: NonNullable<DemoExam['cands']> = {};
    for (const c of input) {
      const s = pool.get(c.enrollment_id);
      if (!s) {
        const r = all.get(c.enrollment_id);
        throw fail(
          422,
          'validation',
          r && e.kind === 'supplementary'
            ? `${r.full_name}: only students with a compartment result sit a supplementary exam.`
            : 'A student has no result in the earlier exam.',
        );
      }
      const allowed = (e.kind === 'supplementary' ? s.failed_subjects : s.subjects).map(
        (x) => x.id,
      );
      if (!c.subject_ids.length || c.subject_ids.some((x) => !allowed.includes(x)))
        throw fail(
          422,
          'validation',
          `${s.full_name}: pick subjects from the earlier exam${e.kind === 'supplementary' ? ' the student failed' : ''}.`,
        );
      const sameAsFailed =
        e.kind === 'supplementary' &&
        s.result === 'compartment' &&
        [...c.subject_ids].sort().join() ===
          s.failed_subjects
            .map((x) => x.id)
            .sort()
            .join();
      next[c.enrollment_id] = {
        subjects: [...new Set(c.subject_ids)],
        source: e.cands[c.enrollment_id]?.source ?? (sameAsFailed ? 'compartment' : 'manual'),
      };
    }
    e.cands = next;
    this.ensureReexamPapers(e);
    e.updated_at = new Date().toISOString();
    return this.candidates(id);
  }

  candidatesFromParent(id: string): CandidateList {
    const e = this.reexam(id);
    if (e.kind !== 'supplementary')
      throw fail(
        409,
        'not_supplementary',
        'Only a supplementary exam takes the compartment students.',
      );
    const list = this.candidates(id).students;
    const input: CandidateInput[] = list
      .filter((s) => e.cands[s.enrollment_id]?.source === 'manual')
      .map((s) => ({ enrollment_id: s.enrollment_id, subject_ids: s.chosen }));
    for (const s of list)
      if (
        s.result === 'compartment' &&
        s.failed_subjects.length &&
        e.cands[s.enrollment_id]?.source !== 'manual'
      )
        input.push({
          enrollment_id: s.enrollment_id,
          subject_ids: s.failed_subjects.map((x) => x.id),
        });
    const out = this.saveCandidates(id, input);
    for (const c of input)
      if (
        e.cands[c.enrollment_id] &&
        !list.find((s) => s.enrollment_id === c.enrollment_id && s.source === 'manual')
      )
        e.cands[c.enrollment_id].source = 'compartment';
    return { ...out, students: this.candidates(id).students };
  }

  /** Adds a paper (the parent's marks, no date) for every class × subject a candidate sits. */
  private ensureReexamPapers(e: DemoExam): void {
    const parent = this.exam(e.parent_exam_id!);
    const need = new Set<string>();
    for (const [enr, c] of Object.entries(e.cands ?? {})) {
      const cls = this.students.find((s) => s.enrollment_id === enr);
      const cid = CLASSES.find((k) => sectionsOf(k[0]).some((x) => x.id === cls?.section_id))?.[0];
      if (cid) for (const sj of c.subjects) need.add(`${cid}|${sj}`);
    }
    for (const k of need) {
      const [cid, sj] = k.split('|');
      if (e.papers.some((p) => p.class_id === cid && p.subject_id === sj)) continue;
      const pp = parent.papers.find((p) => p.class_id === cid && p.subject_id === sj);
      if (pp)
        e.papers.push({
          ...pp,
          id: this.id('paper'),
          date: null,
          start_time: '',
          end_time: '',
          room_id: null,
          room_name: '',
          invigilators: [],
          has_marks: false,
        });
    }
  }

  /** A re-exam result starts from the parent's marks; only candidates get one. */
  private computeReexam(e: DemoExam): ResultSheet {
    const parentRes = new Map(
      (this.results.get(e.parent_exam_id!) ?? []).map((r) => [r.enrollment_id, r]),
    );
    const students: CalcStudent[] = [];
    for (const [enr, c] of Object.entries(e.cands ?? {})) {
      const pr = parentRes.get(enr);
      if (!pr) continue;
      students.push({
        enrollment_id: enr,
        class_id: pr.class_id,
        section_id: pr.section_id,
        subjects: pr.subjects.map((x): CalcSubject => {
          const base: CalcSubject = {
            subject_id: x.subject_id,
            subject_name: x.subject_name,
            mode: x.mode,
            status: x.status,
            obtained: (x.obtained ?? 0) - (x.grace ?? 0),
            max: x.max ?? 0,
            pass: x.pass_marks ?? 0,
            grade: x.grade,
          };
          if (!c.subjects.includes(x.subject_id)) return base;
          const p = e.papers.find(
            (q) => q.class_id === pr.class_id && q.subject_id === x.subject_id,
          );
          const m = p && this.marks.get(`${p.id}|${enr}`);
          if (!p || !m || m.is_exempt) return base;
          const got = m.is_absent
            ? 0
            : (entryTotal({ paper: p } as Pick<MarkSheet, 'paper'>, m) ?? 0);
          const mine: CalcSubject = {
            ...base,
            status: m.is_absent ? 'absent' : 'sat',
            obtained: got,
            max: p.max_marks,
            pass: p.pass_marks,
          };
          if (e.kind === 'supplementary') return mine;
          const pct = (s: CalcSubject) => (s.max ? s.obtained / s.max : 0);
          return pct(mine) > pct(base) ? mine : base;
        }),
      });
    }
    const { bands, gpa } = this.bands(e.grading_scale_id);
    this.store(e.id, computeResults(students, bands, gpa, 0));
    e.status = 'computed';
    e.updated_at = new Date().toISOString();
    return this.examResults(e.id);
  }

  admitCards(id: string, filter: AdmitFilter = {}): AdmitCards {
    const e = this.exam(id);
    const seats = new Map((e.seats ?? []).map((x) => [x.enrollment_id, x]));
    const released = e.admit_released ?? {};
    const students = this.examStudents(e)
      .map((st, i) => {
        const seat = seats.get(st.enrollment_id);
        const overdue = e.block_defaulters ? this.overdueOf(i) : 0;
        const rel = st.enrollment_id in released;
        return {
          enrollment_id: st.enrollment_id,
          student_id: st.student_id,
          full_name: st.full_name,
          admission_no: st.admission_no,
          roll_no: st.roll_no,
          class_id: st.class_id,
          class_name: st.class_name,
          section_id: st.section_id,
          section_name: st.section_name,
          seat_no: seat?.seat_no ?? 0,
          seat_room: seat ? (ROOMS.find((r) => r[0] === seat.room_id)?.[1] ?? '') : '',
          has_photo: i % 5 !== 4,
          overdue_minor: overdue,
          held: e.block_defaulters && overdue > 0 && !rel,
          released: rel,
          released_reason: released[st.enrollment_id] ?? '',
        };
      })
      .filter(
        (s) =>
          (!filter.class_id || s.class_id === filter.class_id) &&
          (!filter.section_id || s.section_id === filter.section_id),
      );
    return {
      instructions: e.admit_instructions ?? '',
      block_defaulters: e.block_defaulters,
      ready: e.status !== 'draft',
      editable: e.status !== 'locked',
      held: students.filter((s) => s.held).length,
      students,
    };
  }

  setAdmitInstructions(id: string, text: string): AdmitCards {
    const e = this.exam(id);
    text = text.replace(/\r\n/g, '\n').trim();
    if (text.length > 2000)
      throw fail(422, 'validation_failed', 'Keep the instructions under 2000 characters.');
    e.admit_instructions = text;
    return this.admitCards(id);
  }

  releaseAdmit(id: string, ids: string[], release: boolean, reason: string): { changed: number } {
    const e = this.exam(id);
    reason = reason.trim();
    if (release && (reason.length < 3 || reason.length > 300))
      throw fail(422, 'validation_failed', 'Say why the card is released (3–300 characters).');
    const map = (e.admit_released ??= {});
    let changed = 0;
    for (const x of ids) {
      if (release) map[x] = reason;
      else delete map[x];
      changed++;
    }
    return { changed };
  }
}
