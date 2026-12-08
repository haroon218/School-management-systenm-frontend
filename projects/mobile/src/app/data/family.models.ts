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

/** A lesson in a section's timetable. `weekday`: 0 = Sunday … 6 = Saturday. */
export interface Slot {
  id: string;
  weekday: number;
  period_id: string;
  period_name: string;
  start_time: string;
  end_time: string;
  section_id: string;
  subject_name: string;
  subject_color: string | null;
  employee_name: string;
  room_name: string;
}

/** A lesson someone else teaches on a date. */
export interface SubLesson {
  id: string;
  date: string;
  slot: Slot;
  original_employee_name: string;
  substitute_employee_name: string;
  reason: string | null;
}

/** A child's class timetable for a week (`/my/timetable`). */
export interface MyTimetable {
  student_id: string;
  full_name: string;
  section: { id: string; name: string; class_name: string } | null;
  date: string;
  week_start: string;
  slots: Slot[];
  substitutions: SubLesson[];
}

export type ResultOutcome = 'pass' | 'fail' | 'compartment' | 'withheld';

/** A published result as listed (`/my/results`). */
export interface MyResult {
  id: string;
  kind: 'exam' | 'aggregation';
  title: string;
  year_name: string;
  class_name: string;
  percentage: number;
  grade: string;
  result: ResultOutcome;
  section_rank: number | null;
  published_at: string;
  /** When a guardian confirmed seeing the report card. */
  acknowledged_at?: string | null;
}

export interface ResultSubject {
  subject_id: string;
  subject_name: string;
  mode: 'marks' | 'grade';
  status: string;
  obtained: number | null;
  max: number | null;
  percentage: number | null;
  grade: string;
  is_pass: boolean;
}

/** One result with its subjects (`/my/results/{id}`). */
export interface StudentResult {
  id: string;
  full_name: string;
  class_name: string;
  section_name: string;
  total_obtained: number;
  total_max: number;
  percentage: number;
  grade: string;
  result: ResultOutcome;
  section_rank: number | null;
  class_rank: number | null;
  attendance_percent: number | null;
  teacher_remarks: string;
  principal_remarks: string;
  published_at: string | null;
  subjects: ResultSubject[];
  /** When a guardian confirmed seeing the report card, and their note for the school. */
  acknowledged_at?: string | null;
  ack_comment?: string;
}

export type WorkStatus = 'pending' | 'missing' | 'submitted' | 'late' | 'graded' | 'returned';

/** Homework as a family lists it (`/my/homework`). */
export interface MyHomeworkSummary {
  id: string;
  subject_name: string;
  title: string;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  attachment_count: number;
  status: WorkStatus;
  submitted_at: string | null;
  marks: number | null;
}

/** One homework with the child's submission (`/my/homework/{id}`). */
export interface MyHomework {
  id: string;
  subject_name: string;
  section_name: string;
  class_name: string;
  title: string;
  description: string | null;
  assigned_on: string;
  due_at: string;
  max_marks: number | null;
  allow_late: boolean;
  attachments: Attachment[];
  submission: {
    status: WorkStatus;
    submitted_at: string | null;
    late: boolean;
    content: string | null;
    attachments: Attachment[];
    marks: number | null;
    feedback: string | null;
    graded_at: string | null;
  };
  can_submit: boolean;
}

/** A short-lived download link. */
export interface FileLink {
  file_name: string;
  url: string;
  expires_at: string;
}

/** A study material shared with the child's class (`/my/materials`). */
export interface MyMaterial {
  id: string;
  subject_id: string;
  subject_name: string;
  title: string;
  description: string | null;
  kind: 'file' | 'link' | 'note';
  file: Attachment | null;
  url: string | null;
  body: string | null;
  created_at: string;
}

/** A conversation with school staff, as listed (`/my/threads`). */
export interface ThreadSummary {
  id: string;
  student_id: string | null;
  student_name: string;
  subject: string;
  /** The other participants' names. */
  with: string;
  last_message: string;
  last_sender: string;
  last_message_at: string;
  unread: number;
}

export interface Message {
  id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  mine: boolean;
  created_at: string;
}

/** A conversation with its newest 50 messages, oldest first (`/my/threads/{id}`). */
export interface Thread {
  id: string;
  student_id: string | null;
  student_name: string;
  subject: string;
  participants: { user_id: string; full_name: string; role: 'staff' | 'guardian' }[];
  messages: Message[];
  older_cursor: string;
  created_at: string;
}

/** Who a new message about a child goes to (`/my/threads/recipients`). */
export interface Recipients {
  student_name: string;
  to: { user_id: string; full_name: string; role: 'staff' | 'guardian' }[];
}

/** An in-app notification (`/my/notifications`). */
export interface AppNotification {
  id: string;
  event_key: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

/** A child's school transport (`/my/transport`). */
export interface TransportRide {
  route_name: string;
  stop_name: string;
  landmark: string | null;
  pickup_time: string | null;
  drop_time: string | null;
  /** both | pickup | drop */
  direction: string;
  from_date: string;
  to_date: string | null;
  fee_minor: number;
  vehicle_reg: string;
  vehicle_type: string;
  driver_name: string;
  driver_phone: string;
  conductor_name: string;
  conductor_phone: string;
}

export interface Boarding {
  date: string;
  /** pickup | drop */
  direction: string;
  /** boarded | absent */
  status: string;
  route_name: string;
}

export interface MyTransport {
  rides: TransportRide[];
  boarding: Boarding[];
}

/** A library loan (`/my/library`). */
export interface BookIssue {
  id: string;
  title: string;
  accession_no: string;
  issued_at: string;
  due_on: string;
  renewals: number;
  returned_at: string | null;
  fine_minor: number;
  charge_minor: number;
  fine_status: 'none' | 'invoiced' | 'due' | 'collected' | 'waived';
  overdue: boolean;
  days_overdue: number;
}

export interface BookReservation {
  id: string;
  title: string;
  status: 'waiting' | 'ready' | 'fulfilled' | 'cancelled' | 'expired';
  ready_until: string | null;
  queue_position: number;
  created_at: string;
}

export interface MyLibrary {
  issues: BookIssue[];
  history: BookIssue[];
  reservations: BookReservation[];
}

/** A school-store sale to one of the family's children (`/my/store-purchases`). */
export interface StorePurchase {
  id: string;
  sale_no: string;
  student_id: string;
  student_name: string;
  sale_date: string;
  payment: 'cash' | 'fee_ledger';
  total_minor: number;
  invoice_no: string;
}

export type EventType =
  'sports_day' | 'cultural' | 'trip' | 'competition' | 'ceremony' | 'meeting' | 'other';

/** An event the child takes part in (`/my/events`). */
export interface MyEvent {
  id: string;
  title: string;
  type: EventType | string;
  description: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  status: string;
  /** The child's part in it, as the school wrote it. */
  role: string;
  requires_consent: boolean;
  consent_note: string;
  consent_due: string | null;
  consent_status: 'pending' | 'given' | 'declined' | null;
  my_note: string;
  can_answer: boolean;
  photo_count: number;
}

export interface EventPhoto {
  id: string;
  caption: string;
  url: string;
  created_at: string;
}

/** A child's health record (`/my/health`). */
export interface Health {
  student: {
    id: string;
    name: string;
    admission_no: string;
    class_name: string;
    blood_group: string;
    medical_notes: string;
  };
  allergies: string[];
  conditions: string[];
  medications: string;
  dietary_notes: string;
  doctor_name: string;
  doctor_phone: string;
  emergency_notes: string;
  updated_at: string | null;
  vaccinations: { id: string; vaccine: string; dose: string; given_on: string; notes: string }[];
  visits: InfirmaryVisit[];
}

export interface InfirmaryVisit {
  id: string;
  visited_at: string;
  complaint: string;
  temperature_dc: number | null;
  treatment: string;
  medication_given: string;
  outcome: 'returned_to_class' | 'rested' | 'sent_home' | 'referred';
  guardian_informed: boolean;
  attended_by_name: string;
}

/** A child's points and shared incidents (`/my/behaviour`). */
export interface Behaviour {
  student: { id: string; name: string; admission_no: string; class_name: string };
  totals: { merits: number; demerits: number; net: number };
  points: {
    id: string;
    points: number;
    reason: string;
    awarded_on: string;
    awarded_by_name: string;
  }[];
  incidents: Incident[];
}

export interface Incident {
  id: string;
  occurred_at: string;
  category: string;
  severity: 'minor' | 'moderate' | 'major';
  location: string;
  description: string;
  status: 'open' | 'resolved';
  resolution: string;
  actions: { id: string; action: string; details: string; starts_on: string; ends_on: string }[];
}

/** One paper on a child's date sheet (E3). */
export interface MyPaper {
  subject: string;
  date: string | null;
  start: string;
  end: string;
  room: string;
}

/** A published date sheet with the child's seat (seat_no 0 = not seated yet). */
export interface MyExam {
  id: string;
  name: string;
  status: string;
  start_date: string | null;
  end_date: string | null;
  class_name: string;
  seat_no: number;
  seat_room: string;
  papers: MyPaper[];
}

/** A paper recheck request on a published exam result (E9). */
export type RecheckStatus =
  'pending' | 'in_review' | 'changed' | 'unchanged' | 'rejected' | 'cancelled';

export interface MyRecheck {
  id: string;
  status: RecheckStatus;
  reason: string;
  marks_before: number | null;
  grade_before: string;
  marks_after: number | null;
  grade_after: string;
  outcome_note: string;
  fee_minor: number;
  invoice_no: string;
  created_at: string;
  reviewed_at: string | null;
}

export interface RecheckPaper {
  paper_id: string;
  subject_name: string;
  assessment_mode: 'marks' | 'grade';
  max_marks: number;
  marks: number | null;
  grade: string;
  /** Sat the paper and has no live or decided request. */
  eligible: boolean;
  request: MyRecheck | null;
}

export interface MyRechecks {
  result_id: string;
  exam_name: string;
  window: { until: string | null; fee_minor: number; open: boolean };
  papers: RecheckPaper[];
}

/** Which results make a year's figure on a transcript (E10). */
export type TranscriptBasis = 'year' | 'term' | 'other' | 'exam';

export interface TranscriptResult {
  id: string;
  title: string;
  kind: TranscriptBasis;
  percentage: number;
  gpa: number | null;
  grade: string;
  result: ResultOutcome;
  section_rank: number | null;
  published_at: string | null;
}

export interface TranscriptYear {
  year_id: string;
  year_name: string;
  class_name: string;
  section_name: string;
  basis: TranscriptBasis;
  percentage: number | null;
  gpa: number | null;
  outcome: ResultOutcome | '';
  cumulative_percentage: number | null;
  cgpa: number | null;
  results: TranscriptResult[];
}

/** A child's results across years with each year's figure, cumulative % and CGPA. */
export interface MyTranscript {
  school: string;
  student: { id: string; full_name: string; admission_no: string; class_name: string };
  years: TranscriptYear[];
  cumulative_percentage: number | null;
  cgpa: number | null;
}
