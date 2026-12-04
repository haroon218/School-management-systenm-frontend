import { describe, expect, it } from 'vitest';
import { ExamsDemoBackend } from './exams.demo';

const B = 'b-main';
const Y = 'y-2627';

describe('ExamsDemoBackend', () => {
  it('seeds exams at different stages with marks in the first term', () => {
    const d = new ExamsDemoBackend();
    const list = d.list(B, Y);
    expect(list.map((e) => e.status)).toEqual(['marks_entry', 'scheduled', 'draft']);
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
