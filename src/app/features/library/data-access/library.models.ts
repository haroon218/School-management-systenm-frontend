import type { BadgeTone } from '../../../shared/ui/badge/badge';

export type CopyStatus = 'available' | 'issued' | 'on_hold' | 'lost' | 'damaged' | 'withdrawn';
export type BorrowerType = 'student' | 'employee';
export type FineStatus = 'none' | 'invoiced' | 'due' | 'collected' | 'waived';
export type ReservationStatus = 'waiting' | 'ready' | 'fulfilled' | 'cancelled' | 'expired';
export type ReturnCondition = 'ok' | 'damaged' | 'lost';
export type LoanTab = 'open' | 'overdue' | 'fines_due' | 'returned';

export interface BookSummary {
  id: string;
  isbn: string | null;
  title: string;
  subtitle: string | null;
  authors: string[];
  publisher: string | null;
  publish_year: number | null;
  category: string | null;
  language: string | null;
  copies: number;
  available: number;
  created_at: string;
}

export interface Copy {
  id: string;
  book_id: string;
  branch_id: string;
  branch_name: string;
  accession_no: string;
  barcode: string | null;
  rack: string | null;
  status: CopyStatus;
  price_minor: number | null;
  acquired_on: string | null;
  source: 'purchase' | 'donation' | 'other' | null;
  notes: string | null;
  created_at: string;
}

export interface Book extends BookSummary {
  edition: string | null;
  description: string | null;
  created_by_name: string;
  copy_list: Copy[];
}

export interface CopiesInput {
  branch_id: string;
  count?: number;
  accession_nos?: string[];
  rack?: string | null;
  price_minor?: number | null;
  acquired_on?: string | null;
  source?: Copy['source'];
}

export interface BookInput {
  isbn?: string | null;
  title: string;
  subtitle?: string | null;
  authors: string[];
  publisher?: string | null;
  edition?: string | null;
  publish_year?: number | null;
  category?: string | null;
  language?: string | null;
  description?: string | null;
  copies?: CopiesInput;
}

export interface CopyInput {
  barcode?: string | null;
  rack?: string | null;
  price_minor?: number | null;
  acquired_on?: string | null;
  source?: Copy['source'];
  notes?: string | null;
  status: CopyStatus;
}

export interface CopyWithBook extends Copy {
  title: string;
  authors: string[];
}

export interface Borrower {
  type: BorrowerType;
  id: string;
  name: string;
  code: string;
  detail: string;
  branch_id: string;
}

export interface Issue {
  id: string;
  branch_id: string;
  copy_id: string;
  book_id: string;
  title: string;
  accession_no: string;
  borrower_type: BorrowerType;
  student_id: string | null;
  employee_id: string | null;
  borrower_name: string;
  borrower_code: string;
  issued_at: string;
  due_on: string;
  renewals: number;
  returned_at: string | null;
  return_condition: ReturnCondition | null;
  fine_minor: number;
  charge_minor: number;
  fine_status: FineStatus;
  fine_invoice_id?: string;
  fine_invoice_no?: string;
  overdue: boolean;
  days_overdue: number;
  note?: string | null;
  held_for?: string;
}

export interface Reservation {
  id: string;
  branch_id: string;
  book_id: string;
  title: string;
  borrower_type: BorrowerType;
  student_id: string | null;
  employee_id: string | null;
  borrower_name: string;
  borrower_code: string;
  status: ReservationStatus;
  copy_accession_no: string | null;
  ready_until: string | null;
  queue_position: number;
  created_at: string;
}

export interface BorrowerCard extends Borrower {
  open: number;
  overdue_count: number;
  max_books: number;
  can_borrow: boolean;
  blocked?: 'inactive' | 'overdue' | 'limit';
  issues: Issue[];
  history: Issue[];
  reservations: Reservation[];
  fines_due_minor: number;
}

export interface LibrarySummary {
  titles: number;
  copies: number;
  available: number;
  issued: number;
  on_hold: number;
  lost: number;
  damaged: number;
  overdue: number;
  fines_due_minor: number;
}

export interface Popular {
  book_id: string;
  title: string;
  authors: string[];
  issues: number;
}

export interface IssueInput {
  copy_id?: string;
  code?: string;
  student_id?: string;
  employee_id?: string;
  due_on?: string;
  note?: string;
}

export interface ReturnInput {
  issue_id?: string;
  code?: string;
  condition?: ReturnCondition;
  charge_minor?: number | null;
  waive_fine?: boolean;
  note?: string;
}

export interface ReservationInput {
  book_id: string;
  branch_id: string;
  student_id?: string;
  employee_id?: string;
}

export const COPY_STATUS: Record<CopyStatus, { label: string; tone: BadgeTone }> = {
  available: { label: 'On shelf', tone: 'success' },
  issued: { label: 'Issued', tone: 'info' },
  on_hold: { label: 'On hold', tone: 'warning' },
  lost: { label: 'Lost', tone: 'danger' },
  damaged: { label: 'Damaged', tone: 'warning' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

export const FINE_STATUS: Record<FineStatus, { label: string; tone: BadgeTone }> = {
  none: { label: 'No fine', tone: 'neutral' },
  invoiced: { label: 'On fee account', tone: 'info' },
  due: { label: 'Due at desk', tone: 'danger' },
  collected: { label: 'Collected', tone: 'success' },
  waived: { label: 'Waived', tone: 'neutral' },
};

export const RES_STATUS: Record<ReservationStatus, { label: string; tone: BadgeTone }> = {
  waiting: { label: 'Waiting', tone: 'neutral' },
  ready: { label: 'Ready to collect', tone: 'success' },
  fulfilled: { label: 'Collected', tone: 'info' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'warning' },
};

export const BLOCKED: Record<NonNullable<BorrowerCard['blocked']>, string> = {
  inactive: 'This borrower isn’t active.',
  overdue: 'Has overdue books — return them before borrowing more.',
  limit: 'Already has the most books allowed.',
};

/** Friendly messages for the API's error codes. */
export const LIB_ERRORS: Record<string, string> = {
  duplicate_isbn: 'A book with this ISBN is already in the catalog.',
  duplicate_accession: 'This accession number is already used.',
  duplicate_barcode: 'This barcode is already used by another copy.',
  copies_issued: 'Some copies of this book are issued; take them back first.',
  copy_issued: 'This copy is issued; return it before changing its status.',
  copies_elsewhere: 'Other branches hold copies of this book.',
  copy_not_available: 'This copy isn’t on the shelf.',
  copy_on_hold: 'This copy is held for someone else’s reservation.',
  borrower_inactive: 'This borrower isn’t active.',
  borrower_overdue: 'This borrower has overdue books; return them first.',
  borrower_limit: 'This borrower already has the most books allowed.',
  already_returned: 'This book has already been returned.',
  overdue: 'Overdue books can’t be renewed; return it first.',
  renewal_limit: 'This book has been renewed as often as allowed.',
  reserved: 'Someone is waiting for this book, so it can’t be renewed.',
  no_fine_due: 'There’s no fine to settle.',
  copy_available: 'A copy is on the shelf — issue it instead of reserving.',
  already_borrowed: 'This borrower already has this book.',
  already_reserved: 'This borrower has already reserved this book.',
  reservation_closed: 'This reservation is no longer active.',
  due_in_past: 'The due date can’t be in the past.',
};

/** Splits "A. Writer; B. Writer" or one per line into a clean author list. */
export function parseAuthors(raw: string): string[] {
  const out: string[] = [];
  for (const a of raw.split(/[;\n]/)) {
    const v = a.trim().replace(/\s+/g, ' ');
    if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
  }
  return out;
}

/** Accession numbers typed as "R-1, R-2" or one per line. */
export function parseAccessions(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Total owed on a loan (fine plus replacement charge). */
export const owed = (i: Pick<Issue, 'fine_minor' | 'charge_minor'>) =>
  i.fine_minor + i.charge_minor;

/** "Due 12 Mar", "3 days overdue" or "Returned" for a loan. */
export function dueLabel(i: Issue): string {
  if (i.returned_at) return 'Returned';
  if (i.overdue) return `${i.days_overdue} day${i.days_overdue === 1 ? '' : 's'} overdue`;
  return 'On loan';
}

/** A guardian's child (`GET /my/homework/children`). */
export interface Child {
  student_id: string;
  full_name: string;
}

/** A child's library account for their family (`GET /my/library`). */
export interface MyLibrary {
  issues: Issue[];
  history: Issue[];
  reservations: Reservation[];
}
