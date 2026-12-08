import { describe, expect, it } from 'vitest';
import { ExamsDemoBackend } from './exams.demo';
import type { ExamSummary } from './exams.models';
import {
  candidateCounts,
  candidatePayload,
  candidatesDirty,
  filterPool,
  parentChoices,
  pickable,
  type PoolStudent,
  toggleStudent,
  toggleSubject,
} from './reexam.models';

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return (e as { error?: { code?: string } }).error?.code ?? 'thrown';
  }
  return 'none';
};

const B = 'b-main';
const Y = 'y-2627';

const st = (id: string, chosen: string[] = []): PoolStudent => ({
  enrollment_id: id,
  full_name: `Student ${id}`,
  admission_no: `A-${id}`,
  roll_no: id,
  class_id: id === '3' ? 'c2' : 'c1',
  class_name: 'Class',
  section_name: 'A',
  result: 'compartment',
  percentage: 40,
  failed_subjects: [{ id: 'math', name: 'Maths' }],
  subjects: [
    { id: 'math', name: 'Maths' },
    { id: 'eng', name: 'English' },
  ],
  chosen,
});

describe('re-exam helpers', () => {
  it('offers only regular exams with results as parents', () => {
    const ex = (id: string, status: string, kind?: string) =>
      ({ id, status, kind }) as unknown as ExamSummary;
    const out = parentChoices([
      ex('a', 'published'),
      ex('b', 'marks_entry'),
      ex('c', 'computed', 'supplementary'),
      ex('d', 'locked', 'regular'),
    ]);
    expect(out.map((e) => e.id)).toEqual(['a', 'd']);
  });

  it('picks failed subjects for a supplementary and any subject for an improvement', () => {
    expect(pickable('supplementary', st('1')).map((x) => x.id)).toEqual(['math']);
    expect(pickable('improvement', st('1')).map((x) => x.id)).toEqual(['math', 'eng']);
  });

  it('toggles students and subjects and builds the payload', () => {
    let l = [st('1'), st('2'), st('3')];
    l = toggleStudent('supplementary', l, '1');
    expect(l[0].chosen).toEqual(['math']);
    l = toggleStudent('improvement', l, '2');
    l = toggleSubject(l, '2', 'eng');
    expect(l[1].chosen).toEqual(['math']);
    expect(candidatePayload(l)).toEqual([
      { enrollment_id: '1', subject_ids: ['math'] },
      { enrollment_id: '2', subject_ids: ['math'] },
    ]);
    expect(candidateCounts(l)).toEqual({ students: 2, papers: 2 });
    l = toggleStudent('supplementary', l, '1');
    expect(l[0].chosen).toEqual([]);
  });

  it('filters the pool and notices edits', () => {
    const l = [st('1', ['math']), st('2'), st('3')];
    expect(filterPool(l, { only: 'entered' }).map((s) => s.enrollment_id)).toEqual(['1']);
    expect(filterPool(l, { only: 'not_entered', classId: 'c1' }).length).toBe(1);
    expect(filterPool(l, { q: 'a-3' }).map((s) => s.enrollment_id)).toEqual(['3']);
    expect(candidatesDirty(l, l)).toBe(false);
    expect(candidatesDirty(l, toggleSubject(l, '1', 'eng'))).toBe(true);
  });
});

describe('ExamsDemoBackend re-exams', () => {
  const setup = () => {
    const d = new ExamsDemoBackend();
    const parent = d.list(B, Y).find((e) => e.status === 'published')!;
    const p = d.get(parent.id);
    const base = {
      branch_id: B,
      academic_year_id: Y,
      term_id: null,
      assessment_type_id: p.assessment_type_id,
      start_date: null,
      end_date: null,
      grading_scale_id: p.grading_scale_id,
      block_defaulters: false,
      class_ids: p.class_list.map((c) => c.id),
    };
    return { d, parent, base };
  };

  it('refuses a parent without results', () => {
    const { d, base } = setup();
    const draft = d.list(B, Y).find((e) => e.status === 'draft')!;
    expect(
      code(() =>
        d.create({ ...base, name: 'Sup', kind: 'supplementary', parent_exam_id: draft.id }),
      ),
    ).toBe('parent_not_computed');
  });

  it('runs a supplementary: candidates, papers, marks and a merged result', () => {
    const { d, parent, base } = setup();
    const x = d.create({
      ...base,
      name: 'Supplementary',
      kind: 'supplementary',
      parent_exam_id: parent.id,
      with_papers: true,
    });
    expect(x.paper_list.length).toBe(0);
    expect(code(() => d.setStatus(x.id, 'scheduled'))).toBe('no_candidates');
    const list = d.candidatesFromParent(x.id);
    expect(list.compartment).toBeGreaterThan(0);
    expect(list.candidates).toBe(list.compartment);
    expect(list.students.every((s) => s.result === 'compartment')).toBe(true);
    const det = d.get(x.id);
    expect(det.paper_list.length).toBeGreaterThan(0);
    expect(det.parent_name).toBe(parent.name);
    expect(d.get(parent.id).reexams?.map((r) => r.id)).toEqual([x.id]);
    d.savePapers(
      x.id,
      det.paper_list.map((p, i) => ({
        class_id: p.class_id,
        subject_id: p.subject_id,
        date: `2027-01-${String(10 + i).padStart(2, '0')}`,
        start_time: '09:00',
        end_time: '12:00',
        room_id: null,
        max_marks: p.max_marks,
        pass_marks: p.pass_marks,
        components: p.components,
        invigilators: [],
      })),
    );
    for (const s of ['scheduled', 'ongoing', 'marks_entry'] as const) d.setStatus(x.id, s);
    expect(code(() => d.saveCandidates(x.id, []))).toBe('candidates_closed');
    const sheets = d.get(x.id).sheets.filter((s) => s.students > 0);
    const sat = sheets.reduce((n, s) => n + s.students, 0);
    expect(sat).toBe(list.students.reduce((n, s) => n + s.chosen.length, 0));
    for (const s of sheets) {
      const sh = d.sheet(s.paper_id, s.section_id);
      d.saveMarks(
        s.paper_id,
        s.section_id,
        sh.students.map((r) => ({
          enrollment_id: r.enrollment_id,
          marks_obtained: sh.paper.components.length ? undefined : sh.paper.max_marks,
          component_marks: sh.paper.components.length
            ? Object.fromEntries(sh.paper.components.map((c) => [c.code, c.max]))
            : undefined,
          is_absent: false,
          is_exempt: false,
        })),
        true,
      );
      d.approve(s.paper_id, s.section_id);
    }
    const res = d.computeExam(x.id);
    expect(res.results.length).toBe(list.candidates);
    expect(res.results.every((r) => r.result === 'pass')).toBe(true);
  });

  it('enters improvement students for chosen subjects only', () => {
    const { d, parent, base } = setup();
    const x = d.create({
      ...base,
      name: 'Improve',
      kind: 'improvement',
      parent_exam_id: parent.id,
    });
    const pool = d.candidates(x.id);
    expect(pool.students.length).toBeGreaterThan(pool.compartment);
    const s = pool.students.find((p) => p.result === 'pass')!;
    const out = d.saveCandidates(x.id, [
      { enrollment_id: s.enrollment_id, subject_ids: [s.subjects[0].id] },
    ]);
    expect(out.candidates).toBe(1);
    expect(d.get(x.id).paper_list.length).toBe(1);
    expect(code(() => d.candidatesFromParent(x.id))).toBe('not_supplementary');
    expect(() =>
      d.saveCandidates(x.id, [{ enrollment_id: s.enrollment_id, subject_ids: ['nope'] }]),
    ).toThrow();
  });
});
