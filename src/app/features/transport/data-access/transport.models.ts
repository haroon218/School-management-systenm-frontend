import { toProblem } from '../../../core/http/api.models';
import type { BadgeTone } from '../../../shared/ui/badge/badge';
import { problemMessage } from '../../../core/http/problem';

export type CrewRole = 'driver' | 'conductor';
export type VehicleType = 'bus' | 'van' | 'coaster' | 'car' | 'other';
export type VehicleStatus = 'active' | 'maintenance' | 'retired';
export type RouteStatus = 'active' | 'inactive';
export type Direction = 'both' | 'pickup' | 'drop';
export type TripDirection = 'pickup' | 'drop';
export type BoardStatus = 'boarded' | 'absent';
export type ExpiryState = '' | 'ok' | 'due' | 'expired';

export interface Crew {
  id: string;
  employee_id: string;
  name: string;
  employee_code: string;
  branch_id: string;
  role: CrewRole;
  license_no: string | null;
  license_expiry: string | null;
  license_state?: ExpiryState;
  phone: string | null;
  notes: string | null;
  /** Registration numbers of the vehicles they serve. */
  vehicles: string;
  active: boolean;
}

export interface CrewInput {
  employee_id: string;
  role: CrewRole;
  license_no: string | null;
  license_expiry: string | null;
  phone: string | null;
  notes: string | null;
}

export interface Alert {
  kind: 'vehicle' | 'crew';
  id: string;
  name: string;
  document: 'insurance' | 'fitness' | 'permit' | 'license';
  expires_on: string;
  expired: boolean;
  days_left: number;
}

export interface Vehicle {
  id: string;
  branch_id: string;
  branch_name: string;
  reg_no: string;
  type: VehicleType;
  make_model: string | null;
  capacity: number;
  driver_id: string | null;
  driver_name: string;
  conductor_id: string | null;
  conductor_name: string;
  insurance_expiry: string | null;
  fitness_expiry: string | null;
  permit_expiry: string | null;
  gps_device_id: string | null;
  status: VehicleStatus;
  notes: string | null;
  routes: number;
  alerts: Alert[];
}

export interface VehicleInput {
  branch_id: string;
  reg_no: string;
  type: VehicleType;
  make_model: string | null;
  capacity: number;
  driver_id: string | null;
  conductor_id: string | null;
  insurance_expiry: string | null;
  fitness_expiry: string | null;
  permit_expiry: string | null;
  gps_device_id: string | null;
  status: VehicleStatus;
  notes: string | null;
}

export interface Stop {
  id: string;
  name: string;
  landmark: string | null;
  lat: number | null;
  lng: number | null;
  pickup_time: string | null;
  drop_time: string | null;
  /** Monthly transport fee for riders from this stop (D062). */
  fee_minor: number;
  sort: number;
}

export interface StopInput {
  name: string;
  landmark: string | null;
  lat: number | null;
  lng: number | null;
  pickup_time: string | null;
  drop_time: string | null;
  fee_minor: number;
}

export interface Route {
  id: string;
  branch_id: string;
  academic_year_id: string;
  year_name: string;
  name: string;
  code: string | null;
  vehicle_id: string | null;
  vehicle_reg: string;
  capacity: number;
  driver_name: string;
  status: RouteStatus;
  notes: string | null;
  stop_count: number;
  min_fee_minor: number;
  max_fee_minor: number;
  /** Riding today. */
  riders: number;
  stops?: Stop[];
}

export interface RouteInput {
  academic_year_id: string;
  name: string;
  code: string | null;
  vehicle_id: string | null;
  status: RouteStatus;
  notes: string | null;
}

export interface Assignment {
  id: string;
  branch_id: string;
  academic_year_id: string;
  student_id: string;
  student_name: string;
  admission_no: string;
  class_name: string;
  route_id: string;
  route_name: string;
  stop_id: string;
  stop_name: string;
  pickup_time: string | null;
  drop_time: string | null;
  fee_minor: number;
  direction: Direction;
  from_date: string;
  to_date: string | null;
  active: boolean;
}

export interface AssignInput {
  student_id: string;
  stop_id: string;
  direction: Direction;
  from_date: string;
  to_date: string | null;
}

export interface ChangeInput {
  stop_id: string;
  direction: Direction;
  from_date: string;
}

export interface AssignmentFilter {
  academic_year_id?: string;
  route_id?: string;
  student_id?: string;
  active_on?: string;
}

export interface BoardingEntry {
  student_id: string;
  student_name: string;
  admission_no: string;
  class_name: string;
  stop_name: string;
  stop_time: string | null;
  status: BoardStatus | null;
}

export interface Boarding {
  route_id: string;
  route_name: string;
  date: string;
  direction: TripDirection;
  marked: boolean;
  marked_at: string | null;
  marked_by_name?: string;
  boarded: number;
  absent: number;
  entries: BoardingEntry[];
}

export interface BoardingInput {
  date: string;
  direction: TripDirection;
  records: { student_id: string; status: BoardStatus }[];
}

/** A person found by the student / employee pickers. */
export interface Person {
  id: string;
  name: string;
  code: string;
  detail: string;
  branch_id: string;
}

export const VEHICLE_TYPE: Record<VehicleType, string> = {
  bus: 'Bus',
  van: 'Van',
  coaster: 'Coaster',
  car: 'Car',
  other: 'Other',
};

export const VEHICLE_STATUS: Record<VehicleStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  maintenance: { label: 'In maintenance', tone: 'warning' },
  retired: { label: 'Retired', tone: 'neutral' },
};

export const DIRECTION: Record<Direction, string> = {
  both: 'Both ways',
  pickup: 'Pick-up only',
  drop: 'Drop only',
};

export const DOCUMENT: Record<Alert['document'], string> = {
  insurance: 'Insurance',
  fitness: 'Fitness',
  permit: 'Route permit',
  license: 'Driving licence',
};

export const TR_ERRORS: Record<string, string> = {
  duplicate_reg_no: 'A vehicle with this registration number already exists.',
  already_crew: 'This employee is already on the transport crew.',
  crew_busy: 'This crew member already serves another vehicle.',
  crew_in_use: 'This crew member is on a vehicle; take them off it first.',
  vehicle_in_use: 'Routes use this vehicle; retire it instead, or move the routes first.',
  duplicate_route: 'A route with this name already exists this year.',
  year_closed: 'This academic year is closed.',
  no_previous_year: 'There’s no earlier academic year to copy routes from.',
  routes_exist: 'This year already has routes.',
  not_enrolled: 'The student isn’t enrolled in this route’s academic year.',
  other_branch: 'The student studies at another branch.',
  route_inactive: 'This route isn’t running.',
  already_assigned: 'The student already has transport on some of these days.',
  route_full: 'The vehicle is full on that day.',
  outside_year: 'Dates must fall inside the academic year.',
  end_before_start: 'Transport can’t end before it starts.',
  already_ended: 'This ride has already ended.',
  stop_in_use: 'Students are assigned to this stop; move them first.',
  route_in_use: 'Students ride this route; set it inactive instead.',
  not_riding: 'Some of these students don’t ride this trip.',
  future_day: 'Boarding can’t be marked for a future day.',
  assignment_started: 'This ride has started; end it instead.',
};

/** Expiry tone for a document date state. */
export function expiryTone(state: ExpiryState | undefined): BadgeTone {
  return state === 'expired' ? 'danger' : state === 'due' ? 'warning' : 'neutral';
}

/** "Expired 3 days ago" / "Expires today" / "Expires in 12 days". */
export function alertLabel(a: Pick<Alert, 'expired' | 'days_left'>): string {
  if (a.expired) {
    const d = -a.days_left;
    return d <= 1 ? 'Expired yesterday' : `Expired ${d} days ago`;
  }
  if (a.days_left === 0) return 'Expires today';
  return a.days_left === 1 ? 'Expires tomorrow' : `Expires in ${a.days_left} days`;
}

/** Fee range text in minor units for a route ("3,000" or "2,500–3,000" after the money pipe); returns the pair. */
export function feeRange(
  r: Pick<Route, 'min_fee_minor' | 'max_fee_minor' | 'stop_count'>,
): number[] {
  if (!r.stop_count) return [];
  return r.min_fee_minor === r.max_fee_minor
    ? [r.min_fee_minor]
    : [r.min_fee_minor, r.max_fee_minor];
}

/** Whether a rider with this direction travels on a trip. */
export function rides(direction: Direction, trip: TripDirection): boolean {
  return direction === 'both' || direction === trip;
}

/** A Google Maps link for a stop with coordinates. */
export function mapLink(s: Pick<Stop, 'lat' | 'lng'>): string | null {
  return s.lat === null || s.lng === null
    ? null
    : `https://www.google.com/maps?q=${s.lat},${s.lng}`;
}

/** A readable message for a failed transport call. */
export function trError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return problemMessage(p, { codes: TR_ERRORS, fallback: fallback });
}

/** A guardian's child (`GET /my/homework/children`). */
export interface Child {
  student_id: string;
  full_name: string;
}

/** A child's ride, with the bus and crew to call (`GET /my/transport`). */
export interface MyRide {
  route_name: string;
  stop_name: string;
  landmark: string | null;
  pickup_time: string | null;
  drop_time: string | null;
  direction: Direction;
  from_date: string;
  to_date: string | null;
  fee_minor: number;
  vehicle_reg: string;
  vehicle_type: string;
  driver_name: string;
  driver_phone: string;
  conductor_name: string;
  conductor_phone: string;
}

export interface MyTransport {
  rides: MyRide[];
  boarding: { date: string; direction: TripDirection; status: BoardStatus; route_name: string }[];
}
