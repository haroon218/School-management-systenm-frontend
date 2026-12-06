/** Family endpoints the app reads (`/my/...`). */

export interface Attachment {
  id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
}

/** A notice addressed to the family (`/my/notices`). */
export interface Notice {
  id: string;
  title: string;
  body: string;
  attachments: Attachment[];
  requires_ack: boolean;
  published_at: string;
  expires_at: string | null;
  created_by_name: string;
  read_at: string | null;
  acknowledged_at: string | null;
}

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'void';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'leave' | 'excused';

/** An invoice as listed (`/my/fees`). */
export interface InvoiceSummary {
  id: string;
  student_id: string;
  student_name: string;
  number: string;
  period_label: string;
  issue_date: string;
  due_date: string;
  gross_minor: number;
  discount_minor: number;
  fine_minor: number;
  net_minor: number;
  paid_minor: number;
  balance_minor: number;
  status: InvoiceStatus;
}

export interface InvoiceLine {
  id: string;
  fee_head_code: string;
  description: string;
  gross_minor: number;
  discount_minor: number;
  net_minor: number;
}

/** An invoice with its lines (`/my/fees/invoices/{id}`). */
export interface Invoice extends InvoiceSummary {
  lines: InvoiceLine[];
  fines: { id: string; kind: 'late_fee' | 'waiver'; amount_minor: number; reason: string | null }[];
}

/** A receipt as listed. */
export interface PaymentSummary {
  id: string;
  student_id: string;
  student_name: string;
  receipt_no: string;
  amount_minor: number;
  mode: string;
  reference: string | null;
  paid_at: string;
  status: 'completed' | 'reversed' | string;
}

/** A receipt with what it paid (`/my/fees/payments/{id}`). */
export interface Payment extends PaymentSummary {
  payer_name: string | null;
  credit_minor: number;
  allocations: {
    invoice_id: string;
    invoice_number: string;
    period_label: string;
    amount_minor: number;
  }[];
}

/** A child's fee account (`/my/fees`). */
export interface MyFees {
  student: { id: string; full_name: string; admission_no: string };
  /** Owed; negative means an advance. */
  balance_minor: number;
  available_credit_minor: number;
  overdue_minor: number;
  next_due: string | null;
  invoices: InvoiceSummary[];
  payments: PaymentSummary[];
}

export interface AttendanceCounts {
  present: number;
  absent: number;
  late: number;
  half_day: number;
  leave: number;
  excused: number;
  total: number;
}

/** A child's month of attendance (`/my/attendance`). */
export interface MyAttendance {
  student_id: string;
  full_name: string;
  /** YYYY-MM */
  month: string;
  today: AttendanceStatus | null;
  days: { date: string; status: AttendanceStatus; remarks: string | null }[];
  counts: AttendanceCounts;
  percentage: number | null;
  year: {
    academic_year: { id: string; name: string; status: string } | null;
    counts: AttendanceCounts;
    percentage: number | null;
  };
}
