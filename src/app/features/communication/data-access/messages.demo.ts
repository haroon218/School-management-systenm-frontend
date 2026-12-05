import { fail } from './comms.demo';
import type {
  Message,
  Participant,
  Recipients,
  StartThread,
  StudentPick,
  Thread,
  ThreadSummary,
} from './messages.models';

const ME = 'demo-user';
const ME_NAME = 'Sana Malik';
const PAGE = 50;

interface DemoStudent extends StudentPick {
  guardians: Participant[];
}

const STUDENTS: DemoStudent[] = [
  {
    id: 'st-1',
    full_name: 'Ali Raza',
    admission_no: 'ADM-0001',
    class_label: 'Grade 5 A',
    guardians: [{ user_id: 'u-raza', full_name: 'Raza Ahmed', role: 'guardian' }],
  },
  {
    id: 'st-2',
    full_name: 'Hira Khan',
    admission_no: 'ADM-0002',
    class_label: 'Grade 5 A',
    guardians: [
      { user_id: 'u-nadia', full_name: 'Nadia Khan', role: 'guardian' },
      { user_id: 'u-imran', full_name: 'Imran Khan', role: 'guardian' },
    ],
  },
  {
    id: 'st-3',
    full_name: 'Bilal Ahmed',
    admission_no: 'ADM-0003',
    class_label: 'Grade 6 B',
    guardians: [{ user_id: 'u-tariq', full_name: 'Tariq Ahmed', role: 'guardian' }],
  },
  {
    id: 'st-4',
    full_name: 'Zara Siddiqui',
    admission_no: 'ADM-0004',
    class_label: 'Grade 4 A',
    guardians: [],
  },
];

interface DemoThread {
  id: string;
  student: DemoStudent;
  subject: string;
  people: Participant[];
  messages: Message[];
  lastRead: Record<string, string>;
  created_at: string;
}

let seq = 100;
const nextId = (p: string) => `${p}-${++seq}`;

/** In-memory conversations for the demo workspace. */
export class MessagesDemoBackend {
  private readonly threads: DemoThread[] = [];

  constructor(now = Date.now()) {
    const at = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();
    const me: Participant = { user_id: ME, full_name: ME_NAME, role: 'staff' };
    const seed = (
      s: DemoStudent,
      subject: string,
      lines: [string, string, number][],
      readUpTo: number,
    ) => {
      const t: DemoThread = {
        id: nextId('th'),
        student: s,
        subject,
        people: [me, ...s.guardians],
        messages: [],
        lastRead: {},
        created_at: at(lines[0][2]),
      };
      for (const [who, body, ago] of lines) {
        const p = t.people.find((x) => x.user_id === who)!;
        t.messages.push({
          id: nextId('msg'),
          sender_id: p.user_id,
          sender_name: p.full_name,
          body,
          mine: false,
          created_at: at(ago),
        });
      }
      t.lastRead[ME] = at(readUpTo);
      this.threads.push(t);
    };
    seed(
      STUDENTS[0],
      'Maths homework',
      [
        [ME, 'Ali has missed his maths homework twice this week. Is everything all right?', 2880],
        [
          'u-raza',
          'Thank you for letting us know. He was unwell; we will make sure he catches up.',
          2700,
        ],
        [ME, 'No problem. He can hand it in on Monday.', 2690],
        ['u-raza', 'He finished it last night. Could you check page 42 again?', 35],
      ],
      2690,
    );
    seed(
      STUDENTS[1],
      'Science fair',
      [
        [
          ME,
          'Hira has been picked for the science fair team. Practice is on Thursdays after school.',
          4320,
        ],
        ['u-nadia', "That's wonderful news! She'll be there.", 4200],
      ],
      4200,
    );
  }

  students(q: string): StudentPick[] {
    const s = q.trim().toLowerCase();
    return STUDENTS.filter(
      (x) => x.full_name.toLowerCase().includes(s) || x.admission_no.toLowerCase().startsWith(s),
    ).map(({ guardians: _, ...x }) => x);
  }

  list(
    studentId?: string,
    limit = 25,
    cursor?: string,
  ): { items: ThreadSummary[]; next_cursor: string | null } {
    const all = this.threads
      .filter((t) => !studentId || t.student.id === studentId)
      .map((t) => this.summary(t))
      .sort(
        (a, b) => b.last_message_at.localeCompare(a.last_message_at) || b.id.localeCompare(a.id),
      );
    const start = Number(cursor ?? 0);
    const more = start + limit < all.length;
    return {
      items: all.slice(start, start + limit),
      next_cursor: more ? String(start + limit) : null,
    };
  }

  unread(): number {
    return this.threads.filter((t) => this.unreadIn(t) > 0).length;
  }

  recipients(studentId: string): Recipients {
    const s = STUDENTS.find((x) => x.id === studentId);
    if (!s) throw fail(404, 'not_found', 'Student not found.');
    if (!s.guardians.length)
      throw fail(
        422,
        'no_portal_guardians',
        "None of this student's guardians has a portal account yet.",
      );
    return { student_name: s.full_name, as: 'staff', to: s.guardians };
  }

  start(r: StartThread): Thread {
    const body = r.body.trim();
    if (!body) throw fail(422, 'validation_failed', 'Write a message.');
    const to = this.recipients(r.student_id).to;
    const s = STUDENTS.find((x) => x.id === r.student_id)!;
    const now = new Date().toISOString();
    const t: DemoThread = {
      id: nextId('th'),
      student: s,
      subject: (r.subject ?? '').trim(),
      people: [{ user_id: ME, full_name: ME_NAME, role: 'staff' }, ...to],
      messages: [],
      lastRead: { [ME]: now },
      created_at: now,
    };
    this.threads.push(t);
    this.post(t, body);
    return this.view(t);
  }

  get(id: string): Thread {
    const t = this.find(id);
    t.lastRead[ME] = new Date().toISOString();
    return this.view(t);
  }

  older(
    id: string,
    cursor: string,
    limit = PAGE,
  ): { items: Message[]; next_cursor: string | null } {
    const t = this.find(id);
    const end = t.messages.findIndex((m) => m.id === cursor);
    const from = Math.max(0, end - limit);
    return {
      items: t.messages.slice(from, end).map((m) => this.mine(m)),
      next_cursor: from > 0 ? t.messages[from].id : null,
    };
  }

  reply(id: string, body: string): Message {
    const t = this.find(id);
    if (!body.trim()) throw fail(422, 'validation_failed', 'Write a message.');
    const m = this.post(t, body.trim());
    // A guardian answers a moment later, so the demo feels alive.
    if (t.messages.length % 3 === 0) {
      const g = t.people.find((p) => p.role === 'guardian');
      if (g)
        t.messages.push({
          id: nextId('msg'),
          sender_id: g.user_id,
          sender_name: g.full_name,
          body: 'Thank you, noted.',
          mine: false,
          created_at: new Date(Date.now() + 1000).toISOString(),
        });
    }
    return this.mine(m);
  }

  private post(t: DemoThread, body: string): Message {
    const m: Message = {
      id: nextId('msg'),
      sender_id: ME,
      sender_name: ME_NAME,
      body,
      mine: true,
      created_at: new Date().toISOString(),
    };
    t.messages.push(m);
    t.lastRead[ME] = m.created_at;
    return m;
  }

  private find(id: string): DemoThread {
    const t = this.threads.find((x) => x.id === id);
    if (!t) throw fail(404, 'not_found', 'Conversation not found.');
    return t;
  }

  private mine(m: Message): Message {
    return { ...m, mine: m.sender_id === ME };
  }

  private unreadIn(t: DemoThread): number {
    const read = t.lastRead[ME] ?? '';
    return t.messages.filter((m) => m.sender_id !== ME && m.created_at > read).length;
  }

  private summary(t: DemoThread): ThreadSummary {
    const last = t.messages[t.messages.length - 1];
    return {
      id: t.id,
      student_id: t.student.id,
      student_name: t.student.full_name,
      subject: t.subject,
      with: t.people
        .filter((p) => p.user_id !== ME)
        .map((p) => p.full_name)
        .sort()
        .join(', '),
      last_message: last?.body ?? '',
      last_sender: last?.sender_name ?? '',
      last_message_at: last?.created_at ?? t.created_at,
      unread: this.unreadIn(t),
    };
  }

  private view(t: DemoThread): Thread {
    const from = Math.max(0, t.messages.length - PAGE);
    return {
      id: t.id,
      student_id: t.student.id,
      student_name: t.student.full_name,
      subject: t.subject,
      my_role: 'staff',
      participants: t.people,
      messages: t.messages.slice(from).map((m) => this.mine(m)),
      older_cursor: from > 0 ? t.messages[from].id : '',
      created_at: t.created_at,
    };
  }
}
