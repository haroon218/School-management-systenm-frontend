import { describe, expect, it } from 'vitest';
import { HealthDemoBackend } from './health.demo';
import type { VisitInput } from './health.models';

const visit = (over: Partial<VisitInput> = {}): VisitInput => ({
  student_id: 'stu-2',
  complaint: 'Headache',
  temperature_dc: 375,
  treatment: null,
  medication_given: null,
  outcome: 'returned_to_class',
  guardian_informed: false,
  notes: 'Staff only',
  ...over,
});

describe('HealthDemoBackend', () => {
  it('records visits and flags students with alerts', () => {
    const d = new HealthDemoBackend();
    const v = d.recordVisit(visit({ student_id: 'stu-1' }));
    expect(v.has_alert).toBe(true);
    expect(d.visitList({ date: null, outcome: '', q: 'headache' }).map((x) => x.id)).toEqual([
      v.id,
    ]);
  });

  it('refuses to send a student home before a guardian is told', () => {
    const d = new HealthDemoBackend();
    expect(() => d.recordVisit(visit({ outcome: 'sent_home' }))).toThrow();
    expect(d.recordVisit(visit({ outcome: 'sent_home', guardian_informed: true })).outcome).toBe(
      'sent_home',
    );
  });

  it('rejects a duplicate vaccination dose', () => {
    const d = new HealthDemoBackend();
    expect(() =>
      d.addVaccination('stu-1', { vaccine: 'mmr', dose: '1', given_on: '2019-01-01', notes: null }),
    ).toThrow();
    const h = d.addVaccination('stu-1', {
      vaccine: 'MMR',
      dose: '2',
      given_on: '2019-01-01',
      notes: null,
    });
    expect(h.vaccinations).toHaveLength(3);
  });

  it('lists alerts and saves a profile', () => {
    const d = new HealthDemoBackend();
    expect(d.alerts('', '').map((r) => r.name)).toEqual(['Ahmed Khan', 'Hamza Qureshi']);
    d.saveProfile('stu-2', {
      allergies: ['Dust'],
      conditions: [],
      medications: null,
      dietary_notes: null,
      doctor_name: null,
      doctor_phone: null,
      emergency_notes: null,
    });
    expect(d.alerts('', 'dust').map((r) => r.name)).toEqual(['Noor Malik']);
  });

  it('hides staff notes from the family view', () => {
    const d = new HealthDemoBackend();
    d.recordVisit(visit({ student_id: 'stu-1' }));
    const v = d.myHealth('stu-1').visits[0];
    expect(v.notes).toBeUndefined();
    expect(v.attended_by_name).toBeUndefined();
    expect(() => d.myHealth('stu-2')).toThrow();
  });
});
