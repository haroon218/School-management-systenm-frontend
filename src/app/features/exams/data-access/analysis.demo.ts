import type {
  Analysis,
  Comparison,
  GradeCount,
  Mover,
  SectionStat,
  SubjectAnalysis,
  SubjectDelta,
  TeacherLine,
  TeacherStat,
  Topper,
  WeakStudent,
} from './analysis.models';
import type { Band } from './exams.models';
import type { ResultStats, StudentResult } from './results.models';

/** Client-side twin of the API's analysis (D099) for the demo backend. */

const r2 = (n: number) => Math.round(n * 100) / 100;
const avg = (sum: number, n: number) => (n ? r2(sum / n) : 0);
const rate = (k: number, n: number) => (n ? r2((100 * k) / n) : 0);
const counted = (r: StudentResult) => r.result !== 'withheld' && (r.total_max ?? 0) > 0;
const subjectCounted = (s: StudentResult['subjects'][number]) =>
  s.mode === 'marks' && s.percentage != null && (s.status === 'sat' || s.status === 'absent');

class Acc {
  n = 0;
  passed = 0;
  sum = 0;
  lo = 0;
  hi = 0;
  add(p: number, pass: boolean): void {
    if (!this.n || p < this.lo) this.lo = p;
    this.hi = Math.max(this.hi, p);
    this.n++;
    this.sum += p;
    if (pass) this.passed++;
  }
}

export function demoStats(rs: StudentResult[]): ResultStats {
  const st: ResultStats = {
    students: rs.length,
    passed: 0,
    failed: 0,
    compartment: 0,
    withheld: 0,
    pass_rate: 0,
    average: 0,
    highest: 0,
  };
  let sum = 0;
  let n = 0;
  for (const r of rs) {
    if (r.result === 'pass') st.passed++;
    else if (r.result === 'fail') st.failed++;
    else if (r.result === 'compartment') st.compartment++;
    else st.withheld++;
    if (counted(r)) {
      sum += r.percentage;
      n++;
      st.highest = Math.max(st.highest, r.percentage);
    }
  }
  st.average = avg(sum, n);
  st.pass_rate = rate(st.passed, st.students - st.withheld);
  return st;
}

export function gradeOrder(bands: Band[]): GradeCount[] {
  return [...bands]
    .sort((a, b) => b.min_percent - a.min_percent)
    .filter((b, i, l) => l.findIndex((x) => x.grade === b.grade) === i)
    .map((b) => ({ grade: b.grade, students: 0, fail: b.is_fail }));
}

function countGrades(order: GradeCount[], grades: string[]): GradeCount[] {
  const out = order.map((g) => ({ ...g }));
  for (const g of grades) {
    if (!g) continue;
    let x = out.find((o) => o.grade === g);
    if (!x) out.push((x = { grade: g, students: 0, fail: false }));
    x.students++;
  }
  return out;
}

function rank(ts: Topper[], n: number): Topper[] {
  ts.sort((a, b) => b.percentage - a.percentage || a.full_name.localeCompare(b.full_name));
  const out: Topper[] = [];
  ts.forEach((t, i) => {
    t.rank = i > 0 && t.percentage === ts[i - 1].percentage ? ts[i - 1].rank : i + 1;
    if (t.rank <= n) out.push(t);
  });
  return out;
}

export function analyzeDemo(
  rs: StudentResult[],
  order: GradeCount[],
  teacherOf: (sectionId: string | null, subjectId: string) => string,
  weakBelow = 40,
): Omit<
  Analysis,
  'exam_id' | 'name' | 'status' | 'classes' | 'section_list' | 'compare' | 'compare_options'
> {
  const pcts = rs
    .filter(counted)
    .map((r) => r.percentage)
    .sort((a, b) => a - b);
  const n = pcts.length;
  const median = !n ? 0 : n % 2 ? pcts[(n - 1) / 2] : r2((pcts[n / 2 - 1] + pcts[n / 2]) / 2);
  const buckets = Array.from({ length: 10 }, (_, i) => ({
    from: i * 10,
    to: i * 10 + 10,
    students: 0,
  }));
  for (const p of pcts) buckets[Math.min(Math.floor(p / 10), 9)].students++;

  const secs = new Map<string, { st: SectionStat; acc: Acc }>();
  for (const r of rs) {
    const k = `${r.class_id}|${r.section_id ?? ''}`;
    let e = secs.get(k);
    if (!e) {
      e = {
        st: {
          class_id: r.class_id,
          class_name: r.class_name,
          section_id: r.section_id,
          section_name: r.section_name,
          students: 0,
          passed: 0,
          pass_rate: 0,
          average: 0,
          highest: 0,
          lowest: 0,
        },
        acc: new Acc(),
      };
      secs.set(k, e);
    }
    if (counted(r)) e.acc.add(r.percentage, r.result === 'pass');
  }
  const sections = [...secs.values()].map(({ st, acc }) => ({
    ...st,
    students: acc.n,
    passed: acc.passed,
    pass_rate: rate(acc.passed, acc.n),
    average: avg(acc.sum, acc.n),
    highest: acc.hi,
    lowest: acc.lo,
  }));

  const subs = new Map<string, { s: SubjectAnalysis; acc: Acc; grades: string[]; top: Topper[] }>();
  const tch = new Map<
    string,
    { t: TeacherStat; acc: Acc; lines: Map<string, { l: TeacherLine; acc: Acc }> }
  >();
  for (const r of rs) {
    if (r.result === 'withheld') continue;
    for (const sj of r.subjects) {
      if (!subjectCounted(sj)) continue;
      const p = sj.percentage!;
      let a = subs.get(sj.subject_id);
      if (!a) {
        a = {
          s: {
            subject_id: sj.subject_id,
            name: sj.subject_name,
            students: 0,
            absent: 0,
            passed: 0,
            pass_rate: 0,
            average: 0,
            highest: 0,
            lowest: 0,
            grades: [],
            toppers: [],
          },
          acc: new Acc(),
          grades: [],
          top: [],
        };
        subs.set(sj.subject_id, a);
      }
      a.acc.add(p, sj.is_pass);
      if (sj.status === 'absent') a.s.absent++;
      else {
        a.grades.push(sj.grade);
        a.top.push({
          rank: 0,
          enrollment_id: r.enrollment_id,
          student_id: r.student_id,
          full_name: r.full_name,
          class_name: r.class_name,
          section_name: r.section_name,
          percentage: p,
          grade: sj.grade,
        });
      }
      const name = teacherOf(r.section_id, sj.subject_id);
      let t = tch.get(name);
      if (!t) {
        t = {
          t: {
            employee_id: name ? `emp:${name}` : null,
            name: name || 'No teacher assigned',
            students: 0,
            pass_rate: 0,
            average: 0,
            lines: [],
          },
          acc: new Acc(),
          lines: new Map(),
        };
        tch.set(name, t);
      }
      t.acc.add(p, sj.is_pass);
      const lk = `${r.class_name}|${r.section_name}|${sj.subject_name}`;
      let l = t.lines.get(lk);
      if (!l) {
        l = {
          l: {
            class_name: r.class_name,
            section_name: r.section_name,
            subject_name: sj.subject_name,
            students: 0,
            pass_rate: 0,
            average: 0,
          },
          acc: new Acc(),
        };
        t.lines.set(lk, l);
      }
      l.acc.add(p, sj.is_pass);
    }
  }
  const subjects = [...subs.values()]
    .map(({ s, acc, grades, top }) => ({
      ...s,
      students: acc.n,
      passed: acc.passed,
      pass_rate: rate(acc.passed, acc.n),
      average: avg(acc.sum, acc.n),
      highest: acc.hi,
      lowest: acc.lo,
      grades: countGrades(order, grades),
      toppers: rank(top, 3),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const teachers = [...tch.values()]
    .map(({ t, acc, lines }) => ({
      ...t,
      students: acc.n,
      pass_rate: rate(acc.passed, acc.n),
      average: avg(acc.sum, acc.n),
      lines: [...lines.values()]
        .map(({ l, acc: la }) => ({
          ...l,
          students: la.n,
          pass_rate: rate(la.passed, la.n),
          average: avg(la.sum, la.n),
        }))
        .sort(
          (a, b) =>
            a.class_name.localeCompare(b.class_name) ||
            a.section_name.localeCompare(b.section_name) ||
            a.subject_name.localeCompare(b.subject_name),
        ),
    }))
    .sort(
      (a, b) => Number(!a.employee_id) - Number(!b.employee_id) || a.name.localeCompare(b.name),
    );

  const toppers = rank(
    rs.filter(counted).map((r) => ({
      rank: 0,
      enrollment_id: r.enrollment_id,
      student_id: r.student_id,
      full_name: r.full_name,
      class_name: r.class_name,
      section_name: r.section_name,
      percentage: r.percentage,
      grade: r.grade,
      result_id: r.id,
    })),
    10,
  );
  const weak: WeakStudent[] = rs
    .filter((r) => counted(r) && (r.result !== 'pass' || r.percentage < weakBelow))
    .map((r) => ({
      result_id: r.id,
      enrollment_id: r.enrollment_id,
      student_id: r.student_id,
      full_name: r.full_name,
      admission_no: r.admission_no,
      roll_no: r.roll_no,
      class_name: r.class_name,
      section_name: r.section_name,
      percentage: r.percentage,
      result: r.result,
      failed_subjects: r.subjects
        .filter((s) => !s.is_pass && s.status !== 'exempt')
        .map((s) => s.subject_name),
      attendance_percent: r.attendance_percent,
    }))
    .sort((a, b) => a.percentage - b.percentage || a.full_name.localeCompare(b.full_name));

  return {
    overview: { ...demoStats(rs), lowest: pcts[0] ?? 0, median },
    grades: countGrades(
      order,
      rs.filter(counted).map((r) => r.grade),
    ),
    buckets,
    sections,
    subjects,
    teachers,
    toppers,
    weak_below: weakBelow,
    weak_total: weak.length,
    weak: weak.slice(0, 200),
  };
}

function subjectStats(
  rs: StudentResult[],
): Map<string, { name: string; average: number; pass_rate: number }> {
  const m = new Map<string, { name: string; acc: Acc }>();
  for (const r of rs) {
    if (r.result === 'withheld') continue;
    for (const s of r.subjects) {
      if (!subjectCounted(s)) continue;
      let e = m.get(s.subject_id);
      if (!e) m.set(s.subject_id, (e = { name: s.subject_name, acc: new Acc() }));
      e.acc.add(s.percentage!, s.is_pass);
    }
  }
  return new Map(
    [...m].map(([k, { name, acc }]) => [
      k,
      { name, average: avg(acc.sum, acc.n), pass_rate: rate(acc.passed, acc.n) },
    ]),
  );
}

export function compareDemo(
  cur: StudentResult[],
  prev: StudentResult[],
  onlyMatched: boolean,
): Omit<Comparison, 'exam_id' | 'name' | 'year_name'> {
  const inCur = new Set(cur.map((r) => r.student_id));
  if (onlyMatched) prev = prev.filter((r) => inCur.has(r.student_id));
  const a = subjectStats(cur);
  const b = subjectStats(prev);
  const ids = new Set([...a.keys(), ...b.keys()]);
  const subjects: SubjectDelta[] = [...ids]
    .map((id) => ({
      subject_id: id,
      name: (a.get(id) ?? b.get(id))!.name,
      average: a.get(id)?.average ?? null,
      prev_average: b.get(id)?.average ?? null,
      pass_rate: a.get(id)?.pass_rate ?? null,
      prev_pass_rate: b.get(id)?.pass_rate ?? null,
    }))
    .sort((x, y) => x.name.localeCompare(y.name));
  const byStudent = new Map(prev.map((r) => [r.student_id, r]));
  const movers: Mover[] = [];
  for (const r of cur) {
    const p = byStudent.get(r.student_id);
    if (!p || !counted(r) || !counted(p)) continue;
    movers.push({
      student_id: r.student_id,
      full_name: r.full_name,
      class_name: r.class_name,
      section_name: r.section_name,
      percentage: r.percentage,
      prev_percentage: p.percentage,
      change: r2(r.percentage - p.percentage),
    });
  }
  movers.sort((x, y) => y.change - x.change || x.full_name.localeCompare(y.full_name));
  return {
    current: demoStats(cur),
    previous: demoStats(prev),
    subjects,
    matched: movers.length,
    improved: movers.filter((m) => m.change > 0).length,
    declined: movers.filter((m) => m.change < 0).length,
    risers: movers.filter((m) => m.change > 0).slice(0, 5),
    fallers: movers
      .filter((m) => m.change < 0)
      .reverse()
      .slice(0, 5),
  };
}
