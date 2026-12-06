import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import {
  rides,
  type Alert,
  type AssignInput,
  type Assignment,
  type AssignmentFilter,
  type Boarding,
  type BoardingInput,
  type BoardStatus,
  type ChangeInput,
  type Crew,
  type CrewInput,
  type ExpiryState,
  type MyTransport,
  type Person,
  type Route,
  type RouteInput,
  type Stop,
  type StopInput,
  type TripDirection,
  type Vehicle,
  type VehicleInput,
} from './transport.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const BRANCHES: Record<string, string> = { 'b-main': 'Main Campus', 'b-north': 'North Campus' };
const YEARS: Record<
  string,
  { name: string; branch: string; start: string; end: string; closed?: boolean }
> = {
  'y-2526': {
    name: '2025–26',
    branch: 'b-main',
    start: '2025-04-01',
    end: '2026-03-31',
    closed: true,
  },
  'y-2627': { name: '2026–27', branch: 'b-main', start: '2026-04-01', end: '2027-03-31' },
  'y-2728': { name: '2027–28', branch: 'b-main', start: '2027-04-01', end: '2028-03-31' },
  'y-2627n': { name: '2026–27', branch: 'b-north', start: '2026-04-01', end: '2027-03-31' },
};
const ALERT_DAYS = 30;

const EMPLOYEES: Person[] = [
  { id: 'em-aslam', name: 'Aslam Pervez', code: 'EMP-0011', detail: 'Driver', branch_id: 'b-main' },
  {
    id: 'em-bashir',
    name: 'Bashir Ahmed',
    code: 'EMP-0012',
    detail: 'Conductor',
    branch_id: 'b-main',
  },
  { id: 'em-karim', name: 'Karim Shah', code: 'EMP-0013', detail: 'Driver', branch_id: 'b-main' },
  {
    id: 'em-naveed',
    name: 'Naveed Akhtar',
    code: 'EMP-0014',
    detail: 'Driver',
    branch_id: 'b-main',
  },
  {
    id: 'em-tariq',
    name: 'Tariq Mehmood',
    code: 'EMP-0015',
    detail: 'Helper',
    branch_id: 'b-main',
  },
];

/** Students enrolled in 2026–27 at the main campus. */
const STUDENTS: Person[] = [
  { id: 'st-ali', name: 'Ali Raza', code: 'ADM-0001', detail: 'Grade 5 A', branch_id: 'b-main' },
  { id: 'st-sara', name: 'Sara Khan', code: 'ADM-0002', detail: 'Grade 5 A', branch_id: 'b-main' },
  {
    id: 'st-hamza',
    name: 'Hamza Iqbal',
    code: 'ADM-0003',
    detail: 'Grade 4 B',
    branch_id: 'b-main',
  },
  { id: 'st-zara', name: 'Zara Ahmed', code: 'ADM-0004', detail: 'Grade 6 A', branch_id: 'b-main' },
  {
    id: 'st-omar',
    name: 'Omar Farooq',
    code: 'ADM-0005',
    detail: 'Grade 3 A',
    branch_id: 'b-main',
  },
  {
    id: 'st-fatima',
    name: 'Fatima Noor',
    code: 'ADM-0006',
    detail: 'Grade 2 B',
    branch_id: 'b-main',
  },
  {
    id: 'st-bilal',
    name: 'Bilal Hassan',
    code: 'ADM-0007',
    detail: 'Grade 7 A',
    branch_id: 'b-main',
  },
];

interface RouteRow extends Omit<
  Route,
  | 'vehicle_reg'
  | 'capacity'
  | 'driver_name'
  | 'year_name'
  | 'stop_count'
  | 'min_fee_minor'
  | 'max_fee_minor'
  | 'riders'
  | 'stops'
> {
  stops: Stop[];
}

interface TripRow {
  route_id: string;
  date: string;
  direction: TripDirection;
  marked_at: string;
  marks: Record<string, BoardStatus>;
}

let seq = 100;
const nid = (p: string) => `${p}-${++seq}`;

/** In-memory transport office for demo mode, following D061/D062. */
export class TransportDemoBackend {
  private readonly today = todayIso();
  private readonly crew: Crew[];
  private readonly vehicles: Omit<
    Vehicle,
    'driver_name' | 'conductor_name' | 'routes' | 'alerts' | 'branch_name'
  >[];
  private readonly routes: RouteRow[];
  private readonly rides: Omit<
    Assignment,
    | 'active'
    | 'student_name'
    | 'admission_no'
    | 'class_name'
    | 'route_name'
    | 'stop_name'
    | 'pickup_time'
    | 'drop_time'
    | 'fee_minor'
    | 'branch_id'
    | 'academic_year_id'
  >[];
  private readonly trips: TripRow[] = [];

  constructor() {
    const d = (n: number) => addDays(this.today, n);
    const crew = (id: string, emp: string, role: Crew['role'], extra: Partial<Crew> = {}): Crew => {
      const e = EMPLOYEES.find((x) => x.id === emp)!;
      return {
        id,
        employee_id: emp,
        name: e.name,
        employee_code: e.code,
        branch_id: e.branch_id,
        role,
        license_no: null,
        license_expiry: null,
        phone: null,
        notes: null,
        vehicles: '',
        active: true,
        ...extra,
      };
    };
    this.crew = [
      crew('cr-aslam', 'em-aslam', 'driver', {
        license_no: 'LHR-88123',
        license_expiry: d(12),
        phone: '+92 300 1112233',
      }),
      crew('cr-bashir', 'em-bashir', 'conductor', { phone: '+92 301 4445566' }),
      crew('cr-karim', 'em-karim', 'driver', {
        license_no: 'LHR-55410',
        license_expiry: d(420),
        phone: '+92 302 7778899',
      }),
      crew('cr-naveed', 'em-naveed', 'driver', { license_no: 'LHR-30017', license_expiry: d(-6) }),
    ];
    const v = (
      id: string,
      reg: string,
      type: Vehicle['type'],
      cap: number,
      extra: Partial<Vehicle>,
    ) => ({
      id,
      branch_id: 'b-main',
      reg_no: reg,
      type,
      make_model: null,
      capacity: cap,
      driver_id: null,
      conductor_id: null,
      insurance_expiry: null,
      fitness_expiry: null,
      permit_expiry: null,
      gps_device_id: null,
      status: 'active' as const,
      notes: null,
      ...extra,
    });
    this.vehicles = [
      v('ve-bus', 'LEA 1234', 'bus', 40, {
        make_model: 'Hino AK',
        driver_id: 'cr-aslam',
        conductor_id: 'cr-bashir',
        insurance_expiry: d(-3),
        fitness_expiry: d(140),
        permit_expiry: d(200),
      }),
      v('ve-van', 'LEB 77', 'van', 12, {
        make_model: 'Toyota Hiace',
        driver_id: 'cr-karim',
        insurance_expiry: d(300),
        fitness_expiry: d(20),
      }),
      v('ve-coaster', 'LEC 500', 'coaster', 26, {
        make_model: 'Toyota Coaster',
        status: 'maintenance',
        insurance_expiry: d(90),
      }),
    ];
    const stop = (
      id: string,
      name: string,
      sort: number,
      pickup: string,
      drop: string,
      fee: number,
      extra: Partial<Stop> = {},
    ): Stop => ({
      id,
      name,
      landmark: null,
      lat: null,
      lng: null,
      pickup_time: pickup,
      drop_time: drop,
      fee_minor: fee,
      sort,
      ...extra,
    });
    this.routes = [
      {
        id: 'rt-a',
        branch_id: 'b-main',
        academic_year_id: 'y-2627',
        name: 'Route A — Gulberg',
        code: 'A',
        vehicle_id: 've-bus',
        status: 'active',
        notes: null,
        stops: [
          stop('sp-liberty', 'Liberty Chowk', 1, '07:00', '14:40', 300000, {
            landmark: 'Near the roundabout',
            lat: 31.5102,
            lng: 74.3441,
          }),
          stop('sp-gulberg', 'Gulberg III', 2, '07:10', '14:30', 280000),
          stop('sp-model', 'Model Town Park', 3, '07:25', '14:15', 250000, {
            lat: 31.4834,
            lng: 74.3227,
          }),
        ],
      },
      {
        id: 'rt-b',
        branch_id: 'b-main',
        academic_year_id: 'y-2627',
        name: 'Route B — DHA',
        code: 'B',
        vehicle_id: 've-van',
        status: 'active',
        notes: null,
        stops: [
          stop('sp-dha5', 'DHA Phase 5', 1, '07:05', '14:35', 350000),
          stop('sp-dha3', 'DHA Phase 3', 2, '07:15', '14:25', 320000),
        ],
      },
    ];
    const start = '2026-04-01';
    this.rides = [
      {
        id: 'as-ali',
        student_id: 'st-ali',
        route_id: 'rt-a',
        stop_id: 'sp-liberty',
        direction: 'both',
        from_date: start,
        to_date: null,
      },
      {
        id: 'as-sara',
        student_id: 'st-sara',
        route_id: 'rt-a',
        stop_id: 'sp-gulberg',
        direction: 'both',
        from_date: start,
        to_date: null,
      },
      {
        id: 'as-hamza',
        student_id: 'st-hamza',
        route_id: 'rt-a',
        stop_id: 'sp-model',
        direction: 'pickup',
        from_date: start,
        to_date: null,
      },
      {
        id: 'as-zara',
        student_id: 'st-zara',
        route_id: 'rt-b',
        stop_id: 'sp-dha5',
        direction: 'both',
        from_date: start,
        to_date: null,
      },
      {
        id: 'as-omar',
        student_id: 'st-omar',
        route_id: 'rt-b',
        stop_id: 'sp-dha3',
        direction: 'drop',
        from_date: start,
        to_date: null,
      },
      {
        id: 'as-fatima',
        student_id: 'st-fatima',
        route_id: 'rt-a',
        stop_id: 'sp-model',
        direction: 'both',
        from_date: start,
        to_date: d(-20),
      },
    ];
    // Yesterday's pick-up on Route A was marked.
    this.trips.push({
      route_id: 'rt-a',
      date: d(-1),
      direction: 'pickup',
      marked_at: `${d(-1)}T07:40:00Z`,
      marks: { 'st-ali': 'boarded', 'st-sara': 'absent', 'st-hamza': 'boarded' },
    });
  }

  // ── Helpers ──

  private state(date: string | null): ExpiryState {
    if (!date) return '';
    if (date < this.today) return 'expired';
    return date <= addDays(this.today, ALERT_DAYS) ? 'due' : 'ok';
  }

  private alert(
    kind: Alert['kind'],
    id: string,
    name: string,
    doc: Alert['document'],
    date: string | null,
    days = ALERT_DAYS,
  ): Alert | null {
    if (!date || date > addDays(this.today, days)) return null;
    const left = Math.round((Date.parse(date) - Date.parse(this.today)) / 86_400_000);
    return { kind, id, name, document: doc, expires_on: date, expired: left < 0, days_left: left };
  }

  private crewOut(c: Crew): Crew {
    const regs = this.vehicles
      .filter((v) => v.status !== 'retired' && (v.driver_id === c.id || v.conductor_id === c.id))
      .map((v) => v.reg_no);
    return { ...c, vehicles: regs.join(', '), license_state: this.state(c.license_expiry) };
  }

  private vehicleOut(v: (typeof this.vehicles)[number]): Vehicle {
    const name = (id: string | null) => this.crew.find((c) => c.id === id)?.name ?? '';
    const alerts =
      v.status === 'retired'
        ? []
        : (
            [
              ['insurance', v.insurance_expiry],
              ['fitness', v.fitness_expiry],
              ['permit', v.permit_expiry],
            ] as const
          )
            .map(([doc, date]) => this.alert('vehicle', v.id, v.reg_no, doc, date))
            .filter((a): a is Alert => !!a);
    return {
      ...v,
      branch_name: BRANCHES[v.branch_id],
      driver_name: v.status === 'retired' ? '' : name(v.driver_id),
      conductor_name: v.status === 'retired' ? '' : name(v.conductor_id),
      routes: this.routes.filter((r) => r.vehicle_id === v.id).length,
      alerts,
    };
  }

  private active(a: { from_date: string; to_date: string | null }, day: string): boolean {
    return a.from_date <= day && (a.to_date === null || a.to_date >= day);
  }

  private riders(routeId: string, day: string): number {
    return this.rides.filter((a) => a.route_id === routeId && this.active(a, day)).length;
  }

  private routeOut(r: RouteRow, withStops = false): Route {
    const v = this.vehicles.find((x) => x.id === r.vehicle_id && x.status !== 'retired');
    const fees = r.stops.map((s) => s.fee_minor);
    const { stops, ...rest } = r;
    return {
      ...rest,
      year_name: YEARS[r.academic_year_id]?.name ?? '',
      vehicle_reg: v?.reg_no ?? '',
      capacity: v?.capacity ?? 0,
      driver_name: v ? (this.crew.find((c) => c.id === v.driver_id)?.name ?? '') : '',
      stop_count: stops.length,
      min_fee_minor: fees.length ? Math.min(...fees) : 0,
      max_fee_minor: fees.length ? Math.max(...fees) : 0,
      riders: this.riders(r.id, this.today),
      ...(withStops ? { stops: [...stops].sort((a, b) => a.sort - b.sort) } : {}),
    };
  }

  private findRoute(id: string): RouteRow {
    const r = this.routes.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Route not found.');
    return r;
  }

  private findStop(id: string): { route: RouteRow; stop: Stop } {
    for (const route of this.routes) {
      const stop = route.stops.find((s) => s.id === id);
      if (stop) return { route, stop };
    }
    throw fail(404, 'not_found', 'Stop not found.');
  }

  private rideOut(a: (typeof this.rides)[number]): Assignment {
    const s = STUDENTS.find((x) => x.id === a.student_id)!;
    const r = this.findRoute(a.route_id);
    const st = r.stops.find((x) => x.id === a.stop_id)!;
    return {
      ...a,
      branch_id: r.branch_id,
      academic_year_id: r.academic_year_id,
      student_name: s.name,
      admission_no: s.code,
      class_name: s.detail,
      route_name: r.name,
      stop_name: st.name,
      pickup_time: st.pickup_time,
      drop_time: st.drop_time,
      fee_minor: st.fee_minor,
      active: this.active(a, this.today),
    };
  }

  // ── People ──

  employees(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return EMPLOYEES.filter(
      (e) => !t || e.name.toLowerCase().includes(t) || e.code.toLowerCase().includes(t),
    );
  }

  students(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter(
      (e) => !t || e.name.toLowerCase().includes(t) || e.code.toLowerCase().includes(t),
    );
  }

  // ── Crew ──

  crewList(role = ''): Crew[] {
    return this.crew
      .filter((c) => !role || c.role === role)
      .map((c) => this.crewOut(c))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  addCrew(input: CrewInput): Crew {
    if (this.crew.some((c) => c.employee_id === input.employee_id))
      throw fail(409, 'already_crew', 'This employee is already on the transport crew.');
    const e = EMPLOYEES.find((x) => x.id === input.employee_id);
    if (!e) throw fail(404, 'not_found', 'Employee not found.');
    const c: Crew = {
      id: nid('cr'),
      name: e.name,
      employee_code: e.code,
      branch_id: e.branch_id,
      vehicles: '',
      active: true,
      ...input,
    };
    this.crew.push(c);
    return this.crewOut(c);
  }

  updateCrew(id: string, input: CrewInput): Crew {
    const c = this.crew.find((x) => x.id === id);
    if (!c) throw fail(404, 'not_found', 'Crew member not found.');
    if (input.role !== c.role && this.crewOut(c).vehicles)
      throw fail(409, 'crew_in_use', 'This crew member is on a vehicle; take them off it first.');
    Object.assign(c, { ...input, employee_id: c.employee_id });
    return this.crewOut(c);
  }

  removeCrew(id: string): void {
    const c = this.crew.find((x) => x.id === id);
    if (!c) throw fail(404, 'not_found', 'Crew member not found.');
    if (this.crewOut(c).vehicles)
      throw fail(409, 'crew_in_use', 'This crew member is on a vehicle; take them off it first.');
    this.crew.splice(this.crew.indexOf(c), 1);
  }

  // ── Vehicles ──

  vehicleList(): Vehicle[] {
    return this.vehicles
      .map((v) => this.vehicleOut(v))
      .sort(
        (a, b) =>
          (a.status === 'retired' ? 1 : 0) - (b.status === 'retired' ? 1 : 0) ||
          a.reg_no.localeCompare(b.reg_no),
      );
  }

  private checkVehicle(input: VehicleInput, id?: string): VehicleInput {
    const reg = input.reg_no.trim().replace(/\s+/g, ' ').toUpperCase();
    if (this.vehicles.some((v) => v.id !== id && v.reg_no === reg))
      throw fail(
        409,
        'duplicate_reg_no',
        'A vehicle with this registration number already exists.',
      );
    if (input.status !== 'retired') {
      for (const [cid, role] of [
        [input.driver_id, 'driver'],
        [input.conductor_id, 'conductor'],
      ] as const) {
        if (!cid) continue;
        const c = this.crew.find((x) => x.id === cid);
        if (!c || c.role !== role)
          throw fail(422, 'validation_failed', `Choose a ${role} from the crew list.`);
        if (
          this.vehicles.some(
            (v) =>
              v.id !== id &&
              v.status !== 'retired' &&
              (v.driver_id === cid || v.conductor_id === cid),
          )
        )
          throw fail(409, 'crew_busy', 'This crew member already serves another vehicle.');
      }
    }
    return {
      ...input,
      reg_no: reg,
      driver_id: input.status === 'retired' ? null : input.driver_id,
      conductor_id: input.status === 'retired' ? null : input.conductor_id,
    };
  }

  createVehicle(input: VehicleInput): Vehicle {
    const v = { id: nid('ve'), ...this.checkVehicle(input) };
    this.vehicles.push(v);
    return this.vehicleOut(v);
  }

  updateVehicle(id: string, input: VehicleInput): Vehicle {
    const v = this.vehicles.find((x) => x.id === id);
    if (!v) throw fail(404, 'not_found', 'Vehicle not found.');
    Object.assign(v, this.checkVehicle(input, id));
    return this.vehicleOut(v);
  }

  deleteVehicle(id: string): void {
    const i = this.vehicles.findIndex((x) => x.id === id);
    if (i < 0) throw fail(404, 'not_found', 'Vehicle not found.');
    if (this.routes.some((r) => r.vehicle_id === id))
      throw fail(
        409,
        'vehicle_in_use',
        'Routes use this vehicle; retire it instead, or move the routes first.',
      );
    this.vehicles.splice(i, 1);
  }

  alerts(days = ALERT_DAYS): Alert[] {
    const out: Alert[] = [];
    for (const v of this.vehicles) {
      if (v.status === 'retired') continue;
      for (const [doc, date] of [
        ['insurance', v.insurance_expiry],
        ['fitness', v.fitness_expiry],
        ['permit', v.permit_expiry],
      ] as const) {
        const a = this.alert('vehicle', v.id, v.reg_no, doc, date, days);
        if (a) out.push(a);
      }
    }
    for (const c of this.crew) {
      if (c.role !== 'driver') continue;
      const a = this.alert('crew', c.id, c.name, 'license', c.license_expiry, days);
      if (a) out.push(a);
    }
    return out.sort((a, b) => a.expires_on.localeCompare(b.expires_on));
  }

  // ── Routes and stops ──

  routeList(yearId = ''): Route[] {
    return this.routes
      .filter((r) => !yearId || r.academic_year_id === yearId)
      .map((r) => this.routeOut(r))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  route(id: string): Route {
    return this.routeOut(this.findRoute(id), true);
  }

  private checkRoute(input: RouteInput, id?: string): void {
    const y = YEARS[input.academic_year_id];
    if (!y) throw fail(404, 'not_found', 'Academic year not found.');
    if (y.closed) throw fail(422, 'year_closed', 'This academic year is closed.');
    const name = input.name.trim().toLowerCase();
    if (
      this.routes.some(
        (r) =>
          r.id !== id &&
          r.academic_year_id === input.academic_year_id &&
          r.name.toLowerCase() === name,
      )
    )
      throw fail(409, 'duplicate_route', 'A route with this name already exists this year.');
    if (
      input.vehicle_id &&
      this.vehicles.find((v) => v.id === input.vehicle_id)?.status === 'retired'
    )
      throw fail(422, 'validation_failed', 'A retired vehicle can’t serve a route.');
  }

  createRoute(input: RouteInput): Route {
    this.checkRoute(input);
    const r: RouteRow = {
      id: nid('rt'),
      branch_id: YEARS[input.academic_year_id].branch,
      ...input,
      name: input.name.trim(),
      stops: [],
    };
    this.routes.push(r);
    return this.route(r.id);
  }

  updateRoute(id: string, input: RouteInput): Route {
    const r = this.findRoute(id);
    this.checkRoute({ ...input, academic_year_id: r.academic_year_id }, id);
    Object.assign(r, { ...input, academic_year_id: r.academic_year_id, name: input.name.trim() });
    return this.route(id);
  }

  deleteRoute(id: string): void {
    const r = this.findRoute(id);
    if (this.rides.some((a) => a.route_id === id) || this.trips.some((t) => t.route_id === id))
      throw fail(409, 'route_in_use', 'Students ride this route; set it inactive instead.');
    this.routes.splice(this.routes.indexOf(r), 1);
  }

  copyRoutes(yearId: string): Route[] {
    const y = YEARS[yearId];
    if (!y) throw fail(404, 'not_found', 'Academic year not found.');
    if (this.routes.some((r) => r.academic_year_id === yearId))
      throw fail(409, 'routes_exist', 'This year already has routes.');
    const prev = Object.entries(YEARS)
      .filter(([, p]) => p.branch === y.branch && p.start < y.start)
      .sort((a, b) => b[1].start.localeCompare(a[1].start))[0];
    const from = prev ? this.routes.filter((r) => r.academic_year_id === prev[0]) : [];
    if (!from.length)
      throw fail(422, 'no_previous_year', 'There’s no earlier academic year to copy routes from.');
    for (const r of from) {
      const retired = this.vehicles.find((v) => v.id === r.vehicle_id)?.status === 'retired';
      this.routes.push({
        ...r,
        id: nid('rt'),
        academic_year_id: yearId,
        vehicle_id: retired ? null : r.vehicle_id,
        stops: r.stops.map((s) => ({ ...s, id: nid('sp') })),
      });
    }
    return this.routeList(yearId);
  }

  addStop(routeId: string, input: StopInput): Route {
    const r = this.findRoute(routeId);
    r.stops.push({ id: nid('sp'), sort: Math.max(0, ...r.stops.map((s) => s.sort)) + 1, ...input });
    return this.route(routeId);
  }

  updateStop(id: string, input: StopInput): Route {
    const { route, stop } = this.findStop(id);
    Object.assign(stop, input);
    return this.route(route.id);
  }

  deleteStop(id: string): Route {
    const { route, stop } = this.findStop(id);
    if (this.rides.some((a) => a.stop_id === id))
      throw fail(409, 'stop_in_use', 'Students are assigned to this stop; move them first.');
    route.stops.splice(route.stops.indexOf(stop), 1);
    return this.route(route.id);
  }

  orderStops(routeId: string, ids: string[]): Route {
    const r = this.findRoute(routeId);
    if (ids.length !== r.stops.length || !r.stops.every((s) => ids.includes(s.id)))
      throw fail(422, 'stop_order', 'List every stop of the route exactly once.');
    ids.forEach((sid, i) => (r.stops.find((s) => s.id === sid)!.sort = i + 1));
    return this.route(routeId);
  }

  // ── Assignments ──

  assignments(f: AssignmentFilter): Assignment[] {
    return this.rides
      .filter(
        (a) =>
          (!f.route_id || a.route_id === f.route_id) &&
          (!f.student_id || a.student_id === f.student_id) &&
          (!f.academic_year_id ||
            this.findRoute(a.route_id).academic_year_id === f.academic_year_id) &&
          (!f.active_on || this.active(a, f.active_on)),
      )
      .map((a) => this.rideOut(a))
      .sort(
        (a, b) =>
          a.route_name.localeCompare(b.route_name) ||
          a.stop_name.localeCompare(b.stop_name) ||
          a.student_name.localeCompare(b.student_name) ||
          a.from_date.localeCompare(b.from_date),
      );
  }

  private place(
    studentId: string,
    stopId: string,
    direction: AssignInput['direction'],
    from: string,
    to: string | null,
    except?: string,
  ): string {
    const { route, stop } = this.findStop(stopId);
    const y = YEARS[route.academic_year_id];
    if (y.closed) throw fail(422, 'year_closed', 'This academic year is closed.');
    if (route.status !== 'active') throw fail(422, 'route_inactive', 'This route isn’t running.');
    if (route.academic_year_id !== 'y-2627' || !STUDENTS.some((s) => s.id === studentId))
      throw fail(422, 'not_enrolled', 'The student isn’t enrolled in this route’s academic year.');
    if (to && to < from)
      throw fail(422, 'end_before_start', 'Transport can’t end before it starts.');
    if (from < y.start || from > y.end || (to && to > y.end))
      throw fail(
        422,
        'outside_year',
        'Transport dates must fall inside the route’s academic year.',
      );
    const overlap = this.rides.some(
      (a) =>
        a.id !== except &&
        a.student_id === studentId &&
        this.findRoute(a.route_id).academic_year_id === route.academic_year_id &&
        a.from_date <= (to ?? '9999-12-31') &&
        (a.to_date === null || a.to_date >= from),
    );
    if (overlap)
      throw fail(
        409,
        'already_assigned',
        'The student already has transport on some of these days.',
      );
    const cap = this.routeOut(route).capacity;
    if (cap > 0 && this.riders(route.id, from) >= cap)
      throw fail(422, 'route_full', 'The route’s vehicle is full on that day.');
    const id = nid('as');
    this.rides.push({
      id,
      student_id: studentId,
      route_id: route.id,
      stop_id: stop.id,
      direction,
      from_date: from,
      to_date: to,
    });
    return id;
  }

  private ride(id: string) {
    const a = this.rides.find((x) => x.id === id);
    if (!a) throw fail(404, 'not_found', 'Transport assignment not found.');
    return a;
  }

  assign(input: AssignInput): Assignment {
    const id = this.place(
      input.student_id,
      input.stop_id,
      input.direction,
      input.from_date,
      input.to_date,
    );
    return this.rideOut(this.ride(id));
  }

  end(id: string, to: string): Assignment {
    const a = this.ride(id);
    if (to < a.from_date)
      throw fail(422, 'end_before_start', 'Transport can’t end before it starts.');
    if (a.to_date && a.to_date < this.today)
      throw fail(409, 'already_ended', 'This assignment has already ended.');
    a.to_date = to;
    return this.rideOut(a);
  }

  change(id: string, input: ChangeInput): Assignment {
    const a = this.ride(id);
    if (input.from_date <= a.from_date)
      throw fail(422, 'validation_failed', 'Change from a day after the current ride starts.');
    if (a.to_date && a.to_date < input.from_date)
      throw fail(409, 'already_ended', 'This assignment has already ended.');
    const before = a.to_date;
    a.to_date = addDays(input.from_date, -1);
    try {
      return this.rideOut(
        this.ride(
          this.place(a.student_id, input.stop_id, input.direction, input.from_date, before, id),
        ),
      );
    } catch (e) {
      a.to_date = before;
      throw e;
    }
  }

  unassign(id: string): void {
    const a = this.ride(id);
    if (a.from_date <= this.today)
      throw fail(409, 'assignment_started', 'This assignment has started; end it instead.');
    this.rides.splice(this.rides.indexOf(a), 1);
  }

  // ── Boarding ──

  boarding(routeId: string, date: string, dir: TripDirection): Boarding {
    const r = this.findRoute(routeId);
    const trip = this.trips.find(
      (t) => t.route_id === routeId && t.date === date && t.direction === dir,
    );
    const out: Boarding = {
      route_id: r.id,
      route_name: r.name,
      date,
      direction: dir,
      marked: !!trip,
      marked_at: trip?.marked_at ?? null,
      marked_by_name: trip ? 'Demo Admin' : undefined,
      boarded: 0,
      absent: 0,
      entries: [],
    };
    const roster = this.assignments({ route_id: routeId, active_on: date }).filter((a) =>
      rides(a.direction, dir),
    );
    const sorted = [...roster].sort(
      (a, b) =>
        (r.stops.find((s) => s.id === a.stop_id)?.sort ?? 0) -
          (r.stops.find((s) => s.id === b.stop_id)?.sort ?? 0) ||
        a.student_name.localeCompare(b.student_name),
    );
    for (const a of sorted) {
      const status = trip?.marks[a.student_id] ?? null;
      if (status === 'boarded') out.boarded++;
      if (status === 'absent') out.absent++;
      out.entries.push({
        student_id: a.student_id,
        student_name: a.student_name,
        admission_no: a.admission_no,
        class_name: a.class_name,
        stop_name: a.stop_name,
        stop_time: dir === 'pickup' ? a.pickup_time : a.drop_time,
        status,
      });
    }
    return out;
  }

  markBoarding(routeId: string, input: BoardingInput): Boarding {
    if (input.date > this.today)
      throw fail(422, 'future_day', 'Boarding can’t be marked for a future day.');
    const riding = new Set(
      this.boarding(routeId, input.date, input.direction).entries.map((e) => e.student_id),
    );
    if (input.records.some((r) => !riding.has(r.student_id)))
      throw fail(
        422,
        'not_riding',
        'These students don’t ride this route in that direction that day.',
      );
    let trip = this.trips.find(
      (t) => t.route_id === routeId && t.date === input.date && t.direction === input.direction,
    );
    if (!trip) {
      trip = {
        route_id: routeId,
        date: input.date,
        direction: input.direction,
        marked_at: '',
        marks: {},
      };
      this.trips.push(trip);
    }
    trip.marked_at = new Date().toISOString();
    for (const r of input.records) trip.marks[r.student_id] = r.status;
    return this.boarding(routeId, input.date, input.direction);
  }

  // ── Families ──

  myChildren(): { student_id: string; full_name: string }[] {
    return [
      { student_id: 'st-ali', full_name: 'Ali Raza' },
      { student_id: 'st-sara', full_name: 'Sara Khan' },
    ];
  }

  myTransport(studentId: string): MyTransport {
    if (!this.myChildren().some((c) => c.student_id === studentId))
      throw fail(404, 'not_found', 'Student not found.');
    const phone = (id: string | null) => this.crew.find((c) => c.employee_id === id || c.id === id);
    const rides = this.rides
      .filter((a) => a.student_id === studentId && (a.to_date === null || a.to_date >= this.today))
      .map((a) => {
        const r = this.findRoute(a.route_id);
        const st = r.stops.find((x) => x.id === a.stop_id)!;
        const v = this.vehicles.find((x) => x.id === r.vehicle_id);
        const driver = phone(v?.driver_id ?? null);
        const conductor = phone(v?.conductor_id ?? null);
        return {
          route_name: r.name,
          stop_name: st.name,
          landmark: st.landmark,
          pickup_time: st.pickup_time,
          drop_time: st.drop_time,
          direction: a.direction,
          from_date: a.from_date,
          to_date: a.to_date,
          fee_minor: st.fee_minor,
          vehicle_reg: v?.reg_no ?? '',
          vehicle_type: v?.type ?? '',
          driver_name: driver?.name ?? '',
          driver_phone: driver?.phone ?? '',
          conductor_name: conductor?.name ?? '',
          conductor_phone: conductor?.phone ?? '',
        };
      });
    const boarding = this.trips
      .filter((t) => studentId in t.marks)
      .map((t) => ({
        date: t.date,
        direction: t.direction,
        status: t.marks[studentId],
        route_name: this.findRoute(t.route_id).name,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
    return { rides, boarding };
  }
}
