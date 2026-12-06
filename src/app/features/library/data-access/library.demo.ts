import { HttpErrorResponse } from '@angular/common/http';
import { addDays, toDate, todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  Book,
  BookInput,
  BookSummary,
  Borrower,
  BorrowerCard,
  Copy,
  CopiesInput,
  CopyInput,
  CopyWithBook,
  Issue,
  MyLibrary,
  IssueInput,
  LibrarySummary,
  LoanTab,
  Popular,
  Reservation,
  ReservationInput,
  ReturnInput,
} from './library.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const BRANCHES: Record<string, string> = { 'b-main': 'Main Campus', 'b-north': 'North Campus' };

/** The demo school's library policy (D060): fines are PKR 10 a day. */
export const DEMO_POLICY = {
  loanStudent: 14,
  loanStaff: 30,
  maxStudent: 2,
  maxStaff: 5,
  maxRenewals: 2,
  finePerDay: 1000,
  holdDays: 3,
};

const BORROWERS: Borrower[] = [
  {
    type: 'student',
    id: 'st-ali',
    name: 'Ali Raza',
    code: 'ADM-0001',
    detail: 'Grade 5 A',
    branch_id: 'b-main',
  },
  {
    type: 'student',
    id: 'st-sara',
    name: 'Sara Khan',
    code: 'ADM-0002',
    detail: 'Grade 5 A',
    branch_id: 'b-main',
  },
  {
    type: 'student',
    id: 'st-hamza',
    name: 'Hamza Iqbal',
    code: 'ADM-0003',
    detail: 'Grade 4 B',
    branch_id: 'b-main',
  },
  {
    type: 'student',
    id: 'st-zara',
    name: 'Zara Ahmed',
    code: 'ADM-0004',
    detail: 'Grade 6 A',
    branch_id: 'b-main',
  },
  {
    type: 'employee',
    id: 'em-ayesha',
    name: 'Ayesha Malik',
    code: 'EMP-0003',
    detail: 'Teacher',
    branch_id: 'b-main',
  },
  {
    type: 'employee',
    id: 'em-bilal',
    name: 'Bilal Hussain',
    code: 'EMP-0007',
    detail: 'Librarian',
    branch_id: 'b-main',
  },
];

type StoredBook = Omit<Book, 'copies' | 'available' | 'copy_list'> & { deleted?: boolean };
type StoredIssue = Omit<
  Issue,
  'overdue' | 'days_overdue' | 'title' | 'accession_no' | 'borrower_name' | 'borrower_code'
>;
type StoredRes = Omit<Reservation, 'title' | 'borrower_name' | 'borrower_code' | 'queue_position'>;

let seq = 0;
const nid = (p: string) => `${p}-${++seq}`;
const daysBetween = (from: string, to: string) =>
  Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);

/** In-memory library for demo mode (mirrors D059/D060). */
export class LibraryDemoBackend {
  private books: StoredBook[] = [];
  private copies: Copy[] = [];
  private issues: StoredIssue[] = [];
  private res: StoredRes[] = [];
  private accession = 0;
  private readonly today = todayIso();

  constructor() {
    const add = (
      title: string,
      authors: string[],
      category: string,
      n: number,
      rack: string,
      price: number,
      extra: Partial<StoredBook> = {},
    ) => {
      const b = this.createBook({
        title,
        authors,
        category,
        language: 'English',
        ...extra,
        copies: { branch_id: 'b-main', count: n, rack, price_minor: price, source: 'purchase' },
      });
      return b;
    };
    const web = add('Charlotte’s Web', ['E. B. White'], 'Fiction', 2, 'F-2', 90000, {
      isbn: '9780064400558',
      publisher: 'HarperCollins',
      publish_year: 1952,
    });
    const hobbit = add('The Hobbit', ['J. R. R. Tolkien'], 'Fiction', 1, 'F-4', 150000, {
      isbn: '9780547928227',
      publisher: 'Mariner',
      publish_year: 1937,
    });
    const atlas = add(
      'Oxford School Atlas',
      ['Oxford University Press'],
      'Reference',
      3,
      'R-1',
      120000,
      { publisher: 'OUP Pakistan', publish_year: 2022 },
    );
    add('Maths Tables Made Easy', ['Ayesha Siddiqui'], 'Reference', 2, 'R-3', 25000);
    add('Stories of the Prophets', ['Ibn Kathir'], 'Islamiat', 2, 'I-1', 80000);
    add('Matilda', ['Roald Dahl'], 'Fiction', 1, 'F-1', 110000, { isbn: '9780142410370' });

    // Ali has Charlotte's Web, 3 days overdue; Ayesha has The Hobbit; Sara is waiting for it.
    const loan = (copy: Copy, who: Borrower, issued: number, due: number) =>
      this.issues.push({
        id: nid('iss'),
        branch_id: 'b-main',
        copy_id: copy.id,
        book_id: copy.book_id,
        borrower_type: who.type,
        student_id: who.type === 'student' ? who.id : null,
        employee_id: who.type === 'employee' ? who.id : null,
        issued_at: addDays(this.today, issued) + 'T09:00:00Z',
        due_on: addDays(this.today, due),
        renewals: 0,
        returned_at: null,
        return_condition: null,
        fine_minor: 0,
        charge_minor: 0,
        fine_status: 'none',
      }) && (copy.status = 'issued');
    loan(this.copyOf(web.id, 0), BORROWERS[0], -17, -3);
    loan(this.copyOf(hobbit.id, 0), BORROWERS[4], -10, 20);
    this.res.push({
      id: nid('res'),
      branch_id: 'b-main',
      book_id: hobbit.id,
      borrower_type: 'student',
      student_id: 'st-sara',
      employee_id: null,
      status: 'waiting',
      copy_accession_no: null,
      ready_until: null,
      created_at: addDays(this.today, -2) + 'T10:00:00Z',
    });
    // A returned loan with a fine still due, and some history for the popular list.
    const old = this.copyOf(atlas.id, 0);
    this.issues.push({
      id: nid('iss'),
      branch_id: 'b-main',
      copy_id: old.id,
      book_id: atlas.id,
      borrower_type: 'student',
      student_id: 'st-hamza',
      employee_id: null,
      issued_at: addDays(this.today, -30) + 'T09:00:00Z',
      due_on: addDays(this.today, -16),
      renewals: 0,
      returned_at: addDays(this.today, -12) + 'T11:00:00Z',
      return_condition: 'ok',
      fine_minor: 4000,
      charge_minor: 0,
      fine_status: 'due',
    });
  }

  private copyOf(bookId: string, i: number): Copy {
    return this.copies.filter((c) => c.book_id === bookId)[i];
  }

  // ── Catalog ──

  private bookSummary(b: StoredBook): BookSummary {
    const cs = this.copies.filter((c) => c.book_id === b.id && c.status !== 'withdrawn');
    return {
      id: b.id,
      isbn: b.isbn,
      title: b.title,
      subtitle: b.subtitle,
      authors: b.authors,
      publisher: b.publisher,
      publish_year: b.publish_year,
      category: b.category,
      language: b.language,
      created_at: b.created_at,
      copies: cs.length,
      available: cs.filter((c) => c.status === 'available').length,
    };
  }

  listBooks(q = '', category = ''): BookSummary[] {
    const s = q.trim().toLowerCase();
    return this.books
      .filter((b) => !b.deleted && (!category || b.category === category))
      .filter(
        (b) =>
          !s ||
          b.title.toLowerCase().includes(s) ||
          b.authors.some((a) => a.toLowerCase().includes(s)) ||
          b.isbn === s.replace(/[-\s]/g, '') ||
          this.copies.some(
            (c) =>
              c.book_id === b.id &&
              (c.accession_no.toLowerCase() === s || c.barcode?.toLowerCase() === s),
          ),
      )
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((b) => this.bookSummary(b));
  }

  categories(): string[] {
    return [
      ...new Set(this.books.filter((b) => !b.deleted && b.category).map((b) => b.category!)),
    ].sort();
  }

  book(id: string): Book {
    const b = this.books.find((x) => x.id === id && !x.deleted);
    if (!b) throw fail(404, 'not_found', 'Book not found.');
    const { deleted: _d, ...rest } = b;
    return {
      ...rest,
      ...this.bookSummary(b),
      copy_list: this.copies
        .filter((c) => c.book_id === id)
        .sort((x, y) => x.accession_no.localeCompare(y.accession_no)),
    };
  }

  createBook(input: BookInput): Book {
    const isbn = input.isbn?.replace(/[-\s]/g, '') || null;
    if (isbn && this.books.some((b) => !b.deleted && b.isbn === isbn))
      throw fail(409, 'duplicate_isbn', 'Duplicate ISBN.');
    const b: StoredBook = {
      id: nid('book'),
      isbn,
      title: input.title.trim(),
      subtitle: input.subtitle ?? null,
      authors: input.authors,
      publisher: input.publisher ?? null,
      publish_year: input.publish_year ?? null,
      category: input.category ?? null,
      language: input.language ?? null,
      edition: input.edition ?? null,
      description: input.description ?? null,
      created_by_name: 'Demo Admin',
      created_at: new Date().toISOString(),
    };
    this.books.push(b);
    if (input.copies) this.addCopies(b.id, input.copies);
    return this.book(b.id);
  }

  updateBook(id: string, input: BookInput): Book {
    const b = this.books.find((x) => x.id === id && !x.deleted);
    if (!b) throw fail(404, 'not_found', 'Book not found.');
    const isbn = input.isbn?.replace(/[-\s]/g, '') || null;
    if (isbn && this.books.some((x) => !x.deleted && x.id !== id && x.isbn === isbn))
      throw fail(409, 'duplicate_isbn', 'Duplicate ISBN.');
    Object.assign(b, {
      isbn,
      title: input.title.trim(),
      subtitle: input.subtitle ?? null,
      authors: input.authors,
      publisher: input.publisher ?? null,
      publish_year: input.publish_year ?? null,
      category: input.category ?? null,
      language: input.language ?? null,
      edition: input.edition ?? null,
      description: input.description ?? null,
    });
    return this.book(id);
  }

  deleteBook(id: string): void {
    const b = this.books.find((x) => x.id === id && !x.deleted);
    if (!b) throw fail(404, 'not_found', 'Book not found.');
    if (
      this.copies.some((c) => c.book_id === id && (c.status === 'issued' || c.status === 'on_hold'))
    )
      throw fail(409, 'copies_issued', 'Copies are issued.');
    b.deleted = true;
    for (const c of this.copies.filter((x) => x.book_id === id)) c.status = 'withdrawn';
  }

  addCopies(bookId: string, input: CopiesInput): Book {
    const nos = input.accession_nos?.length
      ? input.accession_nos
      : Array.from(
          { length: input.count ?? 1 },
          () => `ACC-${String(++this.accession).padStart(5, '0')}`,
        );
    for (const no of nos)
      if (this.copies.some((c) => c.accession_no.toLowerCase() === no.toLowerCase()))
        throw fail(409, 'duplicate_accession', 'Taken.');
    for (const no of nos)
      this.copies.push({
        id: nid('copy'),
        book_id: bookId,
        branch_id: input.branch_id,
        branch_name: BRANCHES[input.branch_id] ?? 'Branch',
        accession_no: no,
        barcode: null,
        rack: input.rack ?? null,
        status: 'available',
        price_minor: input.price_minor ?? null,
        acquired_on: input.acquired_on ?? null,
        source: input.source ?? null,
        notes: null,
        created_at: new Date().toISOString(),
      });
    return this.book(bookId);
  }

  updateCopy(id: string, input: CopyInput): Copy {
    const c = this.copies.find((x) => x.id === id);
    if (!c) throw fail(404, 'not_found', 'Copy not found.');
    if ((c.status === 'issued') !== (input.status === 'issued'))
      throw fail(409, 'copy_issued', 'Issued.');
    if (input.barcode && this.copies.some((x) => x.id !== id && x.barcode === input.barcode))
      throw fail(409, 'duplicate_barcode', 'Taken.');
    Object.assign(c, {
      barcode: input.barcode ?? null,
      rack: input.rack ?? null,
      price_minor: input.price_minor ?? null,
      acquired_on: input.acquired_on ?? null,
      source: input.source ?? null,
      notes: input.notes ?? null,
      status: input.status,
    });
    return c;
  }

  private findCopy(code: string): Copy {
    const k = code.trim().toLowerCase();
    const c = this.copies.find(
      (x) => x.accession_no.toLowerCase() === k || x.barcode?.toLowerCase() === k,
    );
    if (!c) throw fail(404, 'not_found', 'Copy not found.');
    return c;
  }

  lookup(code: string): CopyWithBook {
    const c = this.findCopy(code);
    const b = this.books.find((x) => x.id === c.book_id)!;
    return { ...c, title: b.title, authors: b.authors };
  }

  // ── Circulation ──

  private who(i: { student_id: string | null; employee_id: string | null }): Borrower {
    return BORROWERS.find((b) => b.id === (i.student_id ?? i.employee_id))!;
  }

  private view(i: StoredIssue): Issue {
    const c = this.copies.find((x) => x.id === i.copy_id)!;
    const b = this.books.find((x) => x.id === i.book_id)!;
    const w = this.who(i);
    const late = i.returned_at ? 0 : Math.max(daysBetween(i.due_on, this.today), 0);
    return {
      ...i,
      title: b.title,
      accession_no: c.accession_no,
      borrower_name: w.name,
      borrower_code: w.code,
      overdue: late > 0,
      days_overdue: late,
    };
  }

  private resView(r: StoredRes): Reservation {
    const w = this.who(r);
    const queue = this.res.filter(
      (x) => x.status === 'waiting' && x.book_id === r.book_id && x.branch_id === r.branch_id,
    );
    return {
      ...r,
      title: this.books.find((b) => b.id === r.book_id)!.title,
      borrower_name: w.name,
      borrower_code: w.code,
      queue_position: r.status === 'waiting' ? queue.indexOf(r) + 1 : 0,
    };
  }

  listIssues(tab: LoanTab | '' = '', q = ''): Issue[] {
    const s = q.trim().toLowerCase();
    return this.issues
      .map((i) => this.view(i))
      .filter((i) =>
        tab === 'open'
          ? !i.returned_at
          : tab === 'overdue'
            ? i.overdue
            : tab === 'returned'
              ? !!i.returned_at
              : tab === 'fines_due'
                ? i.fine_status === 'due'
                : true,
      )
      .filter(
        (i) =>
          !s ||
          i.title.toLowerCase().includes(s) ||
          i.borrower_name.toLowerCase().includes(s) ||
          i.accession_no.toLowerCase() === s,
      )
      .sort((a, b) => b.issued_at.localeCompare(a.issued_at));
  }

  borrowers(q: string): Borrower[] {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return BORROWERS.filter(
      (b) => b.name.toLowerCase().includes(s) || b.code.toLowerCase().includes(s),
    );
  }

  card(type: string, id: string): BorrowerCard {
    const b = BORROWERS.find((x) => x.type === type && x.id === id);
    if (!b) throw fail(404, 'not_found', 'Borrower not found.');
    const mine = this.issues
      .filter((i) => (i.student_id ?? i.employee_id) === id)
      .map((i) => this.view(i));
    const issues = mine.filter((i) => !i.returned_at);
    const overdue = issues.filter((i) => i.overdue).length;
    const max = type === 'student' ? DEMO_POLICY.maxStudent : DEMO_POLICY.maxStaff;
    const blocked = overdue ? 'overdue' : issues.length >= max ? 'limit' : undefined;
    return {
      ...b,
      open: issues.length,
      overdue_count: overdue,
      max_books: max,
      can_borrow: !blocked,
      blocked,
      issues,
      history: mine.filter((i) => i.returned_at).slice(0, 20),
      reservations: this.res
        .filter(
          (r) =>
            (r.student_id ?? r.employee_id) === id &&
            (r.status === 'waiting' || r.status === 'ready'),
        )
        .map((r) => this.resView(r)),
      fines_due_minor: mine
        .filter((i) => i.fine_status === 'due')
        .reduce((s, i) => s + i.fine_minor + i.charge_minor, 0),
    };
  }

  issue(input: IssueInput): Issue {
    const c = input.copy_id
      ? this.copies.find((x) => x.id === input.copy_id)
      : this.findCopy(input.code ?? '');
    if (!c) throw fail(404, 'not_found', 'Copy not found.');
    const id = input.student_id ?? input.employee_id ?? '';
    const b = BORROWERS.find((x) => x.id === id);
    if (!b) throw fail(404, 'not_found', 'Borrower not found.');
    let ready: StoredRes | undefined;
    if (c.status === 'on_hold') {
      ready = this.res.find((r) => r.status === 'ready' && r.copy_accession_no === c.accession_no);
      if ((ready?.student_id ?? ready?.employee_id) !== id)
        throw fail(409, 'copy_on_hold', 'On hold.');
    } else if (c.status !== 'available') throw fail(409, 'copy_not_available', 'Not available.');
    const card = this.card(b.type, b.id);
    if (card.blocked === 'overdue') throw fail(422, 'borrower_overdue', 'Overdue.');
    if (card.blocked === 'limit') throw fail(422, 'borrower_limit', 'Limit.');
    const due =
      input.due_on ??
      addDays(this.today, b.type === 'student' ? DEMO_POLICY.loanStudent : DEMO_POLICY.loanStaff);
    if (due < this.today) throw fail(422, 'due_in_past', 'Past.');
    const i: StoredIssue = {
      id: nid('iss'),
      branch_id: c.branch_id,
      copy_id: c.id,
      book_id: c.book_id,
      borrower_type: b.type,
      student_id: b.type === 'student' ? b.id : null,
      employee_id: b.type === 'employee' ? b.id : null,
      issued_at: new Date().toISOString(),
      due_on: due,
      renewals: 0,
      returned_at: null,
      return_condition: null,
      fine_minor: 0,
      charge_minor: 0,
      fine_status: 'none',
      note: input.note ?? null,
    };
    this.issues.push(i);
    c.status = 'issued';
    if (ready) ready.status = 'fulfilled';
    return this.view(i);
  }

  /** Puts a copy back: held for the first in line, else on the shelf. Returns the reserver's name. */
  private release(c: Copy): string {
    const next = this.res.find(
      (r) => r.status === 'waiting' && r.book_id === c.book_id && r.branch_id === c.branch_id,
    );
    if (!next) {
      c.status = 'available';
      return '';
    }
    Object.assign(next, {
      status: 'ready',
      copy_accession_no: c.accession_no,
      ready_until: addDays(this.today, DEMO_POLICY.holdDays),
    });
    c.status = 'on_hold';
    return this.who(next).name;
  }

  returnBook(input: ReturnInput): Issue {
    let i: StoredIssue | undefined;
    if (input.issue_id) i = this.issues.find((x) => x.id === input.issue_id);
    else {
      const c = this.findCopy(input.code ?? '');
      i = this.issues.find((x) => x.copy_id === c.id && !x.returned_at);
      if (!i) throw fail(409, 'already_returned', 'Not on loan.');
    }
    if (!i) throw fail(404, 'not_found', 'Issue not found.');
    if (i.returned_at) throw fail(409, 'already_returned', 'Returned.');
    const c = this.copies.find((x) => x.id === i.copy_id)!;
    const cond = input.condition ?? 'ok';
    const fine = Math.max(daysBetween(i.due_on, this.today), 0) * DEMO_POLICY.finePerDay;
    const charge =
      cond === 'ok' ? 0 : (input.charge_minor ?? (cond === 'lost' ? (c.price_minor ?? 0) : 0));
    const total = fine + charge;
    Object.assign(i, {
      returned_at: new Date().toISOString(),
      return_condition: cond,
      fine_minor: fine,
      charge_minor: charge,
      fine_status:
        total === 0 ? 'none' : input.waive_fine ? 'waived' : i.student_id ? 'invoiced' : 'due',
    });
    if (i.fine_status === 'invoiced')
      Object.assign(i, {
        fine_invoice_id: nid('inv'),
        fine_invoice_no: `INV-${String(900 + seq).padStart(5, '0')}`,
      });
    let held = '';
    if (cond === 'ok') held = this.release(c);
    else c.status = cond;
    return { ...this.view(i), held_for: held || undefined };
  }

  renew(id: string): Issue {
    const i = this.issues.find((x) => x.id === id);
    if (!i) throw fail(404, 'not_found', 'Issue not found.');
    const v = this.view(i);
    if (i.returned_at) throw fail(409, 'already_returned', 'Returned.');
    if (v.overdue) throw fail(422, 'overdue', 'Overdue.');
    if (i.renewals >= DEMO_POLICY.maxRenewals) throw fail(422, 'renewal_limit', 'Limit.');
    if (
      this.res.some(
        (r) => r.status === 'waiting' && r.book_id === i.book_id && r.branch_id === i.branch_id,
      )
    )
      throw fail(422, 'reserved', 'Reserved.');
    const due = addDays(
      this.today,
      i.borrower_type === 'student' ? DEMO_POLICY.loanStudent : DEMO_POLICY.loanStaff,
    );
    i.due_on = due > i.due_on ? due : i.due_on;
    i.renewals++;
    return this.view(i);
  }

  settleFine(id: string, action: 'collect' | 'waive'): Issue {
    const i = this.issues.find((x) => x.id === id);
    if (!i) throw fail(404, 'not_found', 'Issue not found.');
    if (i.fine_status !== 'due') throw fail(409, 'no_fine_due', 'Nothing due.');
    i.fine_status = action === 'collect' ? 'collected' : 'waived';
    return this.view(i);
  }

  reservations(): Reservation[] {
    return this.res
      .filter((r) => r.status === 'waiting' || r.status === 'ready')
      .map((r) => this.resView(r))
      .sort((a, b) =>
        a.status === b.status
          ? a.created_at.localeCompare(b.created_at)
          : a.status === 'ready'
            ? -1
            : 1,
      );
  }

  reserve(input: ReservationInput): Reservation {
    const id = input.student_id ?? input.employee_id ?? '';
    const b = BORROWERS.find((x) => x.id === id);
    if (!b) throw fail(404, 'not_found', 'Borrower not found.');
    if (
      this.copies.some(
        (c) =>
          c.book_id === input.book_id &&
          c.branch_id === input.branch_id &&
          c.status === 'available',
      )
    )
      throw fail(422, 'copy_available', 'On shelf.');
    if (
      this.issues.some(
        (i) =>
          i.book_id === input.book_id && !i.returned_at && (i.student_id ?? i.employee_id) === id,
      )
    )
      throw fail(409, 'already_borrowed', 'Has it.');
    if (
      this.res.some(
        (r) =>
          r.book_id === input.book_id &&
          (r.status === 'waiting' || r.status === 'ready') &&
          (r.student_id ?? r.employee_id) === id,
      )
    )
      throw fail(409, 'already_reserved', 'Reserved.');
    const r: StoredRes = {
      id: nid('res'),
      branch_id: input.branch_id,
      book_id: input.book_id,
      borrower_type: b.type,
      student_id: b.type === 'student' ? id : null,
      employee_id: b.type === 'employee' ? id : null,
      status: 'waiting',
      copy_accession_no: null,
      ready_until: null,
      created_at: new Date().toISOString(),
    };
    this.res.push(r);
    return this.resView(r);
  }

  cancelReservation(id: string): void {
    const r = this.res.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Reservation not found.');
    if (r.status !== 'waiting' && r.status !== 'ready')
      throw fail(409, 'reservation_closed', 'Closed.');
    const held =
      r.status === 'ready'
        ? this.copies.find((c) => c.accession_no === r.copy_accession_no)
        : undefined;
    r.status = 'cancelled';
    if (held) this.release(held);
  }

  summary(): LibrarySummary {
    const live = this.copies.filter((c) => c.status !== 'withdrawn');
    const n = (s: Copy['status']) => live.filter((c) => c.status === s).length;
    return {
      titles: this.books.filter((b) => !b.deleted).length,
      copies: live.length,
      available: n('available'),
      issued: n('issued'),
      on_hold: n('on_hold'),
      lost: n('lost'),
      damaged: n('damaged'),
      overdue: this.listIssues('overdue').length,
      fines_due_minor: this.listIssues('fines_due').reduce(
        (s, i) => s + i.fine_minor + i.charge_minor,
        0,
      ),
    };
  }

  popular(): Popular[] {
    const counts = new Map<string, number>();
    for (const i of this.issues) counts.set(i.book_id, (counts.get(i.book_id) ?? 0) + 1);
    return [...counts]
      .map(([id, issues]) => {
        const b = this.books.find((x) => x.id === id)!;
        return { book_id: id, title: b.title, authors: b.authors, issues };
      })
      .sort((a, b) => b.issues - a.issues || a.title.localeCompare(b.title))
      .slice(0, 20);
  }

  // ── Families ──

  myChildren(): { student_id: string; full_name: string }[] {
    return [
      { student_id: 'st-ali', full_name: 'Ali Raza' },
      { student_id: 'st-sara', full_name: 'Sara Khan' },
    ];
  }

  myLibrary(studentId: string): MyLibrary {
    if (!this.myChildren().some((c) => c.student_id === studentId))
      throw fail(404, 'not_found', 'Student not found.');
    const mine = this.issues.filter((i) => i.student_id === studentId).map((i) => this.view(i));
    return {
      issues: mine.filter((i) => !i.returned_at).sort((a, b) => a.due_on.localeCompare(b.due_on)),
      history: mine
        .filter((i) => !!i.returned_at)
        .sort((a, b) => b.returned_at!.localeCompare(a.returned_at!)),
      reservations: this.res
        .filter(
          (r) => r.student_id === studentId && (r.status === 'waiting' || r.status === 'ready'),
        )
        .map((r) => this.resView(r)),
    };
  }
}
