import type { AdminDashboard } from './dashboard.models';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};

/** Demo-mode sample for `GET /dashboard/admin`. */
export function demoAdminDashboard(): AdminDashboard {
  return {
    as_of: iso(new Date()),
    students: {
      active: 1248,
      by_status: { active: 1248, left: 37, graduated: 112, suspended: 3 },
      new_admissions_this_month: 26,
    },
    enrolment_trend: [
      {
        academic_year_id: 'y-2324',
        name: '2023–24',
        start_date: '2023-04-01',
        status: 'closed',
        students: 1012,
      },
      {
        academic_year_id: 'y-2425',
        name: '2024–25',
        start_date: '2024-04-01',
        status: 'closed',
        students: 1094,
      },
      {
        academic_year_id: 'y-2526',
        name: '2025–26',
        start_date: '2025-04-01',
        status: 'closed',
        students: 1187,
      },
      {
        academic_year_id: 'y-2627',
        name: '2026–27',
        start_date: '2026-04-01',
        status: 'active',
        students: 1248,
      },
    ],
    staff: { active: 86, on_leave: 4 },
    fees: {
      billed_this_month_minor: 1_900_000_00,
      collected_this_month_minor: 1_458_250_00,
      collected_today_minor: 96_400_00,
      ageing: {
        outstanding_minor: 612_300_00,
        current_minor: 441_750_00,
        d1_30_minor: 88_200_00,
        d31_60_minor: 41_600_00,
        d61_90_minor: 22_900_00,
        d90_plus_minor: 17_850_00,
      },
    },
    attendance: { present_pct: 93.4, marked: 1012, sections_marked: 38 },
    upcoming_events: [
      {
        id: 'e1',
        branch_id: null,
        type: 'exam',
        title: 'Mid-term exams begin',
        start_date: inDays(4),
        end_date: inDays(10),
      },
      {
        id: 'e2',
        branch_id: 'b-main',
        type: 'ptm',
        title: 'Parent–teacher meeting (Grades 1–5)',
        start_date: inDays(8),
        end_date: inDays(8),
      },
      {
        id: 'e3',
        branch_id: null,
        type: 'event',
        title: 'Annual sports day',
        start_date: inDays(14),
        end_date: inDays(14),
      },
      {
        id: 'e4',
        branch_id: null,
        type: 'vacation',
        title: 'Winter vacation',
        start_date: inDays(20),
        end_date: inDays(34),
      },
    ],
    currency: 'PKR',
  };
}
