import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { HttpErrorResponse } from '@angular/common/http';
import type {
  Building,
  CalendarEvent,
  Department,
  Designation,
  EventInput,
  NumberSequence,
  Room,
  Setting,
  WeeklyOffs,
} from './setup.models';
import { sequencePreview } from './setup.models';

/** In-memory calendar, infrastructure, settings and sequences for demo mode. */
const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

let seq = 900;
const id = (p: string) => `${p}-${++seq}`;

const now = new Date();
const ym = (dOffset: number) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const DEFAULTS: Omit<Setting, 'source'>[] = [
  {
    key: 'attendance.mode',
    description: 'Take attendance once a day or per period.',
    value: 'daily',
    branch_level: true,
  },
  {
    key: 'attendance.late_after_minutes',
    description: 'Minutes after start when a student counts as late.',
    value: 15,
    branch_level: true,
  },
  {
    key: 'academics.roll_number_format',
    description: 'Roll numbers: sequential in the section, or alphabetical by name.',
    value: 'sequential',
    branch_level: false,
  },
  {
    key: 'students.admission_number_format',
    description: 'Template for admission numbers; {seq} is the number sequence.',
    value: '{seq}',
    branch_level: false,
  },
  {
    key: 'exams.grading_scale',
    description: 'Default grading scale for report cards.',
    value: {
      type: 'percentage',
      bands: [
        { min: 90, grade: 'A+' },
        { min: 80, grade: 'A' },
        { min: 70, grade: 'B' },
        { min: 60, grade: 'C' },
        { min: 50, grade: 'D' },
        { min: 0, grade: 'F' },
      ],
    },
    branch_level: false,
  },
  {
    key: 'fees.late_fee_policy',
    description: 'Late fee after the due date.',
    value: { enabled: false, grace_days: 0, type: 'fixed', amount_minor: 0 },
    branch_level: true,
  },
  {
    key: 'fees.invoice_due_day',
    description: 'Day of month monthly invoices fall due.',
    value: 10,
    branch_level: true,
  },
  {
    key: 'fees.discount_stacking',
    description:
      'Several discounts on one invoice line: apply only the best one, or add them up to the cap.',
    value: 'stack_with_cap',
    branch_level: false,
  },
  {
    key: 'fees.discount_cap_percent',
    description: "With stacking, total discounts can't exceed this % of a line's gross amount.",
    value: 100,
    branch_level: false,
  },
  {
    key: 'school.week_start',
    description: 'First day of the school week.',
    value: 'monday',
    branch_level: false,
  },
];

export class SetupDemoBackend {
  events: CalendarEvent[] = [
    this.event('holiday', 'Quaid-e-Azam Day', ym(21), ym(21), null),
    this.event('vacation', 'Winter break', ym(24), ym(33), null),
    this.event('exam', 'Mid-term exams', ym(5), ym(9), 'b-main'),
    this.event('ptm', 'Parent–teacher meeting', ym(2), ym(2), 'b-main'),
    this.event('event', 'Annual sports day', ym(-3), ym(-3), null),
  ];
  weeklyOffs: Record<string, number[]> = { 'b-main': [0], 'b-north': [0, 6] };
  buildings: Building[] = [
    { id: 'bld-1', branch_id: 'b-main', name: 'Junior Block', floors: 2, room_count: 0 },
    { id: 'bld-2', branch_id: 'b-main', name: 'Senior Block', floors: 3, room_count: 0 },
  ];
  rooms: Room[] = [
    this.room('bld-1', 'Room 101', 'R101', 'classroom', 35),
    this.room('bld-1', 'Room 102', 'R102', 'classroom', 35),
    this.room('bld-2', 'Physics Lab', 'LAB-P', 'lab', 30),
    this.room('bld-2', 'Computer Lab', 'LAB-C', 'lab', 40),
    this.room(null, 'Main Hall', 'HALL', 'hall', 400),
  ];
  departments: Department[] = [
    { id: 'dep-1', name: 'Administration', code: 'ADMIN', head_employee_id: null },
    { id: 'dep-2', name: 'Academics', code: 'ACAD', head_employee_id: null },
    { id: 'dep-3', name: 'Accounts', code: 'ACCT', head_employee_id: null },
    { id: 'dep-4', name: 'Support Staff', code: 'SUPPORT', head_employee_id: null },
  ];
  designations: Designation[] = [
    { id: 'des-1', name: 'Principal', code: 'PRINCIPAL', is_teaching: false },
    { id: 'des-2', name: 'Teacher', code: 'TEACHER', is_teaching: true },
    { id: 'des-3', name: 'Senior Teacher', code: 'SR_TEACHER', is_teaching: true },
    { id: 'des-4', name: 'Accountant', code: 'ACCOUNTANT', is_teaching: false },
    { id: 'des-5', name: 'Librarian', code: 'LIBRARIAN', is_teaching: false },
  ];
  overrides: Record<string, unknown> = { 'fees.invoice_due_day': 5 };
  branchOverrides: Record<string, Record<string, unknown>> = {
    'b-north': { 'attendance.mode': 'period' },
  };
  sequences: NumberSequence[] = [
    this.sequence('admission', 'GGS-', 1043, 5),
    this.sequence('invoice', 'INV-2026-', 4219, 5),
    this.sequence('receipt', 'RCT-', 3871, 6),
    this.sequence('employee', 'EMP-', 58, 4),
  ];

  constructor() {
    this.countRooms();
  }

  listEvents(from: string, to: string, branchId?: string): CalendarEvent[] {
    // The events demo's museum trip (ev-1), shown read-only like the API does (D069).
    // Dated today so it always falls in the month on screen.
    const day = todayIso();
    const school: CalendarEvent = {
      id: 'ev-1',
      branch_id: null,
      academic_year_id: null,
      type: 'event',
      title: 'Science museum trip',
      description: null,
      start_date: day,
      end_date: day,
      all_day: true,
      is_working_day: true,
      created_at: new Date().toISOString(),
      source: 'event',
      link: '/events/ev-1',
    };
    return [...this.events, school]
      .filter((e) => e.end_date >= from && e.start_date <= to)
      .filter((e) => !branchId || !e.branch_id || e.branch_id === branchId)
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }

  saveEvent(eid: string | null, input: EventInput): CalendarEvent {
    if (input.end_date < input.start_date)
      throw fail(422, 'invalid_range', 'The end date is before the start date.');
    if (eid) {
      const e = this.events.find((x) => x.id === eid)!;
      Object.assign(e, input, {
        branch_id: input.branch_id ?? null,
        description: input.description ?? null,
      });
      return { ...e };
    }
    const e: CalendarEvent = {
      ...this.event(
        input.type,
        input.title,
        input.start_date,
        input.end_date,
        input.branch_id ?? null,
      ),
      description: input.description ?? null,
      is_working_day: input.is_working_day,
    };
    this.events.push(e);
    return e;
  }

  deleteEvent(eid: string): void {
    this.events = this.events.filter((e) => e.id !== eid);
  }

  getWeeklyOffs(branchId: string): WeeklyOffs[] {
    return [{ branch_id: branchId, weekdays: this.weeklyOffs[branchId] ?? [0] }];
  }

  setWeeklyOffs(branchId: string, weekdays: number[]): WeeklyOffs {
    if (weekdays.length > 6)
      throw fail(422, 'no_working_days', 'At least one day a week must be a working day.');
    this.weeklyOffs[branchId] = [...weekdays].sort();
    return { branch_id: branchId, weekdays: this.weeklyOffs[branchId] };
  }

  list<K extends 'buildings' | 'rooms' | 'departments' | 'designations'>(
    kind: K,
    branchId?: string,
  ): this[K] {
    const all = this[kind] as { branch_id?: string }[];
    return all.filter(
      (x) => !branchId || !('branch_id' in x) || x.branch_id === branchId,
    ) as this[K];
  }

  save(
    kind: 'buildings' | 'rooms' | 'departments' | 'designations',
    rid: string | null,
    input: Record<string, unknown>,
  ): unknown {
    const list = this[kind] as unknown as Record<string, unknown>[];
    if (
      'code' in input &&
      list.some(
        (x) =>
          x['id'] !== rid &&
          String(x['code']).toUpperCase() === String(input['code']).toUpperCase(),
      )
    ) {
      throw fail(409, 'code_taken', 'This code is already used.');
    }
    let out: Record<string, unknown>;
    if (rid) {
      out = list.find((x) => x['id'] === rid)!;
      Object.assign(out, input);
    } else {
      out = {
        id: id(kind.slice(0, 3)),
        head_employee_id: null,
        room_count: 0,
        building_id: null,
        ...input,
      };
      list.push(out);
    }
    if (kind === 'rooms') {
      const b = this.buildings.find((x) => x.id === out['building_id']);
      out['building_name'] = b?.name;
    }
    this.countRooms();
    return { ...out };
  }

  remove(kind: 'buildings' | 'rooms' | 'departments' | 'designations', rid: string): void {
    if (kind === 'buildings' && this.rooms.some((r) => r.building_id === rid)) {
      throw fail(409, 'building_in_use', 'Move or delete its rooms first.');
    }
    (this as unknown as Record<string, { id: string }[]>)[kind] = (
      this[kind] as { id: string }[]
    ).filter((x) => x.id !== rid);
    this.countRooms();
  }

  listSettings(branchId?: string): Setting[] {
    return DEFAULTS.map((d) => {
      const b = branchId && d.branch_level ? this.branchOverrides[branchId]?.[d.key] : undefined;
      if (b !== undefined) return { ...d, value: b, source: 'branch' as const };
      if (this.overrides[d.key] !== undefined)
        return { ...d, value: this.overrides[d.key], source: 'school' as const };
      return { ...d, source: 'default' as const };
    });
  }

  putSetting(key: string, value: unknown, branchId?: string | null): void {
    if (branchId) (this.branchOverrides[branchId] ??= {})[key] = value;
    else this.overrides[key] = value;
  }

  resetSetting(key: string, branchId?: string | null): void {
    if (branchId) delete this.branchOverrides[branchId]?.[key];
    else delete this.overrides[key];
  }

  updateSequence(
    sid: string,
    u: Partial<Pick<NumberSequence, 'prefix' | 'padding' | 'next_value'>>,
  ): NumberSequence {
    const s = this.sequences.find((x) => x.id === sid)!;
    Object.assign(s, u);
    s.preview = sequencePreview(s.prefix, s.next_value, s.padding);
    return { ...s };
  }

  private countRooms(): void {
    for (const b of this.buildings)
      b.room_count = this.rooms.filter((r) => r.building_id === b.id).length;
  }

  private event(
    type: CalendarEvent['type'],
    title: string,
    start: string,
    end: string,
    branch: string | null,
  ): CalendarEvent {
    return {
      id: id('ev'),
      branch_id: branch,
      academic_year_id: null,
      type,
      title,
      description: null,
      start_date: start,
      end_date: end,
      all_day: true,
      is_working_day: type !== 'holiday' && type !== 'vacation',
      created_at: '2026-01-01T00:00:00Z',
    };
  }

  private room(
    building: string | null,
    name: string,
    code: string,
    type: Room['type'],
    capacity: number,
  ): Room {
    const b = this.buildings.find((x) => x.id === building);
    return {
      id: id('rm'),
      branch_id: 'b-main',
      building_id: building,
      building_name: b?.name,
      name,
      code,
      type,
      capacity,
    };
  }

  private sequence(kind: string, prefix: string, next: number, padding: number): NumberSequence {
    return {
      id: id('seq'),
      branch_id: null,
      academic_year_id: null,
      kind,
      prefix,
      next_value: next,
      padding,
      preview: sequencePreview(prefix, next, padding),
    };
  }
}
