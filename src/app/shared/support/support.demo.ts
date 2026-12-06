import type {
  NewTicket,
  SupportAgent,
  SupportInbox,
  Ticket,
  TicketMessage,
  TicketThread,
  TriageInput,
} from './support.models';

/** In-memory support desk shared by the demo school (Greenfield) and the demo console. */

const H = 3_600_000;
const SCHOOLS = {
  greenfield: { id: 'demo-t01', name: 'Greenfield Grammar School', slug: 'greenfield' },
  valley: { id: 'demo-t02', name: 'Beaconhouse Valley Campus', slug: 'valley-campus' },
  alnoor: { id: 'demo-t03', name: 'Al Noor International', slug: 'al-noor' },
  riverside: { id: 'demo-t04', name: 'Riverside Academy', slug: 'riverside' },
  hillcrest: { id: 'demo-t05', name: 'Hillcrest Montessori', slug: 'hillcrest' },
  lakeview: { id: 'demo-t06', name: 'Lakeview Public School', slug: 'lakeview' },
};
type SchoolKey = keyof typeof SCHOOLS;

const AGENTS: SupportAgent[] = [
  { id: 'demo-platform-admin', name: 'Pat Platform', role: 'super_admin' },
  { id: 'agent-zara', name: 'Zara Qureshi', role: 'support' },
  { id: 'agent-omar', name: 'Omar Siddiqui', role: 'billing' },
];
const ME = AGENTS[0];
/** The demo school's signed-in user (demo-session.ts). */
const SCHOOL_USER = 'Sana Malik';

interface Row extends Omit<TicketThread, 'unread' | 'messages' | 'school'> {
  school: SchoolKey;
  school_unread: boolean;
  platform_unread: boolean;
}

type Msg = [hoursAgo: number, fromPlatform: boolean, author: string, body: string];

interface Seed {
  school: SchoolKey;
  subject: string;
  category: Ticket['category'];
  priority?: Ticket['priority'];
  status: Ticket['status'];
  assignee?: number;
  schoolUnread?: boolean;
  platformUnread?: boolean;
  msgs: Msg[];
}

const SEEDS: Seed[] = [
  {
    school: 'greenfield',
    subject: 'March fee collection report is one invoice short',
    category: 'problem',
    priority: 'urgent',
    status: 'answered',
    assignee: 1,
    schoolUnread: true,
    msgs: [
      [
        27,
        false,
        SCHOOL_USER,
        'The March collection report shows PKR 4,812,500 but our cash book has PKR 4,830,000. Looks like one invoice (INV-2026-1187) is missing from the total. Board meeting is on Thursday, so this is a bit urgent.',
      ],
      [
        25,
        true,
        'Zara Qureshi',
        'Thanks Sana, I can see it. INV-2026-1187 was paid on 31 March at 11:58 pm and recorded in UTC, which put it in April. I’m checking whether the report should use your school’s time zone.',
      ],
      [
        2,
        true,
        'Zara Qureshi',
        'Fixed. The report now uses Asia/Karachi for every date, and March shows PKR 4,830,000. Could you refresh and confirm it matches your cash book?',
      ],
    ],
  },
  {
    school: 'greenfield',
    subject: 'How do I give the exam coordinator access to only Class 9 and 10?',
    category: 'question',
    status: 'open',
    msgs: [
      [
        3,
        false,
        SCHOOL_USER,
        'Our new exam coordinator should enter marks for Class 9 and 10 only, at the Main campus. Which role should I give her, and can I limit it to those classes?',
      ],
    ],
  },
  {
    school: 'greenfield',
    subject: 'Import last year’s results from our old system',
    category: 'data',
    status: 'resolved',
    assignee: 1,
    msgs: [
      [
        24 * 12,
        false,
        SCHOOL_USER,
        'We have last year’s results in Excel from our old software. Can we bring them in so report cards show history?',
      ],
      [
        24 * 12 - 3,
        true,
        'Zara Qureshi',
        'Yes. Send the file through the Imports page (Students → Import → Results). I’ve attached the column layout in the help article; match the headers and it maps automatically.',
      ],
      [24 * 11, false, SCHOOL_USER, 'Done, 1,180 rows imported. Thank you!'],
    ],
  },
  {
    school: 'alnoor',
    subject: 'Parents can’t sign in to the mobile app after the update',
    category: 'problem',
    priority: 'urgent',
    status: 'open',
    platformUnread: true,
    msgs: [
      [
        1.5,
        false,
        'Farah Iqbal',
        'Since this morning several parents say the app shows "Something went wrong" after they enter the code. At least 30 calls so far. Android mostly.',
      ],
    ],
  },
  {
    school: 'riverside',
    subject: 'Upgrade to Growth before the new session',
    category: 'billing',
    status: 'open',
    assignee: 2,
    msgs: [
      [
        30,
        false,
        'Daniel Brooks',
        'We’re about to cross 500 students. Can we move to Growth yearly from 1 April, and will the invoice show the pro-rated amount?',
      ],
      [
        28,
        true,
        'Omar Siddiqui',
        'Happy to. Growth yearly from 1 April is fine; I’ll pro-rate the remaining Starter month. Do you want hostel and transport switched on too?',
      ],
      [
        26,
        false,
        'Daniel Brooks',
        'Transport yes, hostel no. Please send the invoice to accounts@riverside.edu.',
      ],
    ],
  },
  {
    school: 'valley',
    subject: 'Timetable clash report shows a teacher twice on Tuesdays',
    category: 'problem',
    status: 'open',
    platformUnread: true,
    msgs: [
      [
        6,
        false,
        'Hina Rauf',
        'Mr. Tariq shows in 7-B and 8-A in period 3 on Tuesday, but the clash checker says there’s no conflict. Screenshot sent by email.',
      ],
    ],
  },
  {
    school: 'hillcrest',
    subject: 'Let parents pay fees in two instalments',
    category: 'idea',
    status: 'answered',
    assignee: 0,
    msgs: [
      [
        24 * 4,
        false,
        'Maryam Aziz',
        'Many of our parents ask to split the term fee in two. Could invoices support instalments?',
      ],
      [
        24 * 3,
        true,
        'Pat Platform',
        'Great idea, and you’re not the only school asking. It’s on the fees roadmap for next term. Meanwhile you can create two fee items with different due dates.',
      ],
    ],
  },
  {
    school: 'lakeview',
    subject: 'Bulk SMS credits not showing after top-up',
    category: 'billing',
    status: 'resolved',
    assignee: 2,
    msgs: [
      [
        24 * 6,
        false,
        'Usman Ghani',
        'We paid for 5,000 SMS credits yesterday but the meter still shows 120.',
      ],
      [
        24 * 6 - 2,
        true,
        'Omar Siddiqui',
        'Payment found and credits added. The meter refreshes hourly; it shows 5,120 now.',
      ],
    ],
  },
];

let rows: Row[] | null = null;
let seq = 1040;

function build(now = Date.now()): Row[] {
  seq = 1040;
  return SEEDS.map((s, i) => {
    const at = (h: number) => new Date(now - h * H).toISOString();
    const thread: TicketMessage[] = s.msgs.map(([h, fp, author, body], j) => ({
      id: `msg-${i}-${j}`,
      from_platform: fp,
      author,
      body,
      created_at: at(h),
    }));
    const last = thread[thread.length - 1];
    return {
      id: `ticket-${i + 1}`,
      number: 1001 + i * 5,
      subject: s.subject,
      category: s.category,
      priority: s.priority ?? 'normal',
      status: s.status,
      opened_by: thread[0].author,
      last_message_at: last.created_at,
      created_at: thread[0].created_at,
      resolved_at: s.status === 'resolved' ? last.created_at : null,
      assignee:
        s.assignee === undefined
          ? null
          : { id: AGENTS[s.assignee].id, name: AGENTS[s.assignee].name },
      school: s.school,
      school_unread: !!s.schoolUnread,
      platform_unread: !!s.platformUnread,
      thread,
    };
  });
}

const all = (): Row[] => (rows ??= build());

/** Resets the demo desk (tests). */
export function resetSupportDemo(): void {
  rows = null;
}

function view(r: Row, side: 'school' | 'platform', withThread: true): TicketThread;
function view(r: Row, side: 'school' | 'platform', withThread: false): Ticket;
function view(r: Row, side: 'school' | 'platform', withThread: boolean): Ticket | TicketThread {
  const { school, school_unread, platform_unread, thread, ...rest } = r;
  const t: Ticket = {
    ...structuredClone(rest),
    unread: side === 'school' ? school_unread : platform_unread,
    messages: thread.length,
    ...(side === 'platform' ? { school: { ...SCHOOLS[school] } } : {}),
  };
  return withThread ? { ...t, thread: structuredClone(thread) } : t;
}

const order = (a: Row, b: Row) =>
  Number(a.status === 'resolved') - Number(b.status === 'resolved') ||
  b.last_message_at.localeCompare(a.last_message_at);

function find(id: string, school?: SchoolKey): Row {
  const r = all().find((x) => x.id === id && (!school || x.school === school));
  if (!r) throw new Error('Ticket not found');
  return r;
}

// ── School side (the demo school is Greenfield) ───────────────────────────

export function demoSchoolTickets(): Ticket[] {
  return all()
    .filter((r) => r.school === 'greenfield')
    .sort(order)
    .map((r) => view(r, 'school', false));
}

export function demoSchoolTicket(id: string): TicketThread {
  const r = find(id, 'greenfield');
  r.school_unread = false;
  return view(r, 'school', true);
}

export function demoOpenTicket(t: NewTicket): TicketThread {
  const now = new Date().toISOString();
  const r: Row = {
    id: `ticket-new-${++seq}`,
    number: 1001 + SEEDS.length * 5 + seq - 1040,
    subject: t.subject.trim(),
    category: t.category,
    priority: t.priority,
    status: 'open',
    opened_by: SCHOOL_USER,
    last_message_at: now,
    created_at: now,
    resolved_at: null,
    assignee: null,
    school: 'greenfield',
    school_unread: false,
    platform_unread: true,
    thread: [
      {
        id: `msg-new-${seq}`,
        from_platform: false,
        author: SCHOOL_USER,
        body: t.body.trim(),
        created_at: now,
      },
    ],
  };
  all().unshift(r);
  return view(r, 'school', true);
}

function addMessage(r: Row, platform: boolean, author: string, body: string): void {
  const now = new Date().toISOString();
  r.thread.push({
    id: `msg-${r.id}-${r.thread.length}`,
    from_platform: platform,
    author,
    body: body.trim(),
    created_at: now,
  });
  r.last_message_at = now;
  r.resolved_at = null;
  if (platform) {
    r.status = 'answered';
    r.school_unread = true;
    r.assignee ??= { id: ME.id, name: ME.name };
  } else {
    r.status = 'open';
    r.platform_unread = true;
  }
}

export function demoSchoolReply(id: string, body: string): TicketThread {
  const r = find(id, 'greenfield');
  addMessage(r, false, SCHOOL_USER, body);
  return view(r, 'school', true);
}

export function demoResolveTicket(id: string): TicketThread {
  const r = find(id, 'greenfield');
  if (r.status !== 'resolved') {
    r.status = 'resolved';
    r.resolved_at = new Date().toISOString();
  }
  return view(r, 'school', true);
}

// ── Console side ──────────────────────────────────────────────────────────

export function demoSupportInbox(): SupportInbox {
  const list = all();
  const counts = { open: 0, answered: 0, resolved: 0, unread: 0, urgent: 0 };
  for (const r of list) {
    counts[r.status]++;
    if (r.platform_unread) counts.unread++;
    if (r.priority === 'urgent' && r.status !== 'resolved') counts.urgent++;
  }
  const rank = (r: Row) => (r.status === 'open' ? 0 : r.status === 'answered' ? 1 : 2);
  const items = [...list]
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Number(b.priority === 'urgent') - Number(a.priority === 'urgent') ||
        b.last_message_at.localeCompare(a.last_message_at),
    )
    .map((r) => view(r, 'platform', false));
  return { items, counts, agents: structuredClone(AGENTS) };
}

export function demoSupportTicket(id: string): TicketThread {
  const r = find(id);
  r.platform_unread = false;
  return view(r, 'platform', true);
}

export function demoSupportReply(id: string, body: string): TicketThread {
  const r = find(id);
  addMessage(r, true, ME.name, body);
  return view(r, 'platform', true);
}

export function demoTriage(id: string, input: TriageInput): TicketThread {
  const r = find(id);
  if (input.priority) r.priority = input.priority;
  if (input.unassign) r.assignee = null;
  else if (input.assigned_to) {
    const a = AGENTS.find((x) => x.id === input.assigned_to);
    if (!a) throw new Error('Tickets can only go to Campus OS staff.');
    r.assignee = { id: a.id, name: a.name };
  }
  if (input.status && input.status !== r.status) {
    r.status = input.status;
    r.resolved_at = input.status === 'resolved' ? new Date().toISOString() : null;
  }
  return view(r, 'platform', true);
}
