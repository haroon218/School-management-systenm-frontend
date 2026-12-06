import type { BookIssue, MyLibrary, MyTransport, StorePurchase } from './family.models';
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
