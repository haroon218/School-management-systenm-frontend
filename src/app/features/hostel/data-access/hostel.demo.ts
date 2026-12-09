import { HttpErrorResponse } from '@angular/common/http';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  AllocateInput,
  Allocation,
  AllocationFilter,
  Bed,
  Child,
  Hostel,
  HostelInput,
  MenuItem,
  MoveInput,
  MyMenu,
  MyStay,
  Outpass,
  OutpassFilter,
  OutpassInput,
  Visitor,
  VisitorFilter,
  VisitorInput,
  Person,
  Room,
  RoomInput,
} from './hostel.models';

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

/** Demo students with the gender the hostel type checks. */
const STUDENTS: (Person & { gender: string })[] = [
  { id: 'stu-1', name: 'Ahmed Khan', code: 'GGS-01000', detail: 'Class 1 A', gender: 'male' },
  { id: 'stu-2', name: 'Noor Malik', code: 'GGS-01001', detail: 'Class 1 A', gender: 'female' },
  { id: 'stu-3', name: 'Hamza Qureshi', code: 'GGS-01002', detail: 'Class 2 A', gender: 'male' },
  { id: 'stu-4', name: 'Inaya Qureshi', code: 'GGS-01003', detail: 'Class 2 B', gender: 'female' },
];
const STAFF: Person[] = [
  { id: 'emp-1', name: 'Bilal Ahmed', code: 'EMP-001', detail: 'PE teacher' },
  { id: 'emp-2', name: 'Sana Iqbal', code: 'EMP-002', detail: 'Science teacher' },
];
const PHONES: Record<string, string> = { 'emp-1': '+92 300 1234567', 'emp-2': '+92 301 7654321' };

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const covers = (a: { from_date: string; to_date: string | null }, day: string) =>
  a.from_date <= day && (!a.to_date || a.to_date >= day);
const overlaps = (
  a: { from_date: string; to_date: string | null },
  from: string,
  to: string | null,
) => a.from_date <= (to ?? '9999-12-31') && (a.to_date ?? '9999-12-31') >= from;

/** The local calendar day of an instant. */
const localDay = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const MEAL_ORDER = ['breakfast', 'lunch', 'snack', 'dinner'];

const fits = (type: string, gender: string) =>
  type === 'mixed' ||
  (type === 'boys' && gender === 'male') ||
  (type === 'girls' && gender === 'female');

type HostelRow = Omit<Hostel, 'rooms' | 'beds' | 'occupied' | 'room_list'>;
type RoomRow = Omit<Room, 'occupied'>;
type StayRow = Pick<
  Allocation,
  | 'id'
  | 'academic_year_id'
  | 'student_id'
  | 'room_id'
  | 'bed_no'
  | 'from_date'
  | 'to_date'
  | 'notes'
>;

/** In-memory hostel for the demo workspace (mirrors D070's rules). */
export class HostelDemoBackend {
  private seq = 100;
  private hostels: HostelRow[] = [];
  private rooms: RoomRow[] = [];
  private stays: StayRow[] = [];
  private menus = new Map<string, MenuItem[]>();
  private visitorLog: Visitor[] = [];
  private passes: Outpass[] = [];

  constructor() {
    const today = todayIso();
    this.addHostel('hs-1', 'Iqbal House', 'boys', 'emp-1');
    this.addHostel('hs-2', 'Fatima House', 'girls', 'emp-2');
    this.addRoom('rm-101', 'hs-1', 'Ground', '101', 2, 800000);
    this.addRoom('rm-102', 'hs-1', 'Ground', '102', 3, 600000);
    this.addRoom('rm-201', 'hs-1', 'First', '201', 4, 500000);
    this.addRoom('rm-g1', 'hs-2', 'Ground', 'G1', 2, 800000);
    this.stays.push(
      this.stay('st-1', 'stu-1', 'rm-101', 1, addDays(today, -60)),
      this.stay('st-2', 'stu-3', 'rm-101', 2, addDays(today, -30)),
      this.stay('st-3', 'stu-4', 'rm-g1', 1, addDays(today, -15)),
    );
    this.menus.set('hs-1', [
      { weekday: 1, meal: 'breakfast', items: 'Paratha, omelette, tea' },
      { weekday: 1, meal: 'lunch', items: 'Chicken pulao, raita' },
      { weekday: 1, meal: 'dinner', items: 'Daal chawal, salad' },
      { weekday: 5, meal: 'lunch', items: 'Biryani' },
    ]);
    this.visitorLog.push({
      id: 'vis-1',
      hostel_id: 'hs-1',
      hostel_name: 'Iqbal House',
      student_id: 'stu-3',
      student_name: 'Hamza Qureshi',
      visitor_name: 'Tariq Qureshi',
      relation: 'Father',
      phone: '+92 333 1112223',
      id_no: '',
      purpose: 'Bringing winter clothes',
      // Six minutes ago, but never before midnight, so it always counts as today's visitor.
      in_at: new Date(
        Math.max(Date.now() - 360_000, new Date().setHours(0, 0, 0, 0)),
      ).toISOString(),
      out_at: null,
      logged_by_name: 'Demo Admin',
    });
    this.passes.push(
      this.pass('op-1', 'stu-3', 'Family wedding', hoursFromNow(26), hoursFromNow(50), {
        status: 'requested',
        by_family: true,
        requested_by_name: 'Tariq Qureshi',
        escort_name: 'Tariq Qureshi',
      }),
      this.pass('op-2', 'stu-4', 'Dentist appointment', hoursFromNow(-5), hoursFromNow(-1), {
        status: 'out',
        decided_by_name: 'Demo Admin',
        left_at: hoursFromNow(-5),
      }),
    );
  }

  private pass(
    id: string,
    studentId: string,
    reason: string,
    outAt: string,
    inAt: string,
    extra: Partial<Outpass>,
  ): Outpass {
    const st = STUDENTS.find((x) => x.id === studentId)!;
    const stay = this.stays.find((x) => x.student_id === studentId && covers(x, localDay(outAt)));
    const h = this.hostels.find(
      (x) => x.id === this.rooms.find((r) => r.id === stay?.room_id)?.hostel_id,
    );
    if (!h) throw fail(422, 'not_resident', 'The student has no hostel bed on that day.');
    return {
      id,
      hostel_id: h.id,
      hostel_name: h.name,
      student_id: studentId,
      student_name: st.name,
      admission_no: st.code,
      reason,
      out_at: outAt,
      expected_in_at: inAt,
      escort_name: '',
      status: 'approved',
      by_family: false,
      requested_by_name: 'Demo Admin',
      decided_by_name: '',
      decided_at: null,
      decision_note: '',
      left_at: null,
      returned_at: null,
      overdue: false,
      created_at: new Date().toISOString(),
      ...extra,
    };
  }

  private addHostel(id: string, name: string, type: Hostel['type'], warden: string): void {
    this.hostels.push({
      id,
      branch_id: 'b-main',
      branch_name: 'Main Campus',
      name,
      type,
      warden_employee_id: warden,
      warden_name: STAFF.find((s) => s.id === warden)!.name,
      warden_phone: PHONES[warden],
      phone: '',
      address: '',
      notes: '',
      active: true,
      created_at: new Date().toISOString(),
    });
  }

  private addRoom(
    id: string,
    hostel: string,
    floor: string,
    no: string,
    cap: number,
    fee: number,
  ): void {
    this.rooms.push({
      id,
      hostel_id: hostel,
      floor,
      room_no: no,
      capacity: cap,
      fee_minor: fee,
      notes: '',
      active: true,
    });
  }

  private stay(id: string, student: string, room: string, bed: number, from: string): StayRow {
    return {
      id,
      academic_year_id: 'y-2627',
      student_id: student,
      room_id: room,
      bed_no: bed,
      from_date: from,
      to_date: null,
      notes: '',
    };
  }

  students(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(t)).map(
      ({ gender: _g, ...p }) => p,
    );
  }

  employees(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STAFF.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(t));
  }

  private roomOut(r: RoomRow, day = todayIso()): Room {
    return {
      ...r,
      occupied: this.stays.filter((s) => s.room_id === r.id && covers(s, day)).length,
    };
  }

  private hostelOut(h: HostelRow, withRooms = false): Hostel {
    const rooms = this.rooms.filter((r) => r.hostel_id === h.id);
    const live = rooms.filter((r) => r.active).map((r) => this.roomOut(r));
    return {
      ...h,
      rooms: live.length,
      beds: live.reduce((n, r) => n + r.capacity, 0),
      occupied: rooms.reduce((n, r) => n + this.roomOut(r).occupied, 0),
      ...(withRooms
        ? {
            room_list: rooms
              .map((r) => this.roomOut(r))
              .sort(
                (a, b) =>
                  Number(b.active) - Number(a.active) ||
                  a.room_no.length - b.room_no.length ||
                  a.room_no.localeCompare(b.room_no),
              ),
          }
        : {}),
    };
  }

  list(archived = false): Hostel[] {
    return this.hostels
      .filter((h) => archived || h.active)
      .map((h) => this.hostelOut(h))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  }

  get(id: string): Hostel {
    const h = this.hostels.find((x) => x.id === id);
    if (!h) throw fail(404, 'not_found', 'Hostel not found.');
    return this.hostelOut(h, true);
  }

  private checkHostel(input: HostelInput, except?: string): void {
    if (!input.name.trim()) throw fail(422, 'validation_failed', 'Give the hostel a name.');
    if (
      this.hostels.some(
        (h) => h.id !== except && h.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    )
      throw fail(409, 'duplicate_hostel', 'A hostel with this name already exists at the branch.');
  }

  private warden(id?: string | null) {
    const w = STAFF.find((s) => s.id === id);
    return {
      warden_employee_id: w?.id ?? null,
      warden_name: w?.name ?? '',
      warden_phone: w ? PHONES[w.id] : '',
    };
  }

  create(input: HostelInput): Hostel {
    this.checkHostel(input);
    const id = `hostel-${++this.seq}`;
    this.hostels.push({
      id,
      branch_id: input.branch_id,
      branch_name: 'Main Campus',
      name: input.name.trim(),
      type: input.type,
      ...this.warden(input.warden_employee_id),
      phone: input.phone ?? '',
      address: input.address ?? '',
      notes: input.notes ?? '',
      active: true,
      created_at: new Date().toISOString(),
    });
    return this.get(id);
  }

  private placedFrom(hostelId: string, day: string): StayRow[] {
    const rooms = new Set(this.rooms.filter((r) => r.hostel_id === hostelId).map((r) => r.id));
    return this.stays.filter((s) => rooms.has(s.room_id) && (s.to_date ?? '9999-12-31') >= day);
  }

  update(id: string, input: HostelInput): Hostel {
    const h = this.hostels.find((x) => x.id === id);
    if (!h) throw fail(404, 'not_found', 'Hostel not found.');
    this.checkHostel(input, id);
    const placed = this.placedFrom(id, todayIso());
    const active = input.active ?? true;
    if (h.active && !active && placed.length)
      throw fail(422, 'hostel_occupied', 'Students are placed here now or later.');
    if (
      input.type !== h.type &&
      placed.some((s) => !fits(input.type, STUDENTS.find((x) => x.id === s.student_id)!.gender))
    )
      throw fail(422, 'type_in_use', 'Students placed here don’t fit the new hostel type.');
    Object.assign(h, {
      name: input.name.trim(),
      type: input.type,
      ...this.warden(input.warden_employee_id),
      phone: input.phone ?? '',
      address: input.address ?? '',
      notes: input.notes ?? '',
      active,
    });
    return this.get(id);
  }

  remove(id: string): void {
    if (this.placedFrom(id, '0000-01-01').length)
      throw fail(409, 'hostel_in_use', 'Students have stayed here; archive the hostel instead.');
    this.rooms = this.rooms.filter((r) => r.hostel_id !== id);
    this.hostels = this.hostels.filter((h) => h.id !== id);
  }

  private checkRoom(hostelId: string, input: RoomInput, except?: string): void {
    if (!input.floor.trim() || !input.room_no.trim())
      throw fail(422, 'validation_failed', 'Give the floor and room number.');
    if (input.capacity < 1 || input.capacity > 30)
      throw fail(422, 'validation_failed', 'A room has 1 to 30 beds.');
    if (
      this.rooms.some(
        (r) =>
          r.hostel_id === hostelId &&
          r.id !== except &&
          r.room_no.toLowerCase() === input.room_no.trim().toLowerCase(),
      )
    )
      throw fail(409, 'duplicate_room', 'This hostel already has a room with this number.');
  }

  addRoomTo(hostelId: string, input: RoomInput): Room {
    this.get(hostelId);
    this.checkRoom(hostelId, input);
    const id = `room-${++this.seq}`;
    this.rooms.push({
      id,
      hostel_id: hostelId,
      floor: input.floor.trim(),
      room_no: input.room_no.trim(),
      capacity: input.capacity,
      fee_minor: input.fee_minor,
      notes: input.notes ?? '',
      active: true,
    });
    return this.roomOut(this.rooms.at(-1)!);
  }

  updateRoom(id: string, input: RoomInput): Room {
    const r = this.rooms.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Room not found.');
    this.checkRoom(r.hostel_id, input, id);
    const live = this.stays.filter(
      (s) => s.room_id === id && (s.to_date ?? '9999-12-31') >= todayIso(),
    );
    const top = Math.max(0, ...live.map((s) => s.bed_no));
    if (input.capacity < top)
      throw fail(422, 'capacity_in_use', 'A bed above the new capacity is taken.');
    if (input.active === false && top)
      throw fail(422, 'hostel_occupied', 'Students are placed here now or later.');
    Object.assign(r, {
      floor: input.floor.trim(),
      room_no: input.room_no.trim(),
      capacity: input.capacity,
      fee_minor: input.fee_minor,
      notes: input.notes ?? '',
      active: input.active ?? true,
    });
    return this.roomOut(r);
  }

  removeRoom(id: string): void {
    if (this.stays.some((s) => s.room_id === id))
      throw fail(409, 'room_in_use', 'Students have stayed in this room; archive it instead.');
    this.rooms = this.rooms.filter((r) => r.id !== id);
  }

  beds(roomId: string, day = todayIso()): Bed[] {
    const r = this.rooms.find((x) => x.id === roomId);
    if (!r) throw fail(404, 'not_found', 'Room not found.');
    return Array.from({ length: r.capacity }, (_, i) => {
      const s = this.stays.find(
        (x) => x.room_id === roomId && x.bed_no === i + 1 && covers(x, day),
      );
      const st = STUDENTS.find((x) => x.id === s?.student_id);
      return {
        bed_no: i + 1,
        allocation_id: s?.id ?? null,
        student_id: s?.student_id ?? null,
        student_name: st?.name ?? '',
        admission_no: st?.code ?? '',
        class_name: st?.detail ?? '',
        to_date: s?.to_date ?? null,
      };
    });
  }

  private out(s: StayRow): Allocation {
    const r = this.rooms.find((x) => x.id === s.room_id)!;
    const h = this.hostels.find((x) => x.id === r.hostel_id)!;
    const st = STUDENTS.find((x) => x.id === s.student_id)!;
    return {
      ...s,
      student_name: st.name,
      admission_no: st.code,
      gender: st.gender,
      class_name: st.detail,
      hostel_id: h.id,
      hostel_name: h.name,
      room_no: r.room_no,
      floor: r.floor,
      fee_minor: r.fee_minor,
      active: covers(s, todayIso()),
    };
  }

  allocations(f: AllocationFilter): Allocation[] {
    const q = f.q?.trim().toLowerCase() ?? '';
    return this.stays
      .map((s) => this.out(s))
      .filter(
        (a) =>
          (!f.hostel_id || a.hostel_id === f.hostel_id) &&
          (!f.student_id || a.student_id === f.student_id) &&
          (!f.active_on || covers(a, f.active_on)) &&
          (!q || `${a.student_name} ${a.admission_no}`.toLowerCase().includes(q)),
      )
      .sort(
        (a, b) =>
          a.hostel_name.localeCompare(b.hostel_name) ||
          a.room_no.localeCompare(b.room_no) ||
          a.bed_no - b.bed_no ||
          a.from_date.localeCompare(b.from_date),
      );
  }

  private place(
    studentId: string,
    yearId: string,
    roomId: string,
    bed: number | undefined,
    from: string,
    to: string | null,
    except?: string,
  ): StayRow {
    const r = this.rooms.find((x) => x.id === roomId);
    if (!r) throw fail(422, 'validation_failed', 'Choose a room.');
    const h = this.hostels.find((x) => x.id === r.hostel_id)!;
    if (!r.active || !h.active) throw fail(422, 'room_inactive', 'The room or hostel is archived.');
    const st = STUDENTS.find((x) => x.id === studentId);
    if (!st) throw fail(422, 'not_enrolled', 'The student isn’t enrolled in this academic year.');
    if (!fits(h.type, st.gender))
      throw fail(422, 'wrong_hostel', 'This hostel doesn’t take this student.');
    if (to && to < from)
      throw fail(422, 'validation_failed', 'The last day can’t be before the first day.');
    if (
      this.stays.some((s) => s.id !== except && s.student_id === studentId && overlaps(s, from, to))
    )
      throw fail(
        409,
        'already_allocated',
        'The student already has a hostel bed on some of these days.',
      );
    const busy = this.stays
      .filter((s) => s.id !== except && s.room_id === roomId && overlaps(s, from, to))
      .map((s) => s.bed_no);
    let b = bed;
    if (!b) {
      b = Array.from({ length: r.capacity }, (_, i) => i + 1).find((n) => !busy.includes(n));
      if (!b)
        throw fail(422, 'room_full', 'Every bed in this room is taken on some of these days.');
    } else if (b < 1 || b > r.capacity) {
      throw fail(422, 'validation_failed', 'Choose a bed between 1 and the room’s capacity.');
    } else if (busy.includes(b)) {
      throw fail(409, 'bed_taken', 'Someone else has this bed on some of these days.');
    }
    const s = {
      ...this.stay(`stay-${++this.seq}`, studentId, roomId, b, from),
      academic_year_id: yearId,
      to_date: to,
    };
    this.stays.push(s);
    return s;
  }

  allocate(input: AllocateInput): Allocation {
    return this.out(
      this.place(
        input.student_id,
        input.academic_year_id,
        input.room_id,
        input.bed_no,
        input.from_date,
        input.to_date ?? null,
      ),
    );
  }

  private find(id: string): StayRow {
    const s = this.stays.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Allocation not found.');
    return s;
  }

  end(id: string, toDate: string): Allocation {
    const s = this.find(id);
    if (toDate < s.from_date)
      throw fail(422, 'validation_failed', 'The last day can’t be before the first day.');
    if (s.to_date && s.to_date < todayIso())
      throw fail(422, 'already_ended', 'This stay has already ended.');
    s.to_date = toDate;
    return this.out(s);
  }

  move(id: string, input: MoveInput): Allocation {
    const s = this.find(id);
    if (input.from_date <= s.from_date)
      throw fail(422, 'validation_failed', 'The move must start after the stay began.');
    if (s.to_date && s.to_date < input.from_date)
      throw fail(422, 'already_ended', 'This stay has already ended.');
    const before = s.to_date;
    s.to_date = addDays(input.from_date, -1);
    try {
      return this.out(
        this.place(
          s.student_id,
          s.academic_year_id,
          input.room_id,
          input.bed_no,
          input.from_date,
          before,
          id,
        ),
      );
    } catch (e) {
      s.to_date = before;
      throw e;
    }
  }

  unallocate(id: string): void {
    const s = this.find(id);
    if (s.from_date <= todayIso())
      throw fail(422, 'already_started', 'This stay has started; end it instead.');
    this.stays = this.stays.filter((x) => x.id !== id);
  }

  myChildren(): Child[] {
    return [{ student_id: 'stu-1', full_name: 'Ahmed Khan' }];
  }

  mine(studentId: string): MyStay[] {
    if (studentId !== 'stu-1') throw fail(404, 'not_found', 'Student not found.');
    return this.stays
      .filter((s) => s.student_id === studentId && (s.to_date ?? '9999-12-31') >= todayIso())
      .map((s) => {
        const a = this.out(s);
        const h = this.hostels.find((x) => x.id === a.hostel_id)!;
        return {
          id: a.id,
          hostel_name: a.hostel_name,
          hostel_phone: h.phone,
          address: h.address,
          room_no: a.room_no,
          floor: a.floor,
          bed_no: a.bed_no,
          from_date: a.from_date,
          to_date: a.to_date,
          warden_name: h.warden_name,
          warden_phone: h.warden_phone,
        };
      });
  }

  // ── Hostel life (D071) ──

  menu(hostelId: string): MenuItem[] {
    this.get(hostelId);
    return [...(this.menus.get(hostelId) ?? [])].sort(
      (a, b) => a.weekday - b.weekday || MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal),
    );
  }

  setMenu(hostelId: string, items: MenuItem[]): MenuItem[] {
    this.get(hostelId);
    const keys = new Set(items.map((i) => `${i.weekday}-${i.meal}`));
    if (keys.size !== items.length)
      throw fail(422, 'validation_failed', 'Each day and meal can appear only once.');
    this.menus.set(
      hostelId,
      items
        .map((i) => ({ ...i, items: i.items.trim().replace(/\s+/g, ' ') }))
        .filter((i) => i.items),
    );
    return this.menu(hostelId);
  }

  private hostelOf(studentId: string, day: string) {
    const stay = this.stays.find((x) => x.student_id === studentId && covers(x, day));
    const room = this.rooms.find((r) => r.id === stay?.room_id);
    return this.hostels.find((h) => h.id === room?.hostel_id);
  }

  myMenu(studentId: string): MyMenu | null {
    if (studentId !== 'stu-1') throw fail(404, 'not_found', 'Student not found.');
    const h = this.hostelOf(studentId, todayIso());
    return h ? { hostel_id: h.id, hostel_name: h.name, items: this.menu(h.id) } : null;
  }

  visitors(f: VisitorFilter): Visitor[] {
    return this.visitorLog
      .filter(
        (v) =>
          (!f.hostel_id || v.hostel_id === f.hostel_id) &&
          (!f.date || localDay(v.in_at) === f.date) &&
          (!f.inside || !v.out_at),
      )
      .sort((a, b) => b.in_at.localeCompare(a.in_at));
  }

  logVisitor(input: VisitorInput): Visitor {
    const h = this.hostels.find((x) => x.id === input.hostel_id);
    if (!h) throw fail(422, 'validation_failed', 'Choose a hostel.');
    if (!input.visitor_name.trim())
      throw fail(422, 'validation_failed', 'Give the visitor’s name.');
    let student = '';
    if (input.student_id) {
      if (this.hostelOf(input.student_id, todayIso())?.id !== h.id)
        throw fail(422, 'not_resident', 'The student doesn’t stay in this hostel.');
      student = STUDENTS.find((x) => x.id === input.student_id)!.name;
    }
    const v: Visitor = {
      id: `visit-${++this.seq}`,
      hostel_id: h.id,
      hostel_name: h.name,
      student_id: input.student_id ?? null,
      student_name: student,
      visitor_name: input.visitor_name.trim(),
      relation: input.relation ?? '',
      phone: input.phone ?? '',
      id_no: input.id_no ?? '',
      purpose: input.purpose ?? '',
      in_at: new Date().toISOString(),
      out_at: null,
      logged_by_name: 'Demo Admin',
    };
    this.visitorLog.push(v);
    return v;
  }

  visitorOut(id: string): Visitor {
    const v = this.visitorLog.find((x) => x.id === id);
    if (!v) throw fail(404, 'not_found', 'Visitor not found.');
    if (v.out_at) throw fail(422, 'already_out', 'This visitor has already left.');
    v.out_at = new Date().toISOString();
    return v;
  }

  private passOut(o: Outpass): Outpass {
    return { ...o, overdue: o.status === 'out' && Date.parse(o.expected_in_at) < Date.now() };
  }

  outpasses(f: OutpassFilter): Outpass[] {
    if (f.student_id && !STUDENTS.some((s) => s.id === f.student_id))
      throw fail(404, 'not_found', 'Student not found.');
    const open = ['requested', 'approved', 'out'];
    return this.passes
      .filter(
        (o) =>
          (!f.hostel_id || o.hostel_id === f.hostel_id) &&
          (!f.student_id || o.student_id === f.student_id) &&
          (!f.status || (f.status === 'open' ? open.includes(o.status) : o.status === f.status)),
      )
      .map((o) => this.passOut(o))
      .sort(
        (a, b) =>
          Number(b.status === 'requested') - Number(a.status === 'requested') ||
          b.out_at.localeCompare(a.out_at),
      );
  }

  issueOutpass(input: OutpassInput, family: boolean): Outpass {
    if (!input.reason.trim()) throw fail(422, 'validation_failed', 'Give a reason.');
    if (Date.parse(input.expected_in_at) <= Date.parse(input.out_at))
      throw fail(422, 'validation_failed', 'The return must be after leaving.');
    if (family && input.student_id !== 'stu-1') throw fail(404, 'not_found', 'Student not found.');
    const live = ['requested', 'approved', 'out'];
    if (
      this.passes.some(
        (o) =>
          o.student_id === input.student_id &&
          live.includes(o.status) &&
          o.out_at < input.expected_in_at &&
          o.expected_in_at > input.out_at,
      )
    )
      throw fail(
        409,
        'outpass_overlap',
        'The student already has an out-pass for some of this time.',
      );
    const o = this.pass(
      `pass-${++this.seq}`,
      input.student_id,
      input.reason.trim(),
      input.out_at,
      input.expected_in_at,
      family
        ? {
            status: 'requested',
            by_family: true,
            requested_by_name: 'Demo Guardian',
            escort_name: input.escort_name ?? '',
          }
        : {
            decided_by_name: 'Demo Admin',
            decided_at: new Date().toISOString(),
            escort_name: input.escort_name ?? '',
          },
    );
    this.passes.push(o);
    return this.passOut(o);
  }

  stepOutpass(id: string, action: 'approve' | 'reject' | 'out' | 'in' | 'cancel', note?: string) {
    const o = this.passes.find((x) => x.id === id);
    if (!o) throw fail(404, 'not_found', 'Out-pass not found.');
    const next = (
      {
        approve: o.status === 'requested' && 'approved',
        reject: o.status === 'requested' && 'rejected',
        out: o.status === 'approved' && 'out',
        in: o.status === 'out' && 'returned',
        cancel: (o.status === 'requested' || o.status === 'approved') && 'cancelled',
      } as const
    )[action];
    if (!next) throw fail(422, 'outpass_state', 'The out-pass can’t do that now.');
    const now = new Date().toISOString();
    o.status = next;
    if (action === 'approve' || action === 'reject') {
      o.decided_by_name = 'Demo Admin';
      o.decided_at = now;
    }
    if (note) o.decision_note = note;
    if (action === 'out') o.left_at = now;
    if (action === 'in') o.returned_at = now;
    return this.passOut(o);
  }
}
