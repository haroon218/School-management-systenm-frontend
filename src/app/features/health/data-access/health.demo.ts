import { HttpErrorResponse } from '@angular/common/http';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  AlertRow,
  Child,
  ClassOption,
  Health,
  Person,
  ProfileInput,
  Vaccination,
  VaccinationInput,
  Visit,
  VisitFilter,
  VisitInput,
} from './health.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

interface Kid extends Person {
  class_id: string;
  class_name: string;
  section: string;
  blood: string;
}

/** Same ids and names as the Students demo, so the profile banner and the health record line up. */
const STUDENTS: Kid[] = [
  kid('stu-1', 'Ahmed Khan', 'GGS-01000', 'cls-1', 'Class 1', 'A', 'A+'),
  kid('stu-2', 'Noor Malik', 'GGS-01001', 'cls-1', 'Class 1', 'A', 'B+'),
  kid('stu-3', 'Hamza Qureshi', 'GGS-01002', 'cls-2', 'Class 2', 'A', 'O+'),
  kid('stu-4', 'Inaya Qureshi', 'GGS-01003', 'cls-2', 'Class 2', 'B', 'AB+'),
];

function kid(
  id: string,
  name: string,
  code: string,
  classId: string,
  cls: string,
  sec: string,
  blood: string,
): Kid {
  return {
    id,
    name,
    code,
    detail: `${cls} ${sec}`,
    class_id: classId,
    class_name: cls,
    section: sec,
    blood,
  };
}

interface Profile extends Omit<
  ProfileInput,
  'medications' | 'dietary_notes' | 'doctor_name' | 'doctor_phone' | 'emergency_notes'
> {
  medications: string;
  dietary_notes: string;
  doctor_name: string;
  doctor_phone: string;
  emergency_notes: string;
  updated_at: string;
}

const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const dayOf = (ts: string) => todayIso(new Date(ts));

/** In-memory health records for the demo workspace (mirrors D065's rules). */
export class HealthDemoBackend {
  private seq = 100;
  private profiles: Record<string, Profile> = {
    'stu-1': profile(['Peanuts', 'Bee stings'], ['Asthma'], 'Inhaler before sport'),
    'stu-3': profile([], ['Type 1 diabetes'], 'Insulin at lunch (school nurse)'),
  };
  private vaccines: Record<string, Vaccination[]> = {
    'stu-1': [
      { id: 'vx1', vaccine: 'MMR', dose: '1', given_on: '2018-02-01', notes: '' },
      { id: 'vx2', vaccine: 'Polio', dose: 'Booster', given_on: '2021-09-15', notes: '' },
    ],
  };
  private visits: Visit[] = [
    this.make(
      'vi1',
      'stu-3',
      ago(50),
      'Low sugar, felt dizzy',
      null,
      'Juice and a biscuit',
      '',
      'rested',
      false,
    ),
    this.make(
      'vi2',
      'stu-2',
      ago(120),
      'Grazed knee at break',
      null,
      'Cleaned and dressed',
      '',
      'returned_to_class',
      false,
    ),
  ];

  students(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter(
      (s) => s.name.toLowerCase().includes(t) || s.code.toLowerCase().includes(t),
    );
  }

  classes(): ClassOption[] {
    return [
      { id: 'cls-1', name: 'Class 1' },
      { id: 'cls-2', name: 'Class 2' },
    ];
  }

  health(id: string): Health {
    const s = this.kid(id);
    const p = this.profiles[id];
    return {
      student: {
        id: s.id,
        name: s.name,
        admission_no: s.code,
        class_name: s.detail,
        blood_group: s.blood,
        medical_notes: '',
      },
      allergies: p?.allergies ?? [],
      conditions: p?.conditions ?? [],
      medications: p?.medications ?? '',
      dietary_notes: p?.dietary_notes ?? '',
      doctor_name: p?.doctor_name ?? '',
      doctor_phone: p?.doctor_phone ?? '',
      emergency_notes: p?.emergency_notes ?? '',
      updated_at: p?.updated_at ?? null,
      vaccinations: [...(this.vaccines[id] ?? [])].sort((a, b) =>
        b.given_on.localeCompare(a.given_on),
      ),
      visits: this.visits
        .filter((v) => v.student_id === id)
        .sort((a, b) => b.visited_at.localeCompare(a.visited_at))
        .slice(0, 20),
    };
  }

  saveProfile(id: string, i: ProfileInput): Health {
    this.kid(id);
    if (i.allergies.length > 20 || i.conditions.length > 20)
      throw fail(422, 'validation_failed', 'List at most 20 entries.');
    this.profiles[id] = {
      allergies: i.allergies,
      conditions: i.conditions,
      medications: i.medications ?? '',
      dietary_notes: i.dietary_notes ?? '',
      doctor_name: i.doctor_name ?? '',
      doctor_phone: i.doctor_phone ?? '',
      emergency_notes: i.emergency_notes ?? '',
      updated_at: new Date().toISOString(),
    };
    return this.health(id);
  }

  addVaccination(id: string, i: VaccinationInput): Health {
    this.kid(id);
    if (i.given_on > todayIso()) throw fail(422, 'future_date', 'The date can’t be in the future.');
    const list = (this.vaccines[id] ??= []);
    const same = (v: Vaccination) =>
      v.vaccine.toLowerCase() === i.vaccine.trim().toLowerCase() &&
      v.dose.toLowerCase() === i.dose.trim().toLowerCase();
    if (list.some(same)) throw fail(409, 'duplicate_vaccination', 'This dose is already recorded.');
    list.push({
      id: `vx${++this.seq}`,
      vaccine: i.vaccine.trim(),
      dose: i.dose.trim(),
      given_on: i.given_on,
      notes: i.notes ?? '',
    });
    return this.health(id);
  }

  deleteVaccination(vid: string): void {
    for (const k of Object.keys(this.vaccines)) {
      const before = this.vaccines[k].length;
      this.vaccines[k] = this.vaccines[k].filter((v) => v.id !== vid);
      if (this.vaccines[k].length !== before) return;
    }
    throw fail(404, 'not_found', 'Vaccination not found.');
  }

  alerts(classId: string, q: string): AlertRow[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter((s) => {
      const p = this.profiles[s.id];
      return (
        p && (p.allergies.length || p.conditions.length) && (!classId || s.class_id === classId)
      );
    })
      .map((s) => {
        const p = this.profiles[s.id];
        return {
          student_id: s.id,
          name: s.name,
          admission_no: s.code,
          class_name: s.class_name,
          section_name: s.section,
          allergies: p.allergies,
          conditions: p.conditions,
          medications: p.medications,
        };
      })
      .filter(
        (r) =>
          !t ||
          [r.name, r.admission_no, ...r.allergies, ...r.conditions].some((x) =>
            x.toLowerCase().includes(t),
          ),
      );
  }

  visitList(f: VisitFilter, studentId?: string): Visit[] {
    const t = f.q.trim().toLowerCase();
    return this.visits
      .filter((v) =>
        studentId ? v.student_id === studentId : !f.date || dayOf(v.visited_at) === f.date,
      )
      .filter((v) => !f.outcome || v.outcome === f.outcome)
      .filter(
        (v) =>
          !t ||
          [v.student_name, v.admission_no, v.complaint].some((x) => x.toLowerCase().includes(t)),
      )
      .map((v) => ({ ...v, has_alert: this.hasAlert(v.student_id) }))
      .sort((a, b) => b.visited_at.localeCompare(a.visited_at));
  }

  recordVisit(i: VisitInput): Visit {
    this.check(i);
    const v = this.make(
      `vi${++this.seq}`,
      i.student_id,
      new Date().toISOString(),
      i.complaint.trim(),
      i.temperature_dc,
      i.treatment ?? '',
      i.medication_given ?? '',
      i.outcome,
      i.guardian_informed,
    );
    v.notes = i.notes ?? '';
    this.visits.push(v);
    return { ...v, has_alert: this.hasAlert(v.student_id) };
  }

  updateVisit(id: string, i: VisitInput): Visit {
    const v = this.visit(id);
    if (i.student_id !== v.student_id)
      throw fail(
        422,
        'validation_failed',
        'A visit can’t be moved to another student; delete it instead.',
      );
    this.check(i);
    Object.assign(v, {
      complaint: i.complaint.trim(),
      temperature_dc: i.temperature_dc,
      treatment: i.treatment ?? '',
      medication_given: i.medication_given ?? '',
      outcome: i.outcome,
      guardian_informed: i.guardian_informed,
      notes: i.notes ?? '',
    });
    return { ...v, has_alert: this.hasAlert(v.student_id) };
  }

  deleteVisit(id: string): void {
    this.visit(id);
    this.visits = this.visits.filter((v) => v.id !== id);
  }

  myChildren(): Child[] {
    return [{ student_id: 'stu-1', full_name: 'Ahmed Khan' }];
  }

  myHealth(id: string): Health {
    if (!this.myChildren().some((c) => c.student_id === id))
      throw fail(404, 'not_found', 'Student not found.');
    const h = this.health(id);
    h.visits = h.visits.map(({ notes: _n, attended_by_name: _a, ...v }) => v);
    return h;
  }

  private check(i: VisitInput): void {
    if (!i.complaint.trim()) throw fail(422, 'validation_failed', 'Enter why the student came.');
    if (i.outcome === 'sent_home' && !i.guardian_informed)
      throw fail(422, 'guardian_not_informed', 'Inform a guardian before sending a student home.');
    this.kid(i.student_id);
  }

  private hasAlert(id: string): boolean {
    const p = this.profiles[id];
    return !!p && (p.allergies.length > 0 || p.conditions.length > 0);
  }

  private kid(id: string): Kid {
    const s = STUDENTS.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Student not found.');
    return s;
  }

  private visit(id: string): Visit {
    const v = this.visits.find((x) => x.id === id);
    if (!v) throw fail(404, 'not_found', 'Infirmary visit not found.');
    return v;
  }

  private make(
    id: string,
    studentId: string,
    at: string,
    complaint: string,
    temp: number | null,
    treatment: string,
    medication: string,
    outcome: Visit['outcome'],
    informed: boolean,
  ): Visit {
    const s = this.kid(studentId);
    return {
      id,
      branch_id: 'b-main',
      student_id: s.id,
      student_name: s.name,
      admission_no: s.code,
      has_alert: false,
      visited_at: at,
      complaint,
      temperature_dc: temp,
      treatment,
      medication_given: medication,
      outcome,
      guardian_informed: informed,
      notes: '',
      attended_by_name: 'Demo Admin',
    };
  }
}

function profile(allergies: string[], conditions: string[], medications: string): Profile {
  return {
    allergies,
    conditions,
    medications,
    dietary_notes: '',
    doctor_name: '',
    doctor_phone: '',
    emergency_notes: '',
    updated_at: new Date().toISOString(),
  };
}
