import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayIso } from '../../../shared/ui/date-picker/date-utils';
import { TransportDemoBackend } from './transport.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};

describe('TransportDemoBackend', () => {
  let d: TransportDemoBackend;
  const today = todayIso();
  beforeEach(() => (d = new TransportDemoBackend()));

  it('lists routes with riders, seats and fee range', () => {
    const [a, b] = d.routeList('y-2627');
    expect([a.name, a.riders, a.capacity, a.min_fee_minor, a.max_fee_minor]).toEqual([
      'Route A — Gulberg',
      3,
      40,
      250000,
      300000,
    ]);
    expect([b.riders, b.capacity]).toEqual([2, 12]);
    expect(d.route('rt-a').stops!.map((s) => s.name)).toEqual([
      'Liberty Chowk',
      'Gulberg III',
      'Model Town Park',
    ]);
  });

  it('flags expired and soon-expiring documents', () => {
    const alerts = d.alerts();
    expect(alerts.map((a) => [a.name, a.document, a.expired])).toEqual([
      ['Naveed Akhtar', 'license', true],
      ['LEA 1234', 'insurance', true],
      ['Aslam Pervez', 'license', false],
      ['LEB 77', 'fitness', false],
    ]);
    expect(d.crewList().find((c) => c.name === 'Aslam Pervez')!.license_state).toBe('due');
  });

  it('enforces crew and vehicle rules', () => {
    expect(
      code(() =>
        d.addCrew({
          employee_id: 'em-aslam',
          role: 'driver',
          license_no: null,
          license_expiry: null,
          phone: null,
          notes: null,
        }),
      ),
    ).toBe('already_crew');
    expect(code(() => d.removeCrew('cr-aslam'))).toBe('crew_in_use');
    const bus = d.vehicleList().find((v) => v.reg_no === 'LEA 1234')!;
    expect(code(() => d.deleteVehicle(bus.id))).toBe('vehicle_in_use');
    const input = { ...bus, reg_no: 'lea  1234' };
    expect(code(() => d.createVehicle({ ...input, driver_id: null, conductor_id: null }))).toBe(
      'duplicate_reg_no',
    );
    expect(code(() => d.createVehicle({ ...input, reg_no: 'NEW 1', conductor_id: null }))).toBe(
      'crew_busy',
    );
    const retired = d.updateVehicle(bus.id, { ...bus, status: 'retired' });
    expect([retired.driver_name, retired.alerts.length]).toEqual(['', 0]);
  });

  it('assigns riders with overlap, capacity and year checks', () => {
    const base = {
      stop_id: 'sp-dha5',
      direction: 'both' as const,
      from_date: today,
      to_date: null,
    };
    expect(code(() => d.assign({ ...base, student_id: 'st-ali' }))).toBe('already_assigned');
    expect(code(() => d.assign({ ...base, student_id: 'st-bilal', from_date: '2030-01-01' }))).toBe(
      'outside_year',
    );
    const bilal = d.assign({ ...base, student_id: 'st-bilal' });
    expect([bilal.route_name, bilal.fee_minor, bilal.active]).toEqual([
      'Route B — DHA',
      350000,
      true,
    ]);
    expect(code(() => d.deleteStop('sp-dha5'))).toBe('stop_in_use');
    expect(code(() => d.deleteRoute('rt-b'))).toBe('route_in_use');
    expect(code(() => d.unassign(bilal.id))).toBe('assignment_started');
  });

  it('ends and changes rides, keeping history', () => {
    const moved = d.change('as-ali', {
      stop_id: 'sp-model',
      direction: 'both',
      from_date: addDays(today, 1),
    });
    expect([moved.stop_name, moved.active]).toEqual(['Model Town Park', false]);
    const rides = d.assignments({ student_id: 'st-ali' });
    expect(rides.map((r) => r.to_date)).toContain(today);
    expect(code(() => d.end('as-fatima', today))).toBe('already_ended');
    expect(code(() => d.end('as-sara', '2026-01-01'))).toBe('end_before_start');
    expect(d.end('as-sara', today).to_date).toBe(today);
  });

  it('builds trip rosters by direction and saves marks', () => {
    const pickup = d.boarding('rt-a', today, 'pickup');
    expect(pickup.entries.map((e) => e.student_name)).toEqual([
      'Ali Raza',
      'Sara Khan',
      'Hamza Iqbal',
    ]);
    const drop = d.boarding('rt-a', today, 'drop');
    expect(drop.entries.map((e) => e.student_name)).toEqual(['Ali Raza', 'Sara Khan']);
    expect(d.boarding('rt-a', addDays(today, -1), 'pickup')).toMatchObject({
      marked: true,
      boarded: 2,
      absent: 1,
    });
    expect(
      code(() =>
        d.markBoarding('rt-a', { date: addDays(today, 1), direction: 'pickup', records: [] }),
      ),
    ).toBe('future_day');
    expect(
      code(() =>
        d.markBoarding('rt-a', {
          date: today,
          direction: 'drop',
          records: [{ student_id: 'st-hamza', status: 'boarded' }],
        }),
      ),
    ).toBe('not_riding');
    const saved = d.markBoarding('rt-a', {
      date: today,
      direction: 'pickup',
      records: [
        { student_id: 'st-ali', status: 'boarded' },
        { student_id: 'st-sara', status: 'absent' },
      ],
    });
    expect([saved.marked, saved.boarded, saved.absent]).toEqual([true, 1, 1]);
  });

  it('copies last year’s routes into an empty year', () => {
    expect(code(() => d.copyRoutes('y-2627'))).toBe('routes_exist');
    const copied = d.copyRoutes('y-2728');
    expect(copied.map((r) => [r.name, r.stop_count, r.riders])).toEqual([
      ['Route A — Gulberg', 3, 0],
      ['Route B — DHA', 2, 0],
    ]);
  });

  it('gives a family their child’s ride, crew and recent boarding', () => {
    const ali = d.myTransport('st-ali');
    expect(ali.rides.length).toBe(1);
    expect(ali.rides[0].route_name).toBe('Route A — Gulberg');
    expect(ali.rides[0].driver_name).not.toBe('');
    expect(ali.boarding).toEqual([
      {
        date: addDays(todayIso(), -1),
        direction: 'pickup',
        status: 'boarded',
        route_name: 'Route A — Gulberg',
      },
    ]);
    expect(d.myTransport('st-sara').boarding[0].status).toBe('absent');
    expect(code(() => d.myTransport('st-hamza'))).toBe('not_found');
  });
});
