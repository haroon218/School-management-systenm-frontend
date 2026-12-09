import { HttpErrorResponse } from '@angular/common/http';
import { AttendanceDemoBackend } from './attendance.demo';

// A Friday in term; the Sunday before it is a weekly off.
const TODAY = '2026-12-04';

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    const err = (e as HttpErrorResponse).error;
    return err.errors?.[0]?.field ?? err.code;
  }
  return undefined;
}

describe('AttendanceDemoBackend', () => {
  it('seeds past registers and leaves some of today untaken', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const past = d.sectionDay('sec-1-a', '2026-12-03');
    expect(past.session).not.toBeNull();
    expect(past.students.every((s) => s.status)).toBe(true);
    const daily = d.daily('b-main', TODAY);
    expect(daily.sections_total).toBe(d.sections.filter((s) => s.branch_id === 'b-main').length);
    expect(daily.sections_marked).toBeGreaterThan(0);
    expect(daily.sections_marked).toBeLessThan(daily.sections_total);
  });

  it('marks everyone present by default and overwrites on re-save', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const untaken = d.daily('b-main', TODAY).sections.find((s) => !s.marked)!;
    const day = d.sectionDay(untaken.section_id, TODAY);
    expect(day.session).toBeNull();
    expect(day.editable).toBe(true);
    const [a, b] = day.students;
    let out = d.mark(untaken.section_id, {
      date: TODAY,
      records: [{ student_id: a.student_id, status: 'absent', remarks: ' sick ' }],
    });
    expect(out.counts.absent).toBe(1);
    expect(out.counts.present).toBe(day.students.length - 1);
    expect(out.students[0].remarks).toBe('sick');
    out = d.mark(untaken.section_id, {
      date: TODAY,
      records: [{ student_id: b.student_id, status: 'late' }],
    });
    expect(out.students.find((s) => s.student_id === a.student_id)!.status).toBe('present');
    expect(out.counts.late).toBe(1);
    expect(
      d.daily('b-main', TODAY).sections.find((s) => s.section_id === untaken.section_id)!.marked,
    ).toBe(true);
  });

  it('rejects bad marks like the API', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const sid = d.sectionDay('sec-1-a', TODAY).students[0].student_id;
    expect(code(() => d.mark('sec-1-a', { date: '2026-12-05', records: [] }))).toBe('date');
    expect(code(() => d.mark('sec-1-a', { date: '2026-03-01', records: [] }))).toBe('date');
    expect(
      code(() =>
        d.mark('sec-1-a', { date: TODAY, records: [{ student_id: 'nobody', status: 'absent' }] }),
      ),
    ).toBe('records.0.student_id');
    expect(
      code(() =>
        d.mark('sec-1-a', {
          date: TODAY,
          records: [
            { student_id: sid, status: 'absent' },
            { student_id: sid, status: 'late' },
          ],
        }),
      ),
    ).toBe('records.1.student_id');
  });

  it('flags closed days and the edit window', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const sunday = d.sectionDay('sec-1-a', '2026-11-29');
    expect(sunday.closed_reason).toBe('weekly_off');
    expect(sunday.edit_block).toBe('closed_day');
    expect(sunday.session).toBeNull();
    expect(d.sectionDay('sec-1-a', '2026-11-20').edit_block).toBe('edit_window');
    expect(d.sectionDay('sec-1-a', '2026-12-05').editable).toBe(false);
  });

  it('builds a month register aligned with its days', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const r = d.register('sec-1-a', '2026-11');
    expect(r.days).toHaveLength(30);
    expect(r.students.every((s) => s.statuses.length === 30)).toBe(true);
    const sundayCol = r.days.findIndex((x) => x.date === '2026-11-29');
    expect(r.days[sundayCol].closed_reason).toBe('weekly_off');
    expect(r.students.every((s) => s.statuses[sundayCol] === '')).toBe(true);
    expect(r.marked_days).toBeGreaterThan(20);
    expect(r.totals.total).toBe(r.students.reduce((n, s) => n + s.counts.total, 0));
    expect(code(() => d.register('sec-1-a', '2026-02'))).toBe('month');
  });

  it('summarises a student by month', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const id = d.students[0].id;
    const s = d.student(id);
    expect(s.months.length).toBeGreaterThan(1);
    expect(s.counts.total).toBe(s.months.reduce((n, m) => n + m.counts.total, 0));
    expect(s.recent.every((r) => r.status !== 'present')).toBe(true);
  });

  it('takes staff attendance', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const day = d.staffDay('b-main', TODAY);
    expect(day.marked).toBe(false);
    const out = d.markStaff({
      branch_id: 'b-main',
      date: TODAY,
      records: [{ employee_id: day.employees[0].employee_id, status: 'leave' }],
    });
    expect(out.marked).toBe(true);
    expect(out.counts.leave).toBe(1);
    expect(
      code(() =>
        d.markStaff({
          branch_id: 'b-main',
          date: TODAY,
          records: [{ employee_id: day.employees[0].employee_id, status: 'excused' }],
        }),
      ),
    ).toBe('records.0.status');
    expect(code(() => d.markStaff({ branch_id: 'b-north', date: TODAY, records: [] }))).toBe(
      'no_staff',
    );
  });

  it('records early leaving and overtime on staff who came in (D106)', () => {
    const d = new AttendanceDemoBackend(TODAY);
    const id = d.staffDay('b-main', TODAY).employees[1].employee_id;
    const out = d.markStaff({
      branch_id: 'b-main',
      date: TODAY,
      records: [{ employee_id: id, status: 'late', early_leave: true, overtime_minutes: 90 }],
    });
    const row = out.employees.find((e) => e.employee_id === id)!;
    expect([row.status, row.early_leave, row.overtime_minutes]).toEqual(['late', true, 90]);
    expect(out.employees.find((e) => e.employee_id !== id)!.overtime_minutes).toBe(0);
    expect(
      code(() =>
        d.markStaff({
          branch_id: 'b-main',
          date: TODAY,
          records: [{ employee_id: id, status: 'absent', overtime_minutes: 30 }],
        }),
      ),
    ).toBe('records.0.status');
  });
});
