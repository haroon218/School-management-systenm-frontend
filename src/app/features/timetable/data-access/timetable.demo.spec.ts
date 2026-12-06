import { describe, expect, it } from 'vitest';
import { overlaps } from './timetable.models';
import { TimetableDemoBackend } from './timetable.demo';

const TODAY = '2026-12-03'; // a Thursday

describe('TimetableDemoBackend', () => {
  it('seeds clash-free published timetables', () => {
    const d = new TimetableDemoBackend(TODAY);
    const all = d.sections.flatMap((s) => d.section(s.id).published?.slots ?? []);
    expect(all.length).toBeGreaterThan(300);
    for (const a of all)
      for (const b of all)
        if (a.id !== b.id && a.weekday === b.weekday && overlaps(a, b)) {
          if (a.employee_id) expect(a.employee_id).not.toBe(b.employee_id);
          if (a.room_id) expect(a.room_id).not.toBe(b.room_id);
        }
  });

  it('has a clashing draft that blocks publishing until fixed', () => {
    const d = new TimetableDemoBackend(TODAY);
    const tt = d.section('sec-3-a');
    expect(tt.draft).not.toBeNull();
    expect(tt.conflicts.length).toBeGreaterThan(0);
    expect(() => d.publish('sec-3-a')).toThrow();
    const c = tt.conflicts[0];
    const fixed = tt.draft!.slots!.map((s) => ({
      weekday: s.weekday,
      period_id: s.period_id,
      subject_id: s.subject_id,
      employee_id: s.weekday === c.weekday && s.period_id === c.period_id ? null : s.employee_id,
      room_id: s.room_id,
    }));
    expect(d.saveDraft('sec-3-a', fixed).conflicts).toEqual([]);
    const pub = d.publish('sec-3-a', '2026-12-07');
    expect(pub.published?.version).toBe(2);
    expect(pub.history.map((v) => v.status)).toEqual(['published', 'archived']);
  });

  it('guards bell schedule edits', () => {
    const d = new TimetableDemoBackend(TODAY);
    const reg = d.schedules[0];
    expect(() =>
      d.saveSchedule(reg.id, {
        name: 'Regular',
        weekdays: reg.weekdays,
        periods: reg.periods.slice(1),
      }),
    ).toThrow();
    expect(() =>
      d.saveSchedule(null, {
        branch_id: 'b-main',
        academic_year_id: 'y-2627',
        name: 'Extra',
        weekdays: [5],
        periods: [{ name: 'P1', start_time: '08:00', end_time: '08:40', is_break: false }],
      }),
    ).toThrow();
    const sat = d.saveSchedule(null, {
      branch_id: 'b-main',
      academic_year_id: 'y-2627',
      name: 'Saturday',
      weekdays: [6],
      periods: [{ name: 'P1', start_time: '08:00', end_time: '08:40', is_break: false }],
    });
    expect(d.listSchedules('b-main', 'y-2627')).toHaveLength(3);
    d.deleteSchedule(sat.id);
    expect(() => d.deleteSchedule(reg.id)).toThrow();
  });

  it('suggests free substitutes and records cover', () => {
    const d = new TimetableDemoBackend(TODAY);
    const day = d.substitutionDay('b-main', TODAY);
    expect(day.absent).toHaveLength(2);
    const lesson = day.lessons.find((l) => l.teacher_absent)!;
    const cands = d.candidates(lesson.slot.id, TODAY);
    const free = cands.find((c) => c.free)!;
    const busy = cands.find((c) => !c.free);
    expect(cands.indexOf(free)).toBeLessThan(busy ? cands.indexOf(busy) : Infinity);
    if (busy) {
      expect(() =>
        d.substitute({
          slot_id: lesson.slot.id,
          date: TODAY,
          substitute_employee_id: busy.employee_id,
        }),
      ).toThrow();
    }
    const after = d.substitute({
      slot_id: lesson.slot.id,
      date: TODAY,
      substitute_employee_id: free.employee_id,
    });
    const covered = after.lessons.find((l) => l.slot.id === lesson.slot.id)!;
    expect(covered.substitution?.substitute_employee_id).toBe(free.employee_id);
    expect(d.teacherWeek(free.employee_id, TODAY).substitutions).toHaveLength(1);
    expect(
      d
        .removeSubstitution(covered.substitution!.id)
        .lessons.find((l) => l.slot.id === lesson.slot.id)?.substitution,
    ).toBeNull();
    expect(d.substitutionDay('b-main', '2026-12-06').closed_reason).toBe('weekly_off');
  });

  it('keeps teacher limits and flags lessons that break them', () => {
    const d = new TimetableDemoBackend(TODAY);
    const pt = d.teacherConstraints('b-main', 'y-2627').find((t) => t.employee_id === 'emp-t4');
    expect(pt?.max_periods_per_day).not.toBeNull();
    expect(pt?.unavailable.length).toBeGreaterThan(0);
    const busiest = pt!.load.indexOf(Math.max(...pt!.load));
    const saved = d.setTeacherConstraint('emp-t4', {
      academic_year_id: 'y-2627',
      max_periods_per_day: 1,
      note: '  ',
      unavailable: [],
    });
    expect(saved.note).toBeNull();
    expect(saved.unavailable).toEqual([]);
    expect(saved.load[busiest]).toBeGreaterThan(1);
    expect(() =>
      d.setTeacherConstraint('emp-t4', { ...saved, academic_year_id: 'y', max_periods_per_day: 0 }),
    ).toThrow();
  });

  it('generates a clash-free draft from scratch and fills gaps', () => {
    const d = new TimetableDemoBackend(TODAY);
    const id = d.sections[0].id;
    const r = d.generate(id, 'replace');
    expect(r.placed).toBeGreaterThan(0);
    expect(r.timetable.draft).not.toBeNull();
    expect(r.timetable.conflicts).toEqual([]);
    const slots = r.timetable.draft!.slots!;
    const keys = new Set(slots.map((s) => `${s.weekday}|${s.period_id}`));
    expect(keys.size).toBe(slots.length);
    for (const load of r.timetable.subject_load) {
      if (load.periods_per_week == null) continue;
      const missing = r.unplaced.find((u) => u.subject_id === load.subject_id)?.missing ?? 0;
      expect(slots.filter((s) => s.subject_id === load.subject_id).length + missing).toBe(
        load.periods_per_week,
      );
    }
    const again = d.generate(id, 'fill');
    expect(again.placed).toBe(0);
    expect(again.timetable.draft!.slots!.length).toBe(slots.length);
  });
});
