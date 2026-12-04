import { describe, expect, it } from 'vitest';
import { ExamsDemoBackend } from './exams.demo';

const B = 'b-main';
const Y = 'y-2627';

describe('ExamsDemoBackend', () => {
  it('seeds exams at different stages with marks in the first term', () => {
    const d = new ExamsDemoBackend();
    const list = d.list(B, Y);
    expect(list.map((e) => e.status)).toEqual([
      'marks_entry',
      'scheduled',
      'draft',
      'published',
      'locked',
    ]);
    const first = d.get(list[0].id);
    expect(first.sheets.length).toBe(first.paper_list.length * 2);
    expect(first.sheets.some((s) => s.status === 'approved')).toBe(true);
    expect(first.sheets.some((s) => s.status === 'draft' && s.entered === 0)).toBe(true);
  });

  it('enters, submits, returns and approves a mark sheet', () => {
    const d = new ExamsDemoBackend();
    const ex = d.get(d.list(B, Y)[0].id);
    const open = ex.sheets.find((s) => s.entered === 0)!;
    let sheet = d.sheet(open.paper_id, open.section_id);
    expect(sheet.editable).toBe(true);
    const [first, ...rest] = sheet.students;
    sheet = d.saveMarks(
      open.paper_id,
      open.section_id,
      [
        {
          enrollment_id: first.enrollment_id,
          marks_obtained: 42.5,
          is_absent: false,
          is_exempt: false,
        },
      ],
      false,
    );
    expect(sheet.students[0].marks_obtained).toBe(42.5);
    expect(sheet.students[0].version).toBe(1);
    expect(() => d.submit(open.paper_id, open.section_id)).toThrow();
    expect(() =>
      d.saveMarks(
        open.paper_id,
        open.section_id,
        [
          {
            enrollment_id: first.enrollment_id,
            marks_obtained: 1000,
            is_absent: false,
            is_exempt: false,
          },
        ],
        false,
      ),
    ).toThrow();
    sheet = d.saveMarks(
      open.paper_id,
      open.section_id,
      rest.map((s) => ({ enrollment_id: s.enrollment_id, is_absent: true, is_exempt: false })),
      true,
    );
    expect(sheet.status).toBe('submitted');
    expect(sheet.summary.absent).toBe(rest.length);
    sheet = d.returnSheet(open.paper_id, open.section_id, 'Check the absentees');
    expect(sheet.status).toBe('draft');
    expect(sheet.returned_reason).toBe('Check the absentees');
    d.submit(open.paper_id, open.section_id);
    expect(d.approve(open.paper_id, open.section_id).status).toBe('approved');
    expect(() =>
      d.saveMarks(
        open.paper_id,
        open.section_id,
        [
          {
            enrollment_id: first.enrollment_id,
            marks_obtained: 40,
            is_absent: false,
            is_exempt: false,
          },
        ],
        false,
      ),
    ).toThrow();
  });

  it('creates an exam with papers and moves it through its stages', () => {
    const d = new ExamsDemoBackend();
    const lk = d.lookups(B, Y);
    const ex = d.create({
      name: 'Quiz 1',
      assessment_type_id: lk.assessment_types[4].id,
      term_id: null,
      start_date: '2026-10-05',
      end_date: '2026-10-09',
      grading_scale_id: null,
      block_defaulters: false,
      class_ids: [lk.classes[0].id],
      with_papers: true,
    });
    expect(ex.papers).toBe(lk.classes[0].subjects.length);
    expect(() => d.setStatus(ex.id, 'scheduled')).toThrow(); // undated papers
    const dated = ex.paper_list.map((p, i) => ({
      class_id: p.class_id,
      subject_id: p.subject_id,
      date: `2026-10-0${5 + (i % 5)}`,
      start_time: i < 5 ? '09:00' : '11:00',
      end_time: i < 5 ? '10:00' : '12:00',
      room_id: null,
      max_marks: p.max_marks,
      pass_marks: p.pass_marks,
      components: [],
      invigilators: [],
    }));
    expect(d.savePapers(ex.id, dated).paper_list.every((p) => p.date)).toBe(true);
    expect(d.setStatus(ex.id, 'scheduled').transitions).toContain('ongoing');
    expect(() => d.setStatus(ex.id, 'locked')).toThrow();
    expect(() => d.create({ ...ex, class_ids: [lk.classes[0].id], name: 'quiz 1' })).toThrow();
  });

  it('guards grading setup', () => {
    const d = new ExamsDemoBackend();
    const std = d.listScales().find((s) => s.is_default)!;
    expect(() => d.deleteScale(std.id)).toThrow();
    expect(() =>
      d.saveScale(null, { name: 'Bad', type: 'grade', is_default: false, bands: [std.bands[0]] }),
    ).toThrow();
    const gpa = d.listScales().find((s) => !s.is_default)!;
    d.saveScale(gpa.id, { ...gpa, is_default: true });
    expect(
      d
        .listScales()
        .filter((s) => s.is_default)
        .map((s) => s.id),
    ).toEqual([gpa.id]);
    expect(() => d.deleteType(d.listTypes()[0].id)).toThrow(); // in use
  });
});

describe('ExamsDemoBackend results', () => {
  const exam = (d: ExamsDemoBackend, name: string) => d.list(B, Y).find((e) => e.name === name)!;

  it('seeds published unit-test results and a computed combined result', () => {
    const d = new ExamsDemoBackend();
    const unit = d.examResults(exam(d, 'Unit Test — August').id);
    expect(unit.status).toBe('published');
    expect(unit.actions).toEqual(['unpublish', 'lock']);
    expect(unit.results.length).toBe(unit.stats.students);
    expect(unit.results.every((r) => r.published_at)).toBe(true);
    const ranked = unit.results.filter((r) => r.class_rank === 1);
    expect(ranked.length).toBeGreaterThanOrEqual(3); // one topper per class at least
    const agg = d.aggregationResults('agg-1');
    expect(agg.status).toBe('computed');
    expect(agg.results[0].total_max).toBe(100);
    expect(d.promotion('agg-1').length).toBe(agg.results.length);
    expect(() => d.promotion('agg-2')).toThrow();
  });

  it('refuses to compute while sheets are pending, then computes, publishes and locks', () => {
    const d = new ExamsDemoBackend();
    const id = exam(d, 'First Term 2026').id;
    expect(() => d.computeExam(id)).toThrowError(expect.objectContaining({ status: 409 }));
    expect(() => d.computeAggregation('agg-2')).toThrow();
    // Fill and approve everything.
    for (const s of d.get(id).sheets) {
      const sheet = d.sheet(s.paper_id, s.section_id);
      if (s.status !== 'approved') {
        if (s.status === 'draft') {
          d.saveMarks(
            s.paper_id,
            s.section_id,
            sheet.students.map((st) => ({
              enrollment_id: st.enrollment_id,
              is_absent: false,
              is_exempt: false,
              ...(sheet.paper.assessment_mode === 'grade'
                ? { grade: 'A' }
                : sheet.paper.components.length
                  ? {
                      component_marks: Object.fromEntries(
                        sheet.paper.components.map((c) => [c.code, c.max / 2]),
                      ),
                    }
                  : { marks_obtained: sheet.paper.max_marks / 2 }),
            })),
            true,
          );
        }
        d.approve(s.paper_id, s.section_id);
      }
    }
    let rs = d.computeExam(id);
    expect(rs.status).toBe('computed');
    expect(rs.actions).toContain('reopen');
    const r = rs.results[0];
    d.setRemarks(r.id, { teacher_remarks: 'Good term.' });
    rs = d.examAction(id, 'reopen');
    expect(rs.stale).toBe(true);
    rs = d.computeExam(id);
    expect(rs.results.find((x) => x.id === r.id)!.teacher_remarks).toBe('Good term.');
    d.examAction(id, 'publish');
    d.examAction(id, 'lock');
    expect(() => d.setRemarks(r.id, { teacher_remarks: 'x' })).toThrow();
    // The term aggregation can be computed now.
    expect(d.computeAggregation('agg-2').results.length).toBeGreaterThan(0);
    const card = d.reportCard(d.aggregationResults('agg-2').results[0].id);
    expect(card.columns.map((c) => c.weight)).toEqual([25, 75]);
  });

  it('validates and edits combined results and co-scholastic grades', () => {
    const d = new ExamsDemoBackend();
    const list = d.aggregations(B, Y);
    expect(() =>
      d.saveAggregation(null, {
        name: 'X',
        class_ids: ['cls-3'],
        components: [{ exam_id: list.exams[0].id, weight: 50 }],
        grading_scale_id: null,
      }),
    ).toThrow();
    const a = d.saveAggregation(null, {
      name: 'Summer only',
      class_ids: ['cls-3'],
      components: [{ exam_id: exam(d, 'Unit Test — August').id, weight: 100 }],
      grading_scale_id: null,
    });
    expect(a.grading_scale_name).toBe('Standard');
    d.computeAggregation(a.id);
    d.aggregationAction(a.id, 'publish');
    expect(() => d.deleteAggregation(a.id)).toThrow();
    d.aggregationAction(a.id, 'unpublish');
    d.deleteAggregation(a.id);

    const sheet = d.coScholastic('sec-3-a', null);
    const enr = sheet.students[0].enrollment_id;
    d.saveCoScholastic('sec-3-a', null, [{ enrollment_id: enr, grades: { Discipline: 'A' } }]);
    expect(d.coScholastic('sec-3-a', null).students[0].grades).toEqual({ Discipline: 'A' });
    expect(() =>
      d.saveCoScholastic('sec-3-a', null, [{ enrollment_id: enr, grades: { Discipline: 'Z' } }]),
    ).toThrow();
  });
});
