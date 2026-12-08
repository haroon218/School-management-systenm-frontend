import { describe, expect, it } from 'vitest';
import { FamilyDemo } from './demo';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

describe('FamilyDemo', () => {
  it('lists the family’s children', () => {
    expect(new FamilyDemo().children().map((c) => c.full_name)).toEqual([
      'Ahmed Khan',
      'Ayesha Khan',
    ]);
  });

  it('marks a notice read when opened and acknowledges only those that ask', () => {
    const d = new FamilyDemo();
    expect(d.listNotices(true).map((n) => n.id)).toEqual(['n-1']);
    expect(d.notice('n-1').read_at).not.toBeNull();
    expect(d.listNotices(true)).toEqual([]);
    expect(d.acknowledge('n-1').acknowledged_at).not.toBeNull();
    expect(code(() => d.acknowledge('n-2'))).toBe('no_ack_needed');
    expect(code(() => d.notice('nope'))).toBe('not_found');
  });

  it('sums what Ahmed owes, with last month overdue and this month still to come', () => {
    const f = new FamilyDemo().fees('stu-1');
    expect(f.balance_minor).toBe(2700000);
    expect(f.overdue_minor).toBe(1200000);
    expect(f.next_due).not.toBeNull();
    expect(f.invoices.map((i) => i.number)).toEqual(['INV-00161', 'INV-00131', 'INV-00101']);
    expect(f.payments[0].receipt_no).toBe('RCT-00112');
    expect('lines' in f.invoices[0]).toBe(false);
  });

  it('shows Ayesha paid up with an advance', () => {
    const d = new FamilyDemo();
    const f = d.fees('stu-5');
    expect(f.overdue_minor).toBe(0);
    expect(f.available_credit_minor).toBe(200000);
    expect(f.balance_minor).toBe(1400000 - 200000);
    expect(d.payment('pay-4').allocations[0].invoice_number).toBe('INV-00132');
    expect(code(() => d.fees('stu-x'))).toBe('not_found');
    expect(code(() => d.invoice('nope'))).toBe('not_found');
  });

  it('marks weekdays up to today and counts them', () => {
    const d = new FamilyDemo();
    const a = d.attendance('stu-1');
    expect(a.counts.total).toBe(a.days.length);
    const weekday = (iso: string) => {
      const [y, m, dd] = iso.split('-').map(Number);
      return new Date(y, m - 1, dd).getDay();
    };
    expect(a.days.every((x) => weekday(x.date) !== 0 && weekday(x.date) !== 6)).toBe(true);
    expect(d.attendance('stu-1', '2001-01').days).toEqual([]);
    expect(d.attendance('stu-1', '2001-01').percentage).toBeNull();
    expect(code(() => d.attendance('stu-1', 'March'))).toBe('invalid_month');
    expect(d.attendance('stu-5').today).toBeNull();
  });

  it('gives each child five lessons a weekday and covers Ahmed’s first lesson today', () => {
    const d = new FamilyDemo();
    const t = d.timetable('stu-1');
    expect(t.slots).toHaveLength(25);
    expect(new Set(t.slots.map((s) => s.weekday))).toEqual(new Set([1, 2, 3, 4, 5]));
    const wd = new Date().getDay();
    expect(t.substitutions).toHaveLength(wd >= 1 && wd <= 5 ? 1 : 0);
    expect(d.timetable('stu-1', '2001-01-03').substitutions).toEqual([]);
    expect(d.timetable('stu-5').substitutions).toEqual([]);
  });

  it('lists published results and opens one with its subjects', () => {
    const d = new FamilyDemo();
    expect(d.results('stu-1').map((r) => r.title)).toEqual(['Mid-term', 'First term']);
    expect('detail' in d.results('stu-1')[0]).toBe(false);
    const r = d.result('res-1');
    expect(r.subjects.map((s) => s.subject_name)).toContain('Maths');
    expect(r.total_obtained).toBe(82 + 91 + 68 + 73);
    expect(code(() => d.result('nope'))).toBe('not_found');
  });

  it('lists homework and hands in an answer once, not after marking', () => {
    const d = new FamilyDemo();
    const list = d.homeworkList('stu-1');
    expect(list.map((h) => h.status)).toContain('graded');
    expect(list.find((h) => h.id === 'hw-1')?.attachment_count).toBe(1);
    const done = d.submit('hw-2', 'stu-1', 'We went to the zoo.');
    expect(done.submission.status).toBe('submitted');
    expect(done.submission.content).toBe('We went to the zoo.');
    expect(code(() => d.submit('hw-3', 'stu-1', 'again'))).toBe('already_graded');
    expect(code(() => d.homework('hw-4', 'stu-1'))).toBe('not_found');
  });

  it('shares materials and refuses demo files', () => {
    const d = new FamilyDemo();
    expect(d.materials('stu-1').map((m) => m.kind)).toEqual(['file', 'link', 'note']);
    expect(d.materials('stu-5')).toEqual([]);
    expect(code(() => d.fileLink('f-m-1'))).toBe('demo_file');
  });

  it('keeps conversations: unread until opened, replies and new threads', () => {
    const d = new FamilyDemo();
    expect(d.threads()[0].unread).toBe(1);
    d.thread('t-1');
    expect(d.threads()[0].unread).toBe(0);
    expect(d.reply('t-1', ' Thanks! ').body).toBe('Thanks!');
    expect(code(() => d.reply('t-1', '  '))).toBe('validation');
    const t = d.startThread('stu-5', 'Sports kit', 'Does Ayesha need her kit on Friday?');
    expect(t.participants.map((p) => p.full_name)).toContain('Mr. Bilal Ahmed');
    expect(d.threads().map((x) => x.id)).toContain(t.id);
  });

  it('counts unread notifications and marks them read', () => {
    const d = new FamilyDemo();
    expect(d.unread().notifications).toBe(2);
    d.readNotification('an-1');
    expect(d.unread().notifications).toBe(1);
    d.readAll();
    expect(d.unread().notifications).toBe(0);
    expect(code(() => d.readNotification('nope'))).toBe('not_found');
  });

  it('lets a family acknowledge a published report card with a note', () => {
    const d = new FamilyDemo();
    const [latest, older] = d.results('stu-1');
    expect(latest!.acknowledged_at).toBeNull();
    expect(older!.acknowledged_at).toBeTruthy();
    expect(code(() => d.acknowledgeResult(latest!.id, 'x'.repeat(501)))).toBe('validation');
    const a = d.acknowledgeResult(latest!.id, ' Thank you. ');
    expect(a.comment).toBe('Thank you.');
    expect(d.results('stu-1')[0]!.acknowledged_at).toBe(a.acknowledged_at);
    expect(d.result(latest!.id)).toMatchObject({ ack_comment: 'Thank you.' });
    expect(code(() => d.acknowledgeResult('nope', ''))).toBe('not_found');
  });
});
