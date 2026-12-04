/** Unpaid balances by days past due. */
export interface Ageing {
  outstanding_minor: number;
  current_minor: number;
  d1_30_minor: number;
  d31_60_minor: number;
  d61_90_minor: number;
  d90_plus_minor: number;
}

export type CalendarEventType = 'holiday' | 'event' | 'exam' | 'ptm' | 'vacation' | 'other';

/** `GET /dashboard/admin?branch_id` — dates in the school time zone. */
export interface AdminDashboard {
  as_of: string;
  students: {
    active: number;
    by_status: Record<string, number>;
    new_admissions_this_month: number;
  };
  enrolment_trend: {
    academic_year_id: string;
    name: string;
    start_date: string;
    status: string;
    students: number;
  }[];
  staff: { active: number; on_leave: number };
  fees: {
    billed_this_month_minor: number;
    collected_this_month_minor: number;
    collected_today_minor: number;
    ageing: Ageing;
  };
  /** Today's daily registers taken so far; present_pct is null until any are. */
  attendance: { present_pct: number | null; marked: number; sections_marked: number };
  upcoming_events: {
    id: string;
    branch_id: string | null;
    type: CalendarEventType;
    title: string;
    start_date: string;
    end_date: string;
  }[];
  currency: string;
}

/** Ageing buckets in display order (label, field). */
export const AGEING_BUCKETS: { label: string; key: Exclude<keyof Ageing, 'outstanding_minor'> }[] =
  [
    { label: 'Not yet due', key: 'current_minor' },
    { label: '1–30 days', key: 'd1_30_minor' },
    { label: '31–60 days', key: 'd31_60_minor' },
    { label: '61–90 days', key: 'd61_90_minor' },
    { label: '90+ days', key: 'd90_plus_minor' },
  ];

/** Overdue = outstanding that is past its due date. */
export const overdueOf = (a: Ageing): number => a.outstanding_minor - a.current_minor;

/** Collected as a share of billed, rounded to a whole percent; null when nothing was billed. */
export function collectionRate(collected: number, billed: number): number | null {
  return billed > 0 ? Math.round((collected / billed) * 100) : null;
}

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  inactive: 'Inactive',
  left: 'Left',
  graduated: 'Graduated',
  suspended: 'Suspended',
  transferred: 'Transferred',
  alumni: 'Alumni',
};
export const studentStatusLabel = (s: string): string => STATUS_LABEL[s] ?? s;
