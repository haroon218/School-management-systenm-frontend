import type {
  Behaviour,
  BookIssue,
  EventPhoto,
  Health,
  MyEvent,
  MyLibrary,
  MyTransport,
  StorePurchase,
} from './family.models';
import { ymd } from './labels';

/** Campus sample data for the demo (transport, library, store …). Part of the lazy demo chunk. */

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return ymd(d);
};
const at = (offset: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

/** The last `n` school days (Mon–Fri) before today, newest first. */
function schoolDays(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  while (out.length < n) {
    d.setDate(d.getDate() - 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) out.push(ymd(d));
  }
  return out;
}

export function demoTransport(studentId: string): MyTransport {
  if (studentId !== 'stu-1') return { rides: [], boarding: [] };
  const boarding = schoolDays(6).flatMap((date, i) => [
    { date, direction: 'drop', status: 'boarded', route_name: 'Route 2 — Model Town' },
    {
      date,
      direction: 'pickup',
      status: i === 3 ? 'absent' : 'boarded',
      route_name: 'Route 2 — Model Town',
    },
  ]);
  return {
    rides: [
      {
        route_name: 'Route 2 — Model Town',
        stop_name: 'Model Town, Block C',
        landmark: 'Opposite the park gate',
        pickup_time: '07:10',
        drop_time: '14:05',
        direction: 'both',
        from_date: day(-95),
        to_date: null,
        fee_minor: 300000,
        vehicle_reg: 'LEA-2291',
        vehicle_type: 'Coaster',
        driver_name: 'Muhammad Aslam',
        driver_phone: '+92 300 1234567',
        conductor_name: 'Rashid Mehmood',
        conductor_phone: '+92 321 7654321',
      },
    ],
    boarding,
  };
}

const book = (
  id: string,
  title: string,
  issuedDaysAgo: number,
  dueIn: number,
  extra: Partial<BookIssue> = {},
): BookIssue => ({
  id,
  title,
  accession_no: 'ACC-' + id.slice(-3).padStart(4, '0'),
  issued_at: at(-issuedDaysAgo),
  due_on: day(dueIn),
  renewals: 0,
  returned_at: null,
  fine_minor: 0,
  charge_minor: 0,
  fine_status: 'none',
  overdue: dueIn < 0,
  days_overdue: dueIn < 0 ? -dueIn : 0,
  ...extra,
});

export function demoLibrary(studentId: string): MyLibrary {
  if (studentId === 'stu-1')
    return {
      issues: [
        book('bk-101', 'The Very Hungry Caterpillar', 10, 4),
        book('bk-102', 'Oxford Phonics Reader 3', 18, -2),
      ],
      history: [
        book('bk-090', 'Where the Wild Things Are', 40, -26, { returned_at: at(-27) }),
        book('bk-085', 'Goodnight Moon', 60, -46, {
          returned_at: at(-43),
          fine_minor: 3000,
          fine_status: 'invoiced',
        }),
      ],
      reservations: [
        {
          id: 'rs-1',
          title: 'Matilda',
          status: 'ready',
          ready_until: day(2),
          queue_position: 0,
          created_at: at(-6),
        },
        {
          id: 'rs-2',
          title: 'The Gruffalo',
          status: 'waiting',
          ready_until: null,
          queue_position: 2,
          created_at: at(-3),
        },
      ],
    };
  return {
    issues: [book('bk-201', 'Charlotte’s Web', 5, 9, { renewals: 1 })],
    history: [book('bk-180', 'The BFG', 35, -21, { returned_at: at(-22) })],
    reservations: [],
  };
}

export function demoPurchases(): StorePurchase[] {
  return [
    {
      id: 'sp-1',
      sale_no: 'SAL-00042',
      student_id: 'stu-1',
      student_name: 'Ahmed Khan',
      sale_date: day(-4),
      payment: 'fee_ledger',
      total_minor: 185000,
      invoice_no: 'INV-00161',
    },
    {
      id: 'sp-2',
      sale_no: 'SAL-00031',
      student_id: 'stu-5',
      student_name: 'Ayesha Khan',
      sale_date: day(-19),
      payment: 'cash',
      total_minor: 64000,
      invoice_no: '',
    },
    {
      id: 'sp-3',
      sale_no: 'SAL-00012',
      student_id: 'stu-1',
      student_name: 'Ahmed Khan',
      sale_date: day(-70),
      payment: 'cash',
      total_minor: 42000,
      invoice_no: '',
    },
  ];
}

/** A soft gradient placeholder "photo" for the demo gallery. */
function demoPhoto(hue: number, seed: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 62%)"/><stop offset="1" stop-color="hsl(${hue + 40} 65% 42%)"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="${80 + seed * 40}" cy="90" r="38" fill="rgba(255,255,255,.35)"/><path d="M0 300 L120 170 L200 240 L290 150 L400 260 L400 300 Z" fill="rgba(255,255,255,.28)"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** Events, health and behaviour; events keep the consent a parent gives. */
export class CampusDemo {
  private readonly list: (MyEvent & { student_id: string })[] = [
    {
      id: 'ev-1',
      student_id: 'stu-1',
      title: 'Trip to the Science Museum',
      type: 'trip',
      description:
        'Class 1 visits the Science Museum. Bring a packed lunch and water; the bus leaves at 8:30.',
      venue: 'Science Museum, Lahore',
      starts_at: at(9, 8),
      ends_at: at(9, 14),
      status: 'planned',
      role: 'Participant',
      requires_consent: true,
      consent_note: 'Please confirm by the due date so we can book the bus.',
      consent_due: day(6),
      consent_status: 'pending',
      my_note: '',
      can_answer: true,
      photo_count: 0,
    },
    {
      id: 'ev-2',
      student_id: 'stu-1',
      title: 'Annual Sports Day',
      type: 'sports_day',
      description: 'Races, relays and the tug of war. Families are welcome from 9:00.',
      venue: 'School grounds',
      starts_at: at(16, 9),
      ends_at: at(16, 13),
      status: 'planned',
      role: '50 m race — Blue house',
      requires_consent: false,
      consent_note: '',
      consent_due: null,
      consent_status: null,
      my_note: '',
      can_answer: false,
      photo_count: 0,
    },
    {
      id: 'ev-3',
      student_id: 'stu-1',
      title: 'Art Week Exhibition',
      type: 'cultural',
      description: 'The children’s paintings and clay models on show in the hall.',
      venue: 'Main hall',
      starts_at: at(-12, 10),
      ends_at: at(-12, 13),
      status: 'completed',
      role: 'Exhibitor',
      requires_consent: false,
      consent_note: '',
      consent_due: null,
      consent_status: null,
      my_note: '',
      can_answer: false,
      photo_count: 4,
    },
    {
      id: 'ev-4',
      student_id: 'stu-5',
      title: 'Inter-school Spelling Bee',
      type: 'competition',
      description: 'Ayesha represents the school. Practice sessions on Tuesdays after school.',
      venue: 'City Grammar School',
      starts_at: at(12, 10),
      ends_at: at(12, 12),
      status: 'planned',
      role: 'Speller',
      requires_consent: true,
      consent_note: 'Travel is by school van with two teachers.',
      consent_due: day(8),
      consent_status: 'given',
      my_note: '',
      can_answer: true,
      photo_count: 0,
    },
  ];

  events(studentId: string): MyEvent[] {
    return this.list
      .filter((e) => e.student_id === studentId)
      .map(({ student_id: _s, ...e }) => e)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }

  consent(eventId: string, studentId: string, decision: 'given' | 'declined', note: string): void {
    const e = this.list.find((x) => x.id === eventId && x.student_id === studentId);
    if (!e) throw new Error('not found');
    e.consent_status = decision;
    e.my_note = note;
  }

  photos(eventId: string): EventPhoto[] {
    const e = this.list.find((x) => x.id === eventId);
    const captions = [
      'Paintings on the wall',
      'Clay animals',
      'Class 1 with their work',
      'Families visiting',
    ];
    return Array.from({ length: e?.photo_count ?? 0 }, (_, i) => ({
      id: `ph-${i}`,
      caption: captions[i % captions.length],
      url: demoPhoto(200 + i * 35, i),
      created_at: at(-12, 12),
    }));
  }

  health(studentId: string): Health {
    const ahmed = studentId === 'stu-1';
    return {
      student: {
        id: studentId,
        name: ahmed ? 'Ahmed Khan' : 'Ayesha Khan',
        admission_no: ahmed ? 'ADM-0101' : 'ADM-0087',
        class_name: ahmed ? 'Class 1' : 'Class 4',
        blood_group: ahmed ? 'B+' : 'O+',
        medical_notes: '',
      },
      allergies: ahmed ? ['Peanuts', 'Dust'] : [],
      conditions: ahmed ? ['Mild asthma'] : [],
      medications: ahmed ? 'Inhaler (Salbutamol) when wheezy — kept in the infirmary.' : '',
      dietary_notes: ahmed ? 'No nuts.' : '',
      doctor_name: 'Dr. Farah Siddiqui',
      doctor_phone: '+92 42 3577 1100',
      emergency_notes: '',
      updated_at: at(-30),
      vaccinations: [
        { id: 'vc-1', vaccine: 'MMR', dose: 'Dose 2', given_on: day(-400), notes: '' },
        { id: 'vc-2', vaccine: 'Typhoid', dose: 'Booster', given_on: day(-120), notes: '' },
      ],
      visits: ahmed
        ? [
            {
              id: 'iv-1',
              visited_at: at(-8, 11),
              complaint: 'Grazed knee at break',
              temperature_dc: null,
              treatment: 'Cleaned and dressed',
              medication_given: '',
              outcome: 'returned_to_class',
              guardian_informed: true,
              attended_by_name: 'Nurse Amina',
            },
            {
              id: 'iv-2',
              visited_at: at(-37, 10),
              complaint: 'Headache and a temperature',
              temperature_dc: 381,
              treatment: 'Rested in the infirmary',
              medication_given: 'Paracetamol syrup',
              outcome: 'sent_home',
              guardian_informed: true,
              attended_by_name: 'Nurse Amina',
            },
          ]
        : [],
    };
  }

  behaviour(studentId: string): Behaviour {
    const ahmed = studentId === 'stu-1';
    const points = ahmed
      ? [
          {
            id: 'pt-1',
            points: 5,
            reason: 'Helped a classmate with reading',
            awarded_on: day(-2),
            awarded_by_name: 'Ms. Sana Iqbal',
          },
          {
            id: 'pt-2',
            points: 3,
            reason: 'Excellent homework',
            awarded_on: day(-6),
            awarded_by_name: 'Ms. Sana Iqbal',
          },
          {
            id: 'pt-3',
            points: -2,
            reason: 'Talking during assembly',
            awarded_on: day(-15),
            awarded_by_name: 'Mr. Kamran Ali',
          },
          {
            id: 'pt-4',
            points: 4,
            reason: 'Tidied the reading corner',
            awarded_on: day(-21),
            awarded_by_name: 'Ms. Sana Iqbal',
          },
        ]
      : [
          {
            id: 'pt-9',
            points: 5,
            reason: 'Won the class spelling test',
            awarded_on: day(-3),
            awarded_by_name: 'Mr. Bilal Ahmed',
          },
        ];
    const merits = points.filter((p) => p.points > 0).reduce((t, p) => t + p.points, 0);
    const demerits = -points.filter((p) => p.points < 0).reduce((t, p) => t + p.points, 0);
    return {
      student: {
        id: studentId,
        name: ahmed ? 'Ahmed Khan' : 'Ayesha Khan',
        admission_no: '',
        class_name: '',
      },
      totals: { merits, demerits, net: merits - demerits },
      points,
      incidents: ahmed
        ? [
            {
              id: 'in-1',
              occurred_at: at(-15, 8),
              category: 'disruption',
              severity: 'minor',
              location: 'Assembly',
              description: 'Kept talking after being asked to listen.',
              status: 'resolved',
              resolution: 'Talked it through; Ahmed apologised.',
              actions: [
                {
                  id: 'ac-1',
                  action: 'warning',
                  details: 'Verbal warning',
                  starts_on: day(-15),
                  ends_on: '',
                },
              ],
            },
          ]
        : [],
    };
  }
}
