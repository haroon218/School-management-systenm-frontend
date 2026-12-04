import { HttpErrorResponse } from '@angular/common/http';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  type Assignment,
  type BellSchedule,
  type Candidate,
  type Conflict,
  type DayLesson,
  type LookupRoom,
  type LookupSection,
  type LookupStaff,
  type Lookups,
  overlaps,
  type Period,
  type ScheduleInput,
  type SectionTimetable,
  type Slot,
  type SlotInput,
  type SubLesson,
  type SubstituteRequest,
  type SubstitutionDay,
  type TimetableVersion,
  type Week,
} from './timetable.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const BRANCH = 'b-main';
const YEAR = 'y-2627';
const YEAR_NAME = '2026–27';
const YEAR_START = '2026-04-01';

const SECTIONS: [string, string, string][] = [
  ['cls-nur', 'Nursery', 'A'],
  ['cls-prep', 'Prep', 'A'],
  ['cls-1', 'Class 1', 'A'],
  ['cls-1', 'Class 1', 'B'],
  ['cls-2', 'Class 2', 'A'],
  ['cls-2', 'Class 2', 'B'],
  ['cls-3', 'Class 3', 'A'],
  ['cls-3', 'Class 3', 'B'],
  ['cls-4', 'Class 4', 'A'],
  ['cls-4', 'Class 4', 'B'],
  ['cls-5', 'Class 5', 'A'],
  ['cls-5', 'Class 5', 'B'],
  ['cls-6', 'Class 6', 'A'],
];

const SUBJECTS: Record<string, { name: string; color: string }> = {
  eng: { name: 'English', color: '#4f46e5' },
  urd: { name: 'Urdu', color: '#059669' },
  mat: { name: 'Mathematics', color: '#0284c7' },
  sci: { name: 'Science', color: '#d97706' },
  sst: { name: 'Social Studies', color: '#dc2626' },
  isl: { name: 'Islamiyat', color: '#16a34a' },
  cmp: { name: 'Computer', color: '#7c3aed' },
  art: { name: 'Art', color: '#db2777' },
};
/** Weekly load per subject (early years get no science/social studies/computer). */
const LOAD_EARLY: [string, number][] = [
  ['eng', 7],
  ['urd', 6],
  ['mat', 7],
  ['isl', 3],
  ['art', 4],
];
const LOAD: [string, number][] = [
  ['eng', 6],
  ['urd', 5],
  ['mat', 6],
  ['sci', 5],
  ['sst', 3],
  ['isl', 3],
  ['cmp', 2],
  ['art', 2],
];

const TEACHERS: [string, string[]][] = [
  ['Ayesha Khan', ['eng']],
  ['Bilal Ahmed', ['mat']],
  ['Farah Naz', ['urd']],
  ['Imran Ali', ['sci']],
  ['Nadia Hussain', ['eng', 'sst']],
  ['Rabia Anwar', ['mat', 'cmp']],
  ['Saima Riaz', ['isl', 'urd']],
  ['Usman Tariq', ['sci', 'mat']],
  ['Hina Javed', ['art', 'eng']],
  ['Kashif Mehmood', ['cmp', 'sci']],
  ['Sadia Ilyas', ['sst', 'isl']],
  ['Zubair Hassan', ['urd', 'sst']],
  ['Maham Aslam', ['eng', 'art']],
  ['Faisal Karim', ['mat']],
  ['Sobia Rehman', ['urd', 'isl']],
  ['Waqar Younis', ['sci', 'mat']],
  ['Ammara Saleem', ['eng']],
  ['Junaid Akhtar', ['art', 'cmp']],
];
const NON_TEACHING = ['Kiran Shah', 'Omar Farooq', 'Shahid Mehmood'];

function rand(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();
function weekStartOf(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

interface Version {
  id: string;
  version: number;
  status: 'draft' | 'published' | 'archived';
  effective_from: string | null;
  published_at: string | null;
  published_by_name: string;
  updated_at: string;
  slots: SlotInput[];
}

const period = (
  id: string,
  name: string,
  s: string,
  e: string,
  sort: number,
  brk = false,
): Period => ({
  id,
  name,
  start_time: s,
  end_time: e,
  is_break: brk,
  sort,
});

/** In-memory timetable for demo mode: a clash-free seeded week per section, one draft with a clash. */
export class TimetableDemoBackend {
  readonly sections: LookupSection[];
  readonly staff: LookupStaff[];
  readonly rooms: LookupRoom[];
  readonly assignments: Assignment[] = [];
  readonly schedules: BellSchedule[];
  private readonly versions = new Map<string, Version[]>(); // section → newest first
  private readonly subs = new Map<string, SubLesson>(); // `${slotId}|${date}`
  private readonly today: string;
  private seq = 0;

  constructor(today = todayIso()) {
    this.today = today;
    this.sections = SECTIONS.map(([cid, cname, name]) => ({
      id: `sec-${cid.replace('cls-', '')}-${name.toLowerCase()}`,
      name,
      class_id: cid,
      class_name: cname,
    }));
    this.staff = [
      ...TEACHERS.map(([n], i) => ({
        id: `emp-t${i + 1}`,
        full_name: n,
        employee_code: `EMP-${String(i + 1).padStart(3, '0')}`,
        teaches: true,
      })),
      ...NON_TEACHING.map((n, i) => ({
        id: `emp-s${i + 1}`,
        full_name: n,
        employee_code: `EMP-${String(TEACHERS.length + i + 1).padStart(3, '0')}`,
        teaches: false,
      })),
    ].sort((a, b) => a.full_name.localeCompare(b.full_name));
    this.rooms = [
      ...this.sections.map((s, i) => ({
        id: `room-${i + 1}`,
        name: `Room ${101 + i}`,
        code: `R${101 + i}`,
      })),
      { id: 'room-lab', name: 'Science Lab', code: 'LAB' },
      { id: 'room-cmp', name: 'Computer Lab', code: 'CLAB' },
    ];
    const regular = [
      period('p1', 'Period 1', '08:00', '08:40', 0),
      period('p2', 'Period 2', '08:40', '09:20', 1),
      period('p3', 'Period 3', '09:20', '10:00', 2),
      period('brk', 'Break', '10:00', '10:20', 3, true),
      period('p4', 'Period 4', '10:20', '11:00', 4),
      period('p5', 'Period 5', '11:00', '11:40', 5),
      period('p6', 'Period 6', '11:40', '12:20', 6),
      period('p7', 'Period 7', '12:20', '13:00', 7),
    ];
    const friday = [
      period('f1', 'Period 1', '08:00', '08:35', 0),
      period('f2', 'Period 2', '08:35', '09:10', 1),
      period('f3', 'Period 3', '09:10', '09:45', 2),
      period('fbrk', 'Break', '09:45', '10:00', 3, true),
      period('f4', 'Period 4', '10:00', '10:35', 4),
      period('f5', 'Period 5', '10:35', '11:10', 5),
    ];
    this.schedules = [
      {
        id: 'bs-regular',
        branch_id: BRANCH,
        academic_year_id: YEAR,
        name: 'Regular',
        weekdays: [1, 2, 3, 4],
        periods: regular,
        updated_at: '2026-03-20T09:00:00Z',
      },
      {
        id: 'bs-friday',
        branch_id: BRANCH,
        academic_year_id: YEAR,
        name: 'Friday',
        weekdays: [5],
        periods: friday,
        updated_at: '2026-03-20T09:00:00Z',
      },
    ];
    this.seed();
  }

  // ── Seeding ───────────────────────────────────────────────────────────

  private teachersFor(subject: string): string[] {
    return TEACHERS.flatMap(([, subs], i) => (subs.includes(subject) ? [`emp-t${i + 1}`] : []));
  }

  private teachingSlots(): { day: number; p: Period }[] {
    const out: { day: number; p: Period }[] = [];
    for (const s of this.schedules)
      for (const day of s.weekdays)
        for (const p of s.periods) if (!p.is_break) out.push({ day, p });
    return out;
  }

  private seed(): void {
    const busy = new Map<string, Period[]>(); // `${who}|${day}` → periods
    const isFree = (who: string, day: number, p: Period) =>
      !(busy.get(`${who}|${day}`) ?? []).some((b) => overlaps(b, p));
    const take = (who: string, day: number, p: Period) =>
      busy.set(`${who}|${day}`, [...(busy.get(`${who}|${day}`) ?? []), p]);

    this.sections.forEach((sec, si) => {
      const early = sec.class_id === 'cls-nur' || sec.class_id === 'cls-prep';
      const load = early ? LOAD_EARLY : LOAD;
      const home = `room-${si + 1}`;
      const primary: Record<string, string> = {};
      for (const [sub] of load) {
        const pool = this.teachersFor(sub);
        primary[sub] = pool[(si + sub.length) % pool.length];
        this.assignments.push({
          section_id: sec.id,
          subject_id: `sub-${sub}`,
          employee_id: primary[sub],
        });
      }
      // Units interleaved so a subject spreads over the week.
      const units: string[] = [];
      const left = new Map(load);
      while ([...left.values()].some((n) => n > 0)) {
        for (const [sub] of load) {
          const n = left.get(sub)!;
          if (n > 0) {
            units.push(sub);
            left.set(sub, n - 1);
          }
        }
      }
      const slots = this.teachingSlots().sort(
        (a, b) => rand(sec.id, a.day, a.p.id) - rand(sec.id, b.day, b.p.id),
      );
      const used = new Set<string>();
      const perDay = new Map<string, number>();
      const placed: SlotInput[] = [];
      for (const sub of units) {
        const pool = [primary[sub], ...this.teachersFor(sub).filter((t) => t !== primary[sub])];
        let done = false;
        for (const { day, p } of slots) {
          const key = `${day}|${p.id}`;
          if (used.has(key) || (perDay.get(`${sub}|${day}`) ?? 0) >= 2) continue;
          const teacher = pool.find((t) => isFree(t, day, p));
          if (!teacher) continue;
          let room = home;
          if (sub === 'cmp' && isFree('room-cmp', day, p)) room = 'room-cmp';
          if (sub === 'sci' && !early && isFree('room-lab', day, p)) room = 'room-lab';
          take(teacher, day, p);
          take(room, day, p);
          used.add(key);
          perDay.set(`${sub}|${day}`, (perDay.get(`${sub}|${day}`) ?? 0) + 1);
          placed.push({
            weekday: day,
            period_id: p.id,
            subject_id: `sub-${sub}`,
            employee_id: teacher,
            room_id: room,
          });
          done = true;
          break;
        }
        if (!done) continue;
      }
      this.versions.set(sec.id, [
        {
          id: `tt-${sec.id}-1`,
          version: 1,
          status: 'published',
          effective_from: YEAR_START,
          published_at: '2026-03-28T10:00:00Z',
          published_by_name: 'Sara Ahmed',
          updated_at: '2026-03-28T10:00:00Z',
          slots: placed,
        },
      ]);
    });

    // Class 3-A has a draft that double-books Bilal Ahmed (a clash to resolve).
    const sec = 'sec-3-a';
    const pub = this.versions.get(sec)![0];
    const draftSlots = pub.slots.map((s) => ({ ...s }));
    const bilal = 'emp-t2';
    const target = this.allPublished()
      .filter((x) => x.sectionId !== sec && x.slot.employee_id === bilal)
      .map((x) => x.slot)
      .find((s) =>
        draftSlots.some(
          (d) =>
            d.weekday === s.weekday && d.period_id === s.period_id && d.subject_id === 'sub-mat',
        ),
      );
    if (target) {
      const d = draftSlots.find(
        (x) => x.weekday === target.weekday && x.period_id === target.period_id,
      )!;
      d.employee_id = bilal;
    }
    this.versions.get(sec)!.unshift({
      id: `tt-${sec}-2`,
      version: 2,
      status: 'draft',
      effective_from: null,
      published_at: null,
      published_by_name: '',
      updated_at: new Date().toISOString(),
      slots: draftSlots,
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────

  private periodById(id: string): { day: number[]; p: Period; schedule: BellSchedule } | undefined {
    for (const s of this.schedules) {
      const p = s.periods.find((x) => x.id === id);
      if (p) return { day: s.weekdays, p, schedule: s };
    }
    return undefined;
  }

  private name(
    list: { id: string; full_name?: string; name?: string }[],
    id: string | null,
  ): string {
    if (!id) return '';
    const x = list.find((i) => i.id === id);
    return x?.full_name ?? x?.name ?? '';
  }

  private toSlot(sectionId: string, v: Version, s: SlotInput): Slot {
    const sec = this.sections.find((x) => x.id === sectionId)!;
    const p = this.periodById(s.period_id)!.p;
    const sub = s.subject_id ? SUBJECTS[s.subject_id.replace('sub-', '')] : undefined;
    return {
      id: `${v.id}-${s.weekday}-${s.period_id}`,
      weekday: s.weekday,
      period_id: s.period_id,
      period_name: p.name,
      start_time: p.start_time,
      end_time: p.end_time,
      section_id: sectionId,
      section_name: sec.name,
      class_name: sec.class_name,
      subject_id: s.subject_id,
      subject_name: sub?.name ?? '',
      subject_color: sub?.color ?? null,
      employee_id: s.employee_id,
      employee_name: this.name(this.staff, s.employee_id),
      room_id: s.room_id,
      room_name: this.name(this.rooms, s.room_id),
    };
  }

  private allPublished(): { sectionId: string; slot: Slot }[] {
    const out: { sectionId: string; slot: Slot }[] = [];
    for (const [sid, vs] of this.versions) {
      const pub = vs.find((v) => v.status === 'published');
      if (pub)
        for (const s of pub.slots) out.push({ sectionId: sid, slot: this.toSlot(sid, pub, s) });
    }
    return out;
  }

  /** The version of each section in effect on a date. */
  private inEffect(date: string): { sectionId: string; v: Version }[] {
    const out: { sectionId: string; v: Version }[] = [];
    for (const [sid, vs] of this.versions) {
      const v = vs.find((x) => x.status !== 'draft' && x.effective_from! <= date);
      if (v) out.push({ sectionId: sid, v });
    }
    return out;
  }

  private effectiveSlots(date: string, f: (s: Slot) => boolean): Slot[] {
    return this.inEffect(date)
      .flatMap(({ sectionId, v }) => v.slots.map((s) => this.toSlot(sectionId, v, s)))
      .filter(f)
      .sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
  }

  private conflicts(sectionId: string, slots: Slot[]): Conflict[] {
    const others = this.allPublished().filter((x) => x.sectionId !== sectionId);
    const out: Conflict[] = [];
    for (const a of slots) {
      for (const kind of ['teacher', 'room'] as const) {
        const id = kind === 'teacher' ? a.employee_id : a.room_id;
        if (!id) continue;
        for (const { slot: b } of others) {
          const bid = kind === 'teacher' ? b.employee_id : b.room_id;
          if (bid === id && b.weekday === a.weekday && overlaps(a, b)) {
            out.push({
              weekday: a.weekday,
              period_id: a.period_id,
              kind,
              other_section_id: b.section_id,
              other_section_name: b.section_name,
              other_class_name: b.class_name,
              other_period_name: b.period_name,
            });
          }
        }
      }
    }
    return out;
  }

  private loadFor(classId: string): [string, number][] {
    return classId === 'cls-nur' || classId === 'cls-prep' ? LOAD_EARLY : LOAD;
  }

  private findSection(id: string): LookupSection {
    const s = this.sections.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Section not found.');
    return s;
  }

  // ── Lookups & schedules ───────────────────────────────────────────────

  lookups(branchId: string, yearId: string): Lookups {
    if (branchId !== BRANCH || yearId !== YEAR)
      return { sections: [], staff: [], rooms: [], assignments: [] };
    return {
      sections: this.sections,
      staff: this.staff,
      rooms: this.rooms,
      assignments: this.assignments,
    };
  }

  listSchedules(branchId: string, yearId: string): BellSchedule[] {
    return this.schedules.filter((s) => s.branch_id === branchId && s.academic_year_id === yearId);
  }

  private usedPeriods(): Set<string> {
    const out = new Set<string>();
    for (const vs of this.versions.values())
      for (const v of vs) for (const s of v.slots) out.add(s.period_id);
    return out;
  }

  saveSchedule(id: string | null, input: ScheduleInput): BellSchedule {
    const existing = id ? this.schedules.find((s) => s.id === id) : undefined;
    if (id && !existing) throw fail(404, 'not_found', 'Bell schedule not found.');
    const branch = existing?.branch_id ?? input.branch_id!;
    const year = existing?.academic_year_id ?? input.academic_year_id!;
    const days = [...new Set(input.weekdays)].sort();
    for (const o of this.listSchedules(branch, year)) {
      if (o.id !== id && o.weekdays.some((d) => days.includes(d)))
        throw fail(409, 'weekday_taken', `A day already follows the ${o.name} schedule.`);
      if (o.id !== id && o.name.toLowerCase() === input.name.trim().toLowerCase())
        throw fail(409, 'name_taken', 'A schedule with this name already exists.');
    }
    const used = this.usedPeriods();
    if (existing) {
      const keep = new Set(input.periods.map((p) => p.id).filter(Boolean));
      if (existing.periods.some((p) => !keep.has(p.id) && used.has(p.id)))
        throw fail(409, 'period_in_use', 'A period you removed is used by a timetable.');
      if (input.periods.some((p) => p.id && p.is_break && used.has(p.id)))
        throw fail(409, 'period_in_use', 'A period with lessons can’t become a break.');
      const dropped = existing.weekdays.filter((d) => !days.includes(d));
      const lessonDays = new Set(
        [...this.versions.values()].flatMap((vs) =>
          vs.flatMap((v) =>
            v.slots
              .filter((s) => existing.periods.some((p) => p.id === s.period_id))
              .map((s) => s.weekday),
          ),
        ),
      );
      if (dropped.some((d) => lessonDays.has(d)))
        throw fail(409, 'weekday_in_use', 'Timetables have lessons on a day you removed.');
    }
    const out: BellSchedule = {
      id: existing?.id ?? `bs-${++this.seq}`,
      branch_id: branch,
      academic_year_id: year,
      name: input.name.trim(),
      weekdays: days,
      periods: input.periods.map((p, i) => ({
        id: p.id ?? `per-${++this.seq}`,
        name: p.name,
        start_time: p.start_time,
        end_time: p.end_time,
        is_break: p.is_break,
        sort: i,
      })),
      updated_at: new Date().toISOString(),
    };
    if (existing) this.schedules.splice(this.schedules.indexOf(existing), 1, out);
    else this.schedules.push(out);
    return out;
  }

  deleteSchedule(id: string): void {
    const s = this.schedules.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Bell schedule not found.');
    const used = this.usedPeriods();
    if (s.periods.some((p) => used.has(p.id)))
      throw fail(409, 'schedule_in_use', 'Timetables use this schedule’s periods.');
    this.schedules.splice(this.schedules.indexOf(s), 1);
  }

  // ── Section timetables ────────────────────────────────────────────────

  section(sectionId: string): SectionTimetable {
    const sec = this.findSection(sectionId);
    const vs = this.versions.get(sectionId) ?? [];
    const view = (v: Version | undefined): TimetableVersion | null =>
      v
        ? {
            id: v.id,
            version: v.version,
            status: v.status,
            effective_from: v.effective_from,
            published_at: v.published_at,
            published_by_name: v.published_by_name,
            updated_at: v.updated_at,
            slots: v.slots
              .map((s) => this.toSlot(sectionId, v, s))
              .sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)),
          }
        : null;
    const draft = view(vs.find((v) => v.status === 'draft'));
    const published = view(vs.find((v) => v.status === 'published'));
    const working = draft ?? published;
    const counts = new Map<string, number>();
    for (const s of working?.slots ?? [])
      if (s.subject_id) counts.set(s.subject_id, (counts.get(s.subject_id) ?? 0) + 1);
    return {
      section: {
        id: sec.id,
        name: sec.name,
        class_id: sec.class_id,
        class_name: sec.class_name,
        branch_id: BRANCH,
        academic_year_id: YEAR,
        academic_year_name: YEAR_NAME,
        year_closed: false,
      },
      schedules: this.listSchedules(BRANCH, YEAR),
      published,
      draft,
      history: vs
        .filter((v) => v.status !== 'draft')
        .map((v) => ({ ...view(v)!, slots: undefined })),
      conflicts: working ? this.conflicts(sectionId, working.slots ?? []) : [],
      subject_load: this.loadFor(sec.class_id).map(([sub, n]) => ({
        subject_id: `sub-${sub}`,
        subject_name: SUBJECTS[sub].name,
        periods_per_week: n,
        scheduled: counts.get(`sub-${sub}`) ?? 0,
      })),
    };
  }

  saveDraft(sectionId: string, slots: SlotInput[]): SectionTimetable {
    const sec = this.findSection(sectionId);
    const subjects = new Set(this.loadFor(sec.class_id).map(([s]) => `sub-${s}`));
    const seen = new Set<string>();
    for (const s of slots) {
      const p = this.periodById(s.period_id);
      if (!p || !p.day.includes(s.weekday))
        throw fail(422, 'validation', 'A lesson is outside the bell schedule.');
      if (p.p.is_break) throw fail(422, 'validation', 'Lessons can’t be put in a break.');
      if (s.subject_id && !subjects.has(s.subject_id))
        throw fail(422, 'validation', 'A subject isn’t taught in this class.');
      const k = `${s.weekday}|${s.period_id}`;
      if (seen.has(k)) throw fail(422, 'validation', 'Two lessons in the same period.');
      seen.add(k);
    }
    const vs = this.versions.get(sectionId) ?? [];
    let draft = vs.find((v) => v.status === 'draft');
    if (!draft) {
      draft = {
        id: `tt-${sectionId}-${(vs[0]?.version ?? 0) + 1}`,
        version: (vs[0]?.version ?? 0) + 1,
        status: 'draft',
        effective_from: null,
        published_at: null,
        published_by_name: '',
        updated_at: '',
        slots: [],
      };
      vs.unshift(draft);
      this.versions.set(sectionId, vs);
    }
    draft.slots = slots
      .filter((s) => s.subject_id || s.employee_id || s.room_id)
      .map((s) => ({ ...s }));
    draft.updated_at = new Date().toISOString();
    return this.section(sectionId);
  }

  discardDraft(sectionId: string): SectionTimetable {
    const vs = this.versions.get(sectionId) ?? [];
    this.versions.set(
      sectionId,
      vs.filter((v) => v.status !== 'draft'),
    );
    return this.section(sectionId);
  }

  publish(sectionId: string, effectiveFrom?: string): SectionTimetable {
    const view = this.section(sectionId);
    const vs = this.versions.get(sectionId) ?? [];
    const draft = vs.find((v) => v.status === 'draft');
    if (!draft) throw fail(409, 'no_draft', 'There is no draft to publish.');
    if (!draft.slots.length) throw fail(422, 'timetable_empty', 'Add lessons before publishing.');
    if (view.conflicts.length)
      throw fail(
        409,
        'timetable_conflicts',
        `${view.conflicts.length} lesson(s) clash with other sections.`,
      );
    const from = effectiveFrom ?? this.today;
    const pub = vs.find((v) => v.status === 'published');
    if (pub && from < pub.effective_from!)
      throw fail(422, 'validation', `The new version can’t start before ${pub.effective_from}.`);
    if (pub) pub.status = 'archived';
    draft.status = 'published';
    draft.effective_from = from;
    draft.published_at = new Date().toISOString();
    draft.published_by_name = 'Sara Ahmed';
    return this.section(sectionId);
  }

  // ── Weeks ─────────────────────────────────────────────────────────────

  teacherWeek(employeeId: string, date?: string): Week {
    const d = date ?? this.today;
    const e = this.staff.find((s) => s.id === employeeId);
    if (!e) throw fail(404, 'not_found', 'Employee not found.');
    const start = weekStartOf(d);
    const end = new Date(`${start}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 6);
    const to = end.toISOString().slice(0, 10);
    return {
      date: d,
      week_start: start,
      employee: { id: e.id, full_name: e.full_name, employee_code: e.employee_code },
      slots: this.effectiveSlots(d, (s) => s.employee_id === employeeId),
      substitutions: [...this.subs.values()].filter(
        (s) =>
          s.date >= start &&
          s.date <= to &&
          (s.original_employee_id === employeeId || s.substitute_employee_id === employeeId),
      ),
    };
  }

  roomWeek(roomId: string, date?: string): Week {
    const d = date ?? this.today;
    const r = this.rooms.find((x) => x.id === roomId);
    if (!r) throw fail(404, 'not_found', 'Room not found.');
    return {
      date: d,
      week_start: weekStartOf(d),
      room: { ...r, capacity: 35 },
      slots: this.effectiveSlots(d, (s) => s.room_id === roomId),
      substitutions: [],
    };
  }

  // ── Substitutions ─────────────────────────────────────────────────────

  /** Two teachers are away on any school day (seeded by date). */
  private absentOn(date: string): { id: string; status: 'absent' | 'leave' }[] {
    const teachers = this.staff.filter((s) => s.teaches);
    const i = Math.floor(rand('abs', date) * teachers.length);
    const j = (i + 1 + Math.floor(rand('abs2', date) * (teachers.length - 1))) % teachers.length;
    return [
      { id: teachers[i].id, status: 'absent' },
      { id: teachers[j].id, status: 'leave' },
    ];
  }

  substitutionDay(branchId: string, date?: string): SubstitutionDay {
    const d = date ?? this.today;
    const day = weekday(d);
    const out: SubstitutionDay = {
      date: d,
      weekday: day,
      closed_reason: null,
      absent: [],
      lessons: [],
    };
    if (branchId !== BRANCH) return out;
    if (day === 0 || day === 6) {
      out.closed_reason = 'weekly_off';
      return out;
    }
    const absent = this.absentOn(d);
    const slots = this.effectiveSlots(d, (s) => s.weekday === day);
    for (const a of absent) {
      const mine = slots.filter((s) => s.employee_id === a.id);
      out.absent.push({
        employee_id: a.id,
        full_name: this.name(this.staff, a.id),
        status: a.status,
        lessons: mine.length,
        covered: mine.filter((s) => this.subs.has(`${s.id}|${d}`)).length,
      });
    }
    out.absent.sort((a, b) => a.full_name.localeCompare(b.full_name));
    for (const s of slots) {
      const away = absent.some((a) => a.id === s.employee_id);
      const sub = this.subs.get(`${s.id}|${d}`) ?? null;
      if (away || sub)
        out.lessons.push({ slot: s, teacher_absent: away, substitution: sub } as DayLesson);
    }
    return out;
  }

  private lesson(slotId: string, date: string): Slot {
    const s = this.effectiveSlots(date, (x) => x.id === slotId)[0];
    if (!s || s.weekday !== weekday(date))
      throw fail(422, 'not_on_date', 'This lesson isn’t held on that date.');
    return s;
  }

  candidates(slotId: string, date: string): Candidate[] {
    const lesson = this.lesson(slotId, date);
    const absent = new Set(this.absentOn(date).map((a) => a.id));
    const day = this.effectiveSlots(date, (s) => s.weekday === lesson.weekday);
    const taken: Slot[] = [];
    for (const s of day) {
      const sub = this.subs.get(`${s.id}|${date}`);
      if (sub && s.id !== lesson.id) taken.push({ ...s, employee_id: sub.substitute_employee_id });
      else if (!sub) taken.push(s);
    }
    const out = this.staff
      .filter((t) => t.teaches && !absent.has(t.id) && t.id !== lesson.employee_id)
      .map((t) => {
        const mine = taken.filter((s) => s.employee_id === t.id);
        return {
          employee_id: t.id,
          full_name: t.full_name,
          free: !mine.some((s) => overlaps(s, lesson)),
          teaches_subject: this.assignments.some(
            (a) => a.employee_id === t.id && a.subject_id === lesson.subject_id,
          ),
          periods_today: mine.length,
        };
      });
    return out.sort(
      (a, b) =>
        Number(b.free) - Number(a.free) ||
        Number(b.teaches_subject) - Number(a.teaches_subject) ||
        a.periods_today - b.periods_today,
    );
  }

  substitute(req: SubstituteRequest): SubstitutionDay {
    const lesson = this.lesson(req.slot_id, req.date);
    const c = this.candidates(req.slot_id, req.date).find(
      (x) => x.employee_id === req.substitute_employee_id,
    );
    if (!c) throw fail(422, 'validation', 'Pick a teacher who is present that day.');
    if (!c.free)
      throw fail(409, 'substitute_busy', `${c.full_name} teaches another lesson at that time.`);
    this.subs.set(`${lesson.id}|${req.date}`, {
      id: `subst-${++this.seq}`,
      date: req.date,
      slot: lesson,
      original_employee_id: lesson.employee_id,
      original_employee_name: lesson.employee_name,
      substitute_employee_id: c.employee_id,
      substitute_employee_name: c.full_name,
      reason: req.reason ?? null,
    });
    return this.substitutionDay(BRANCH, req.date);
  }

  removeSubstitution(id: string): SubstitutionDay {
    const entry = [...this.subs.entries()].find(([, s]) => s.id === id);
    if (!entry) throw fail(404, 'not_found', 'Substitution not found.');
    this.subs.delete(entry[0]);
    return this.substitutionDay(BRANCH, entry[1].date);
  }
}
