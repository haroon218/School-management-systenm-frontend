import type { HttpErrorResponse } from '@angular/common/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { LibraryDemoBackend } from './library.demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as HttpErrorResponse).error.code as string;
  }
  return 'no error';
};

describe('LibraryDemoBackend', () => {
  let d: LibraryDemoBackend;
  beforeEach(() => (d = new LibraryDemoBackend()));

  it('searches the catalog by title, author, ISBN and accession number', () => {
    expect(d.listBooks('hobbit').map((b) => b.title)).toEqual(['The Hobbit']);
    expect(d.listBooks('dahl').map((b) => b.title)).toEqual(['Matilda']);
    expect(d.listBooks('978-0-06-440055-8').map((b) => b.title)).toEqual(['Charlotte’s Web']);
    expect(d.listBooks('acc-00003').map((b) => b.title)).toEqual(['The Hobbit']);
    expect(d.listBooks('', 'Reference').length).toBe(2);
    expect(d.categories()).toEqual(['Fiction', 'Islamiat', 'Reference']);
    const web = d.listBooks('charlotte')[0];
    expect([web.copies, web.available]).toEqual([2, 1]);
  });

  it('adds titles and copies with the next accession numbers', () => {
    expect(code(() => d.createBook({ title: 'Dup', authors: [], isbn: '9780064400558' }))).toBe(
      'duplicate_isbn',
    );
    const b = d.createBook({
      title: 'New',
      authors: ['A'],
      copies: { branch_id: 'b-main', count: 2 },
    });
    expect(b.copy_list.map((c) => c.accession_no)).toEqual(['ACC-00012', 'ACC-00013']);
    expect(
      code(() => d.addCopies(b.id, { branch_id: 'b-main', accession_nos: ['acc-00001'] })),
    ).toBe('duplicate_accession');
    const hobbit = d.listBooks('hobbit')[0];
    expect(code(() => d.deleteBook(hobbit.id))).toBe('copies_issued');
  });

  it('blocks a borrower with an overdue book until it comes back, billing the fine', () => {
    expect(d.summary()).toMatchObject({
      titles: 6,
      copies: 11,
      issued: 2,
      overdue: 1,
      fines_due_minor: 4000,
    });
    let ali = d.card('student', 'st-ali');
    expect([ali.blocked, ali.can_borrow, ali.issues[0].days_overdue]).toEqual([
      'overdue',
      false,
      3,
    ]);
    expect(code(() => d.issue({ code: 'ACC-00005', student_id: 'st-ali' }))).toBe(
      'borrower_overdue',
    );
    expect(code(() => d.renew(ali.issues[0].id))).toBe('overdue');

    const r = d.returnBook({ code: 'acc-00001' });
    expect([r.fine_minor, r.fine_status, !!r.fine_invoice_no]).toEqual([3000, 'invoiced', true]);
    expect(code(() => d.returnBook({ issue_id: r.id }))).toBe('already_returned');
    ali = d.card('student', 'st-ali');
    expect([ali.can_borrow, ali.open, ali.history.length]).toEqual([true, 0, 1]);
    const loan = d.issue({ code: 'ACC-00005', student_id: 'st-ali' });
    expect(loan.overdue).toBe(false);
    expect(code(() => d.issue({ code: 'ACC-00005', student_id: 'st-sara' }))).toBe(
      'copy_not_available',
    );
  });

  it('holds a returned copy for the first in line', () => {
    const ayesha = d.card('employee', 'em-ayesha');
    expect(code(() => d.renew(ayesha.issues[0].id))).toBe('reserved');
    const r = d.returnBook({ issue_id: ayesha.issues[0].id });
    expect([r.fine_status, r.held_for]).toEqual(['none', 'Sara Khan']);
    expect(d.reservations()[0]).toMatchObject({ status: 'ready', copy_accession_no: 'ACC-00003' });
    expect(code(() => d.issue({ code: 'ACC-00003', student_id: 'st-hamza' }))).toBe('copy_on_hold');
    d.issue({ code: 'ACC-00003', student_id: 'st-sara' });
    expect(d.reservations()).toEqual([]);
    expect(
      code(() => d.reserve({ book_id: r.book_id, branch_id: 'b-main', student_id: 'st-sara' })),
    ).toBe('already_borrowed');
  });

  it('renews up to the limit and refuses a reservation while a copy is on the shelf', () => {
    const atlas = d.listBooks('atlas')[0];
    expect(
      code(() => d.reserve({ book_id: atlas.id, branch_id: 'b-main', student_id: 'st-zara' })),
    ).toBe('copy_available');
    const loan = d.issue({ code: 'ACC-00005', student_id: 'st-zara' });
    d.renew(loan.id);
    expect(d.renew(loan.id).renewals).toBe(2);
    expect(code(() => d.renew(loan.id))).toBe('renewal_limit');
  });

  it('charges staff for a lost copy at the desk, then settles it', () => {
    const loan = d.issue({ code: 'ACC-00011', employee_id: 'em-bilal' });
    const r = d.returnBook({ issue_id: loan.id, condition: 'lost' });
    expect([r.charge_minor, r.fine_status]).toEqual([110000, 'due']);
    expect(d.listIssues('fines_due').length).toBe(2);
    expect(d.settleFine(r.id, 'collect').fine_status).toBe('collected');
    expect(code(() => d.settleFine(r.id, 'waive'))).toBe('no_fine_due');
    expect(d.summary().lost).toBe(1);
  });

  it('cancelling a ready reservation puts the copy back on the shelf', () => {
    const ayesha = d.card('employee', 'em-ayesha');
    d.returnBook({ issue_id: ayesha.issues[0].id });
    const res = d.reservations()[0];
    d.cancelReservation(res.id);
    expect(code(() => d.cancelReservation(res.id))).toBe('reservation_closed');
    expect(d.listBooks('hobbit')[0].available).toBe(1);
  });

  it('shows a family their child’s loans, reservations and returned books', () => {
    expect(d.myChildren().map((c) => c.student_id)).toEqual(['st-ali', 'st-sara']);
    const ali = d.myLibrary('st-ali');
    expect(ali.issues.map((i) => i.title)).toEqual(['Charlotte’s Web']);
    expect(ali.issues[0].overdue).toBe(true);
    expect(ali.reservations).toEqual([]);
    const sara = d.myLibrary('st-sara');
    expect(sara.issues).toEqual([]);
    expect(sara.reservations.map((r) => [r.title, r.queue_position])).toEqual([['The Hobbit', 1]]);
    expect(code(() => d.myLibrary('st-hamza'))).toBe('not_found');
  });
});
