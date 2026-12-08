/** E3 (D096): sessions, date sheet checks, seating plans and the invigilation roster. */

export interface Session {
  name: string;
  start: string;
  end: string;
}

export type CheckKind =
  | 'same_day'
  | 'room_capacity'
  | 'room_busy'
  | 'no_time'
  | 'no_invigilator'
  | 'seating_short'
  | 'unseated';

export interface DateSheetCheck {
  kind: CheckKind;
  message: string;
  paper_ids: string[];
}

export const CHECK_LABEL: Record<CheckKind, string> = {
  same_day: 'Two papers a day',
  room_capacity: 'Room over capacity',
  room_busy: 'Room double-booked',
  no_time: 'No time',
  no_invigilator: 'No invigilator',
  seating_short: 'Not enough seats',
  unseated: 'Students without a seat',
};

export type SeatOrder = 'roll' | 'name' | 'admission';

export interface SeatingOptions {
  mix: boolean;
  gap: boolean;
  order: SeatOrder;
}

export interface Seat {
  seat_no: number;
  row: number;
  col: number;
  enrollment_id: string;
  student_id: string;
  full_name: string;
  admission_no: string;
  roll_no: string;
  class_id: string;
  class_name: string;
  section_name: string;
}

export interface SeatingRoom {
  room_id: string;
  name: string;
  code: string;
  capacity: number | null;
  rows: number;
  cols: number;
  usable: number;
  seats: Seat[];
}

export interface Seating {
  options: SeatingOptions;
  rooms: SeatingRoom[];
  students: number;
  seated: number;
  editable: boolean;
}

export interface SeatingRoomInput {
  room_id: string;
  rows: number;
  cols: number;
}

export interface Duty {
  room_id: string;
  room_name: string;
  students: number;
  staff: { id: string; name: string }[];
}

export interface Sitting {
  date: string;
  start: string;
  end: string;
  papers: string[];
  rooms: Duty[];
}

export interface StaffLoad {
  employee_id: string;
  full_name: string;
  duties: number;
}

export interface Roster {
  sittings: Sitting[];
  load: StaffLoad[];
  short?: number;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Client copy of the API's session checks, by row. */
export function sessionErrors(list: Session[]): Record<number, string> {
  const out: Record<number, string> = {};
  const seen = new Set<string>();
  list.forEach((s, i) => {
    const name = s.name.trim().toLowerCase();
    if (!name || name.length > 30) out[i] = 'Name the session (up to 30 characters).';
    else if (seen.has(name)) out[i] = 'Two sessions have this name.';
    else if (!HHMM.test(s.start) || !HHMM.test(s.end)) out[i] = 'Give a start and an end time.';
    else if (s.end <= s.start) out[i] = 'A session must end after it starts.';
    else {
      const clash = list
        .slice(0, i)
        .find((o) => HHMM.test(o.start) && HHMM.test(o.end) && o.start < s.end && s.start < o.end);
      if (clash) out[i] = `Overlaps ${clash.name || 'another session'}.`;
    }
    seen.add(name);
  });
  if (list.length > 4) out[4] = 'Keep to four sessions a day.';
  return out;
}

/** The session a paper's times match, if any. */
export function sessionOf(
  sessions: Session[],
  start: string | null | undefined,
  end: string | null | undefined,
): Session | undefined {
  return sessions.find((s) => s.start === start && s.end === end);
}

/** A sensible grid for a room: six seats a row (fewer in small rooms), enough rows for its capacity. */
export function defaultGrid(capacity: number | null): { rows: number; cols: number } {
  if (!capacity) return { rows: 5, cols: 6 };
  const cols = capacity >= 30 ? 6 : capacity >= 12 ? 4 : 2;
  return { rows: Math.min(50, Math.max(1, Math.ceil(capacity / cols))), cols };
}

/** Seats in fill order: down each column, column by column; with gaps only odd columns. */
export function usableSeats(rows: number, cols: number, gap: boolean): [number, number][] {
  const out: [number, number][] = [];
  for (let c = 1; c <= cols; c++) {
    if (gap && c % 2 === 0) continue;
    for (let r = 1; r <= rows; r++) out.push([r, c]);
  }
  return out;
}

export interface SeatPlaced<T> {
  room: string;
  student: T;
  row: number;
  col: number;
  seat_no: number;
}

/**
 * The API's generator: students in class order; with mix, each column takes the next class with students
 * left, so neighbours sit different papers. Returns the placements and how many didn't fit.
 */
export function arrangeSeats<T extends { class_id: string }>(
  rooms: { id: string; rows: number; cols: number }[],
  students: T[],
  mix: boolean,
  gap: boolean,
): { placed: SeatPlaced<T>[]; short: number } {
  const order: string[] = [];
  const queues = new Map<string, T[]>();
  for (const s of students) {
    if (!queues.has(s.class_id)) {
      order.push(s.class_id);
      queues.set(s.class_id, []);
    }
    queues.get(s.class_id)!.push(s);
  }
  const flat = [...students];
  const placed: SeatPlaced<T>[] = [];
  let next = 0;
  for (const r of rooms) {
    const seats = usableSeats(r.rows, r.cols, gap);
    let i = 0;
    while (i < seats.length) {
      if (placed.length === students.length) return { placed, short: 0 };
      const col = seats[i][1];
      let j = i;
      while (j < seats.length && seats[j][1] === col) j++;
      let take: T[];
      if (!mix || order.length < 2) take = flat;
      else {
        let cls = '';
        for (let t = 0; t < order.length; t++) {
          const c = order[(next + t) % order.length];
          if (queues.get(c)!.length) {
            cls = c;
            next = (next + t + 1) % order.length;
            break;
          }
        }
        take = queues.get(cls) ?? [];
      }
      for (let k = i; k < j && take.length; k++) {
        const s = take.shift()!;
        if (take !== flat) flat.splice(flat.indexOf(s), 1);
        placed.push({
          room: r.id,
          student: s,
          row: seats[k][0],
          col: seats[k][1],
          seat_no: (seats[k][0] - 1) * r.cols + seats[k][1],
        });
      }
      i = j;
    }
  }
  return { placed, short: students.length - placed.length };
}

/** A room's seats as rows × columns (null = empty). */
export function seatGrid(room: Pick<SeatingRoom, 'rows' | 'cols' | 'seats'>): (Seat | null)[][] {
  const grid: (Seat | null)[][] = Array.from({ length: room.rows }, () =>
    Array<Seat | null>(room.cols).fill(null),
  );
  for (const s of room.seats) {
    if (s.row <= room.rows && s.col <= room.cols) grid[s.row - 1][s.col - 1] = s;
  }
  return grid;
}

export interface DoorLine {
  label: string;
  count: number;
  rolls: string;
  seats: string;
}

/** The list pinned on a room's door: per class and section, how many, which rolls and which seats. */
export function doorList(room: Pick<SeatingRoom, 'seats'>): DoorLine[] {
  const groups = new Map<string, Seat[]>();
  for (const s of room.seats) {
    const k = `${s.class_name}${s.section_name ? ' ' + s.section_name : ''}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  return [...groups].map(([label, list]) => {
    const rolls = list
      .map((s) => s.roll_no)
      .filter(Boolean)
      .sort((a, b) => a.padStart(12, '0').localeCompare(b.padStart(12, '0')));
    const nos = list.map((s) => s.seat_no).sort((a, b) => a - b);
    return {
      label,
      count: list.length,
      rolls: rolls.length ? (rolls.length > 1 ? `${rolls[0]}–${rolls.at(-1)}` : rolls[0]) : '—',
      seats: nos.length > 1 ? `${nos[0]}–${nos.at(-1)}` : String(nos[0] ?? '—'),
    };
  });
}

/** Up to four soft tints so neighbouring classes look different on a room chart (tokens only). */
export const CLASS_TINTS = ['bg-primary-50', 'bg-success-soft', 'bg-warning-soft', 'bg-info-soft'];

export function tintFor(classIds: string[], id: string): string {
  const i = classIds.indexOf(id);
  return i < 0 ? 'bg-surface-2' : CLASS_TINTS[i % CLASS_TINTS.length];
}
