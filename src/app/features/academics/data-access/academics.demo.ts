import { HttpErrorResponse } from '@angular/common/http';
import type {
  Assignment,
  ClassInput,
  ClassLevel,
  CloneResult,
  Curriculum,
  CurriculumInput,
  RoomOption,
  SchoolClass,
  Section,
  SectionInput,
  Subject,
  SubjectInput,
  Teacher,
} from './academics.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

let seq = 500;
const nid = (p: string) => `${p}-${++seq}`;

const CLOSED_YEARS = new Set(['y-2526']);
const YEAR_BRANCH: Record<string, string> = {
  'y-2627': 'b-main',
  'y-2526': 'b-main',
  'y-2627n': 'b-north',
};

interface StoredClassSubject {
  id: string;
  class_id: string;
  year_id: string;
  subject_id: string;
  periods_per_week: number | null;
  max_marks: number | null;
  pass_marks: number | null;
  is_optional: boolean;
  group: string | null;
  sort: number;
}

interface StoredGroup {
  id: string;
  class_id: string;
  year_id: string;
  name: string;
  min_choices: number;
  max_choices: number;
}

/** In-memory academic structure for demo mode (Main Campus is set up; North Campus is empty). */
export class AcademicsDemoBackend {
  levels: ClassLevel[] = [
    { id: 'lvl-pre', name: 'Pre-primary', sort: 1 },
    { id: 'lvl-pri', name: 'Primary', sort: 2 },
    { id: 'lvl-mid', name: 'Middle', sort: 3 },
  ];

  rooms: (RoomOption & { branch_id: string })[] = [
    { id: 'rm-101', branch_id: 'b-main', name: 'Room 101', code: 'R101', capacity: 35 },
    { id: 'rm-102', branch_id: 'b-main', name: 'Room 102', code: 'R102', capacity: 35 },
    { id: 'rm-103', branch_id: 'b-main', name: 'Room 103', code: 'R103', capacity: 30 },
    { id: 'rm-104', branch_id: 'b-main', name: 'Room 104', code: 'R104', capacity: 30 },
    { id: 'rm-201', branch_id: 'b-main', name: 'Room 201', code: 'R201', capacity: 40 },
    { id: 'rm-n1', branch_id: 'b-north', name: 'Room N1', code: 'N1', capacity: 30 },
  ];

  teachers: Teacher[] = [
    ['emp-1', 'EMP-001', 'Ayesha Khan', 'Senior Teacher'],
    ['emp-2', 'EMP-002', 'Bilal Ahmed', 'Teacher'],
    ['emp-3', 'EMP-003', 'Fatima Noor', 'Teacher'],
    ['emp-4', 'EMP-004', 'Hamza Raza', 'Teacher'],
    ['emp-5', 'EMP-005', 'Mariam Siddiqui', 'Head of Science'],
    ['emp-6', 'EMP-006', 'Usman Tariq', 'Teacher'],
    ['emp-7', 'EMP-007', 'Zainab Ali', 'Teacher'],
    ['emp-8', 'EMP-008', 'Omar Farooq', 'Sports Coach'],
  ].map(([id, employee_code, full_name, designation_name]) => ({
    id,
    branch_id: 'b-main',
    employee_code,
    full_name,
    designation_name,
  }));

  subjects: Subject[] = [
    ['sub-eng', 'English', 'ENG', 'core', 'marks', 'primary'],
    ['sub-urd', 'Urdu', 'URD', 'core', 'marks', 'success'],
    ['sub-mat', 'Mathematics', 'MATH', 'core', 'marks', 'info'],
    ['sub-sci', 'General Science', 'SCI', 'core', 'marks', 'warning'],
    ['sub-sst', 'Social Studies', 'SST', 'core', 'marks', 'danger'],
    ['sub-isl', 'Islamiyat', 'ISL', 'core', 'marks', 'success'],
    ['sub-cmp', 'Computer Science', 'COMP', 'elective', 'marks', 'info'],
    ['sub-art', 'Art & Craft', 'ART', 'elective', 'grade', 'warning'],
    ['sub-fre', 'French', 'FRE', 'elective', 'marks', 'primary'],
    ['sub-pe', 'Physical Education', 'PE', 'co_scholastic', 'grade', 'neutral'],
  ].map(([id, name, code, type, mode, color]) => ({
    id,
    name,
    code,
    type: type as Subject['type'],
    assessment_mode: mode as Subject['assessment_mode'],
    color,
  }));

  classes: SchoolClass[] = [
    ['cls-nur', 'Nursery', 'NUR', 'lvl-pre', 1],
    ['cls-prep', 'Prep', 'PREP', 'lvl-pre', 2],
    ['cls-1', 'Class 1', 'C1', 'lvl-pri', 3],
    ['cls-2', 'Class 2', 'C2', 'lvl-pri', 4],
    ['cls-3', 'Class 3', 'C3', 'lvl-pri', 5],
    ['cls-4', 'Class 4', 'C4', 'lvl-pri', 6],
    ['cls-5', 'Class 5', 'C5', 'lvl-pri', 7],
    ['cls-6', 'Class 6', 'C6', 'lvl-mid', 8],
  ].map(([id, name, code, lvl, sort]) => ({
    id: id as string,
    branch_id: 'b-main',
    class_level_id: lvl as string,
    name: name as string,
    code: code as string,
    sort: sort as number,
  }));

  sections: Section[] = [];
  classSubjects: StoredClassSubject[] = [];
  groups: StoredGroup[] = [];
  assignments: Assignment[] = [];

  constructor() {
    const roomIds = ['rm-101', 'rm-102', 'rm-103', 'rm-104', 'rm-201'];
    let r = 0;
    for (const year of ['y-2526', 'y-2627']) {
      for (const c of this.classes) {
        const names = c.sort <= 2 || c.sort === 8 ? ['A'] : ['A', 'B'];
        for (const n of names) {
          const s = this.makeSection(
            {
              class_id: c.id,
              academic_year_id: year,
              name: n,
              capacity: c.sort <= 2 ? 25 : 35,
              room_id: year === 'y-2627' ? roomIds[r++ % roomIds.length] : null,
            },
            year === 'y-2627' ? `sec-${c.code.toLowerCase()}-${n.toLowerCase()}` : undefined,
          );
          this.sections.push(s);
        }
        this.seedCurriculum(c, year);
      }
    }
    // Class teachers + a handful of subject teachers for the current year.
    const cur = this.sections.filter((s) => s.academic_year_id === 'y-2627');
    cur.forEach((s, i) => (s.class_teacher_id = this.teachers[i % 7].id));
    const subjectTeacher: Record<string, string> = {
      'sub-eng': 'emp-1',
      'sub-urd': 'emp-2',
      'sub-mat': 'emp-3',
      'sub-sci': 'emp-5',
      'sub-sst': 'emp-4',
      'sub-isl': 'emp-6',
      'sub-cmp': 'emp-7',
      'sub-pe': 'emp-8',
    };
    for (const s of cur.filter((x) => ['cls-3', 'cls-4', 'cls-5', 'cls-6'].includes(x.class_id))) {
      for (const cs of this.curriculumRows(s.class_id, 'y-2627')) {
        const emp = subjectTeacher[cs.subject_id];
        if (emp && !(s.class_id === 'cls-6' && cs.subject_id === 'sub-sci'))
          this.assignments.push(this.makeAssignment(s, cs.subject_id, emp, 'primary'));
      }
    }
  }

  private seedCurriculum(c: SchoolClass, year: string): void {
    const pre = c.sort <= 2;
    const ids = pre
      ? ['sub-eng', 'sub-urd', 'sub-mat', 'sub-art', 'sub-pe']
      : c.sort <= 4
        ? ['sub-eng', 'sub-urd', 'sub-mat', 'sub-sci', 'sub-isl', 'sub-art', 'sub-pe']
        : [
            'sub-eng',
            'sub-urd',
            'sub-mat',
            'sub-sci',
            'sub-sst',
            'sub-isl',
            'sub-cmp',
            'sub-fre',
            'sub-pe',
          ];
    if (c.sort === 8) {
      this.groups.push({
        id: nid('grp'),
        class_id: c.id,
        year_id: year,
        name: 'Second language',
        min_choices: 1,
        max_choices: 1,
      });
    }
    ids.forEach((sid, i) => {
      const sub = this.subjects.find((s) => s.id === sid)!;
      const graded = sub.assessment_mode === 'grade';
      const elective = c.sort === 8 && (sid === 'sub-fre' || sid === 'sub-cmp');
      this.classSubjects.push({
        id: nid('cs'),
        class_id: c.id,
        year_id: year,
        subject_id: sid,
        periods_per_week: graded ? 2 : sid === 'sub-mat' || sid === 'sub-eng' ? 6 : 4,
        max_marks: graded ? null : pre ? 50 : 100,
        pass_marks: graded ? null : pre ? 20 : 40,
        is_optional: elective,
        group: elective ? 'Second language' : null,
        sort: i + 1,
      });
    });
  }

  private makeSection(input: SectionInput, id?: string): Section {
    const c = this.classes.find((x) => x.id === input.class_id)!;
    const room = this.rooms.find((r) => r.id === input.room_id);
    return {
      id: id ?? nid('sec'),
      class_id: c.id,
      class_name: c.name,
      branch_id: c.branch_id,
      academic_year_id: input.academic_year_id,
      name: input.name,
      capacity: input.capacity,
      class_teacher_id: null,
      room_id: room?.id ?? null,
      room_code: room?.code,
    };
  }

  private makeAssignment(
    s: Section,
    subjectId: string,
    emp: string,
    role: Assignment['role'],
  ): Assignment {
    return {
      id: nid('ta'),
      academic_year_id: s.academic_year_id,
      section_id: s.id,
      section_name: s.name,
      class_id: s.class_id,
      class_name: s.class_name,
      subject_id: subjectId,
      subject_name: this.subjects.find((x) => x.id === subjectId)!.name,
      employee_id: emp,
      employee_name: this.teachers.find((t) => t.id === emp)!.full_name,
      role,
    };
  }

  private curriculumRows(classId: string, yearId: string): StoredClassSubject[] {
    return this.classSubjects.filter((x) => x.class_id === classId && x.year_id === yearId);
  }

  private open(yearId: string): void {
    if (CLOSED_YEARS.has(yearId))
      throw fail(422, 'year_closed', 'This academic year is closed and can’t be changed.');
  }

  // ── Lookups ─────────────────────────────────────────────────────────────
  listLevels(): ClassLevel[] {
    return this.levels;
  }

  listRooms(branchId?: string): RoomOption[] {
    return this.rooms.filter((r) => !branchId || r.branch_id === branchId);
  }

  listTeachers(branchId?: string): Teacher[] {
    return this.teachers.filter((t) => !branchId || t.branch_id === branchId);
  }

  // ── Classes ─────────────────────────────────────────────────────────────
  listClasses(branchId?: string): SchoolClass[] {
    return this.classes
      .filter((c) => !branchId || c.branch_id === branchId)
      .map((c) => ({ ...c, level_name: this.levels.find((l) => l.id === c.class_level_id)?.name }));
  }

  saveClass(id: string | null, input: Partial<ClassInput>): SchoolClass {
    const branch = id ? this.classes.find((c) => c.id === id)!.branch_id : input.branch_id!;
    const code = input.code?.trim().toUpperCase();
    if (code && this.classes.some((c) => c.id !== id && c.branch_id === branch && c.code === code))
      throw fail(409, 'class_code_taken', 'This branch already has a class with this code.');
    if (id) {
      const c = this.classes.find((x) => x.id === id)!;
      Object.assign(c, { ...input, code: code ?? c.code });
      this.sections.filter((s) => s.class_id === id).forEach((s) => (s.class_name = c.name));
      return c;
    }
    const c: SchoolClass = {
      id: nid('cls'),
      branch_id: branch,
      class_level_id: input.class_level_id ?? null,
      name: input.name!,
      code: code!,
      sort: input.sort ?? 0,
    };
    this.classes.push(c);
    return c;
  }

  deleteClass(id: string): void {
    if (this.sections.some((s) => s.class_id === id))
      throw fail(409, 'class_in_use', 'This class has sections. Delete them first.');
    this.classes = this.classes.filter((c) => c.id !== id);
  }

  // ── Sections ────────────────────────────────────────────────────────────
  listSections(yearId?: string, branchId?: string): Section[] {
    return this.sections.filter(
      (s) => (!yearId || s.academic_year_id === yearId) && (!branchId || s.branch_id === branchId),
    );
  }

  saveSection(id: string | null, input: Partial<SectionInput>): Section {
    const cur = id ? this.sections.find((s) => s.id === id)! : null;
    const year = cur?.academic_year_id ?? input.academic_year_id!;
    const classId = cur?.class_id ?? input.class_id!;
    this.open(year);
    const name = input.name?.trim();
    if (
      name &&
      this.sections.some(
        (s) =>
          s.id !== id &&
          s.class_id === classId &&
          s.academic_year_id === year &&
          s.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw fail(
        409,
        'section_name_taken',
        'This class already has a section with this name in the year.',
      );
    if (cur) {
      const room = this.rooms.find((r) => r.id === input.room_id);
      Object.assign(cur, {
        name: name ?? cur.name,
        capacity: input.capacity !== undefined ? input.capacity : cur.capacity,
        room_id: input.room_id !== undefined ? (room?.id ?? null) : cur.room_id,
        room_code: input.room_id !== undefined ? room?.code : cur.room_code,
      });
      return cur;
    }
    const s = this.makeSection({ ...(input as SectionInput), name: name! });
    this.sections.push(s);
    return s;
  }

  deleteSection(id: string): void {
    const s = this.sections.find((x) => x.id === id)!;
    this.open(s.academic_year_id);
    if (this.assignments.some((a) => a.section_id === id))
      throw fail(
        409,
        'section_in_use',
        'This section has students or records and can’t be deleted.',
      );
    this.sections = this.sections.filter((x) => x.id !== id);
  }

  setClassTeacher(id: string, employeeId: string | null): Section {
    const s = this.sections.find((x) => x.id === id)!;
    this.open(s.academic_year_id);
    s.class_teacher_id = employeeId;
    return s;
  }

  clone(from: string, to: string): CloneResult {
    if (from === to) throw fail(422, 'same_year', 'Pick two different academic years.');
    if (YEAR_BRANCH[from] !== YEAR_BRANCH[to])
      throw fail(422, 'year_branch_mismatch', 'Both years must belong to the same branch.');
    this.open(to);
    if (this.sections.some((s) => s.academic_year_id === to))
      throw fail(409, 'target_not_empty', 'The target year already has sections.');
    const src = this.sections.filter((s) => s.academic_year_id === from);
    for (const s of src)
      this.sections.push({ ...s, id: nid('sec'), academic_year_id: to, class_teacher_id: null });
    const groups = this.groups.filter((g) => g.year_id === from);
    for (const g of groups) this.groups.push({ ...g, id: nid('grp'), year_id: to });
    const cs = this.classSubjects.filter((x) => x.year_id === from);
    for (const x of cs) this.classSubjects.push({ ...x, id: nid('cs'), year_id: to });
    return { sections: src.length, elective_groups: groups.length, class_subjects: cs.length };
  }

  // ── Subjects ────────────────────────────────────────────────────────────
  listSubjects(): Subject[] {
    return [...this.subjects].sort((a, b) => a.name.localeCompare(b.name));
  }

  saveSubject(id: string | null, input: Partial<SubjectInput>): Subject {
    const code = input.code?.trim().toUpperCase();
    if (code && this.subjects.some((s) => s.id !== id && s.code === code))
      throw fail(409, 'subject_code_taken', 'Another subject already uses this code.');
    if (id) {
      const s = this.subjects.find((x) => x.id === id)!;
      Object.assign(s, { ...input, code: code ?? s.code });
      return s;
    }
    const s: Subject = {
      id: nid('sub'),
      name: input.name!,
      code: code!,
      type: input.type ?? 'core',
      assessment_mode: input.assessment_mode ?? 'marks',
      color: input.color ?? null,
    };
    this.subjects.push(s);
    return s;
  }

  deleteSubject(id: string): void {
    if (this.classSubjects.some((x) => x.subject_id === id))
      throw fail(
        409,
        'subject_in_use',
        'This subject is part of a class curriculum. Remove it there first.',
      );
    this.subjects = this.subjects.filter((s) => s.id !== id);
  }

  // ── Curriculum ──────────────────────────────────────────────────────────
  curriculum(classId: string, yearId: string): Curriculum {
    const groups = this.groups.filter((g) => g.class_id === classId && g.year_id === yearId);
    return {
      class_id: classId,
      academic_year_id: yearId,
      elective_groups: groups.map(({ id, name, min_choices, max_choices }) => ({
        id,
        name,
        min_choices,
        max_choices,
      })),
      subjects: this.curriculumRows(classId, yearId).map((x) => {
        const sub = this.subjects.find((s) => s.id === x.subject_id)!;
        return {
          id: x.id,
          subject_id: x.subject_id,
          subject_name: sub.name,
          subject_code: sub.code,
          subject_type: sub.type,
          periods_per_week: x.periods_per_week,
          max_marks: x.max_marks,
          pass_marks: x.pass_marks,
          is_optional: x.is_optional,
          elective_group_id: groups.find((g) => g.name === x.group)?.id ?? null,
          sort: x.sort,
        };
      }),
    };
  }

  setCurriculum(classId: string, input: CurriculumInput): Curriculum {
    const year = input.academic_year_id;
    this.open(year);
    const keep = new Set(input.subjects.map((s) => s.subject_id));
    const removed = this.curriculumRows(classId, year).filter((x) => !keep.has(x.subject_id));
    const sections = new Set(
      this.sections
        .filter((s) => s.class_id === classId && s.academic_year_id === year)
        .map((s) => s.id),
    );
    if (
      removed.some((x) =>
        this.assignments.some((a) => a.subject_id === x.subject_id && sections.has(a.section_id)),
      )
    )
      throw fail(
        409,
        'class_subject_in_use',
        'A removed subject already has marks, timetable or attendance records.',
      );
    const existing = new Map(this.curriculumRows(classId, year).map((x) => [x.subject_id, x.id]));
    this.classSubjects = this.classSubjects.filter(
      (x) => !(x.class_id === classId && x.year_id === year),
    );
    this.groups = this.groups.filter((g) => !(g.class_id === classId && g.year_id === year));
    for (const g of input.elective_groups)
      this.groups.push({ id: nid('grp'), class_id: classId, year_id: year, ...g });
    input.subjects.forEach((s, i) =>
      this.classSubjects.push({
        id: existing.get(s.subject_id) ?? nid('cs'),
        class_id: classId,
        year_id: year,
        subject_id: s.subject_id,
        periods_per_week: s.periods_per_week,
        max_marks: s.max_marks,
        pass_marks: s.pass_marks,
        is_optional: s.is_optional,
        group: s.elective_group,
        sort: i + 1,
      }),
    );
    return this.curriculum(classId, year);
  }

  // ── Teacher assignments ─────────────────────────────────────────────────
  listAssignments(yearId?: string, sectionId?: string): Assignment[] {
    return this.assignments.filter(
      (a) =>
        (!yearId || a.academic_year_id === yearId) && (!sectionId || a.section_id === sectionId),
    );
  }

  assign(
    sectionId: string,
    subjectId: string,
    employeeId: string,
    role: Assignment['role'],
  ): Assignment {
    const s = this.sections.find((x) => x.id === sectionId)!;
    this.open(s.academic_year_id);
    if (
      !this.curriculumRows(s.class_id, s.academic_year_id).some((x) => x.subject_id === subjectId)
    )
      throw fail(422, 'subject_not_in_class', 'Add this subject to the class curriculum first.');
    const here = this.assignments.filter(
      (a) => a.section_id === sectionId && a.subject_id === subjectId,
    );
    if (here.some((a) => a.employee_id === employeeId))
      throw fail(409, 'already_assigned', 'This teacher is already assigned to the subject.');
    if (role === 'primary' && here.some((a) => a.role === 'primary'))
      throw fail(
        409,
        'primary_exists',
        'This subject already has a primary teacher in the section.',
      );
    const a = this.makeAssignment(s, subjectId, employeeId, role);
    this.assignments.push(a);
    return a;
  }

  unassign(id: string): void {
    const a = this.assignments.find((x) => x.id === id);
    if (a) this.open(a.academic_year_id);
    this.assignments = this.assignments.filter((x) => x.id !== id);
  }
}
