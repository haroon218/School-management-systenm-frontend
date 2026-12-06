import {
  demoOpenTicket,
  demoResolveTicket,
  demoSchoolReply,
  demoSchoolTicket,
  demoSchoolTickets,
  demoSupportInbox,
  demoSupportReply,
  demoSupportTicket,
  demoTriage,
  resetSupportDemo,
} from './support.demo';
import {
  overdue,
  threadDays,
  ticketError,
  ticketRef,
  waiting,
  when,
  type TicketMessage,
} from './support.models';

const NOW = new Date('2026-12-06T12:00:00');
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

describe('support models', () => {
  it('formats refs and relative times', () => {
    expect(ticketRef({ number: 1042 })).toBe('#1042');
    expect(when(ago(0), NOW)).toBe('Just now');
    expect(when(ago(0.5), NOW)).toBe('30 min ago');
    expect(when(ago(5), NOW)).toBe('5 h ago');
    expect(when(ago(24), NOW)).toBe('Yesterday');
    expect(when(ago(72), NOW)).toBe('3 days ago');
    expect(when(ago(24 * 20), NOW)).toBe('16 Nov');
  });

  it('measures how long a school has waited on us', () => {
    expect(waiting({ status: 'answered', last_message_at: ago(3) }, NOW)).toBeNull();
    expect(waiting({ status: 'open', last_message_at: ago(0.25) }, NOW)).toBe('15m');
    expect(waiting({ status: 'open', last_message_at: ago(5) }, NOW)).toBe('5h');
    expect(waiting({ status: 'open', last_message_at: ago(72) }, NOW)).toBe('3d');
    expect(overdue({ status: 'open', last_message_at: ago(25) }, NOW)).toBe(true);
    expect(overdue({ status: 'open', last_message_at: ago(23) }, NOW)).toBe(false);
    expect(overdue({ status: 'resolved', last_message_at: ago(99) }, NOW)).toBe(false);
  });

  it('groups a thread by day', () => {
    const m = (id: string, h: number): TicketMessage => ({
      id,
      from_platform: false,
      author: 'A',
      body: 'x',
      created_at: ago(h),
    });
    const days = threadDays([m('a', 24 * 40), m('b', 26), m('c', 2), m('d', 1)], NOW);
    expect(days.map((d) => d.label)).toEqual(['27 October', 'Yesterday', 'Today']);
    expect(days[2].messages.map((x) => x.id)).toEqual(['c', 'd']);
  });

  it('checks a new ticket', () => {
    expect(ticketError({ subject: 'x', body: 'y' })).toMatch(/Pick/);
    expect(ticketError({ category: 'question', subject: ' ', body: 'y' })).toMatch(/subject/);
    expect(ticketError({ category: 'question', subject: 'x'.repeat(151), body: 'y' })).toMatch(
      /150/,
    );
    expect(ticketError({ category: 'question', subject: 'x', body: '' })).toMatch(/Describe/);
    expect(ticketError({ category: 'idea', subject: 'x', body: 'y' })).toBeNull();
  });
});

describe('support demo desk', () => {
  beforeEach(() => resetSupportDemo());

  it('shows the demo school only its own tickets, unresolved first', () => {
    const mine = demoSchoolTickets();
    expect(mine).toHaveLength(3);
    expect(mine.every((t) => t.school === undefined)).toBe(true);
    expect(mine[mine.length - 1].status).toBe('resolved');
    expect(mine.find((t) => t.unread)).toBeTruthy();
  });

  it('runs a ticket round trip between the school and the console', () => {
    const t = demoOpenTicket({
      subject: ' Help ',
      category: 'question',
      priority: 'urgent',
      body: 'Hi',
    });
    expect(t.status).toBe('open');
    expect(t.subject).toBe('Help');

    let inbox = demoSupportInbox();
    const row = inbox.items.find((x) => x.id === t.id)!;
    expect(row.unread).toBe(true);
    expect(row.school?.slug).toBe('greenfield');
    expect(inbox.items[0].status).toBe('open');

    expect(demoSupportTicket(t.id).unread).toBe(false);
    const answered = demoSupportReply(t.id, 'On it');
    expect(answered.status).toBe('answered');
    expect(answered.assignee?.name).toBe('Pat Platform');
    expect(demoSchoolTickets().find((x) => x.id === t.id)?.unread).toBe(true);
    expect(demoSchoolTicket(t.id).thread).toHaveLength(2);

    expect(demoResolveTicket(t.id).status).toBe('resolved');
    expect(demoSchoolReply(t.id, 'Back again').status).toBe('open');

    const tri = demoTriage(t.id, { priority: 'normal', unassign: true, status: 'resolved' });
    expect(tri.priority).toBe('normal');
    expect(tri.assignee).toBeNull();
    expect(tri.resolved_at).not.toBeNull();
    expect(() => demoTriage(t.id, { assigned_to: 'nobody' })).toThrow(/Campus OS staff/);
    inbox = demoSupportInbox();
    expect(inbox.counts.resolved).toBe(3);
  });
});
