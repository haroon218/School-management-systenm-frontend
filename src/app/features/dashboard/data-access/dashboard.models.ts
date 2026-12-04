/** Shape of `GET /dashboards/admin?branch_id&academic_year_id` (backend backlog 1.15). */
export interface AdminDashboard {
  kpis: {
    students_active: number;
    students_delta_pct: number;
    attendance_today_pct: number;
    attendance_delta_pct: number;
    collected_month_minor: number;
    collected_delta_pct: number;
    outstanding_minor: number;
    outstanding_delta_pct: number;
  };
  collection_trend: { month: string; collected_minor: number; billed_minor: number }[];
  attendance_by_class: { class_name: string; present_pct: number }[];
  fee_status: { status: 'paid' | 'partially_paid' | 'overdue' | 'issued'; count: number }[];
  recent_payments: {
    id: string;
    receipt_no: string;
    student_name: string;
    class_name: string;
    amount_minor: number;
    mode: string;
    paid_at: string;
  }[];
  upcoming: {
    id: string;
    title: string;
    date: string;
    type: 'exam' | 'holiday' | 'event' | 'ptm';
  }[];
}
