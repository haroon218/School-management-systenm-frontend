import { HttpErrorResponse } from '@angular/common/http';
import {
  type Audience,
  type AudienceCount,
  audienceEmpty,
  type Delivery,
  type DeliveryFilter,
  type DeliveryStat,
  type EventDef,
  type FeedItem,
  type Lookups,
  type Notice,
  type NoticeFilter,
  type NoticeInput,
  type NoticeSummary,
  type Page,
  type Receipt,
  renderTemplate,
  SAMPLE_VARS,
  smsParts,
  type Template,
  type TemplateInput,
  type TemplateList,
  unknownVars,
} from './comms.models';

export const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const ME = 'demo-user';
const ME_NAME = 'Sana Malik';
const SCHOOL = 'Greenfield Grammar School';

const EVENTS: EventDef[] = [
  {
    key: 'announcement.published',
    name: 'Notice published',
    description: 'Sent to everyone a notice reaches.',
    variables: [
      'school.name',
      'recipient.name',
      'announcement.title',
      'announcement.body',
      'announcement.excerpt',
    ],
  },
  {
    key: 'attendance.absent',
    name: 'Student absent',
    description: "Sent to guardians when a student is marked absent in today's daily register.",
    variables: ['school.name', 'guardian.name', 'student.name', 'section.name', 'date'],
  },
  {
    key: 'exams.results_published',
    name: 'Results published',
    description: "Sent to guardians when an exam's or a combined result is published.",
    variables: [
      'school.name',
      'guardian.name',
      'student.name',
      'exam.name',
      'result.percentage',
      'result.grade',
      'result.outcome',
    ],
  },
  {
    key: 'fees.due',
    name: 'Fee due soon',
    description: 'Sent to guardians when staff send due-soon reminders for invoices falling due.',
    variables: [
      'school.name',
      'guardian.name',
      'student.name',
      'fees.amount',
      'fees.due_date',
      'fees.invoices',
    ],
  },
  {
    key: 'fees.overdue',
    name: 'Fee overdue',
    description: 'Sent to guardians when staff send reminders for overdue invoices.',
    variables: [
      'school.name',
      'guardian.name',
      'student.name',
      'fees.amount',
      'fees.due_date',
      'fees.days_overdue',
      'fees.invoices',
    ],
  },
  {
    key: 'comms.message',
    name: 'New message',
    description: 'Sent in-app to the other people in a conversation when someone writes.',
    variables: ['school.name', 'recipient.name', 'sender.name', 'student.name', 'message.excerpt'],
  },
  {
    key: 'admissions.received',
    name: 'Application received',
    description:
      "Sent to the applicant's guardian when an admission application is entered or submitted online.",
    variables: [
      'school.name',
      'guardian.name',
      'applicant.name',
      'application.number',
      'class.name',
      'branch.name',
      'year.name',
    ],
  },
  {
    key: 'admissions.test_scheduled',
    name: 'Entrance test scheduled',
    description: "Sent to the applicant's guardian when the entrance test is scheduled or moved.",
    variables: [
      'school.name',
      'guardian.name',
      'applicant.name',
      'application.number',
      'class.name',
      'branch.name',
      'year.name',
      'test.date',
      'test.venue',
    ],
  },
  {
    key: 'admissions.accepted',
    name: 'Admission offered',
    description: "Sent to the applicant's guardian when the application is accepted.",
    variables: [
      'school.name',
      'guardian.name',
      'applicant.name',
      'application.number',
      'class.name',
      'branch.name',
      'year.name',
      'offer.expires_on',
      'decision.note',
    ],
  },
  {
    key: 'admissions.waitlisted',
    name: 'Application waitlisted',
    description: "Sent to the applicant's guardian when the application is waitlisted.",
    variables: [
      'school.name',
      'guardian.name',
      'applicant.name',
      'application.number',
      'class.name',
      'branch.name',
      'year.name',
      'decision.note',
    ],
  },
  {
    key: 'admissions.rejected',
    name: 'Application not successful',
    description: "Sent to the applicant's guardian when the application is rejected.",
    variables: [
      'school.name',
      'guardian.name',
      'applicant.name',
      'application.number',
      'class.name',
      'branch.name',
      'year.name',
      'decision.note',
    ],
  },
];

const t = (
  event_key: string,
  channel: Template['channel'],
  subject: string,
  body: string,
): Template => ({
  event_key,
  channel,
  locale: 'en',
  subject,
  body,
  is_active: true,
  is_default: true,
});

/** Mirrors the backend's built-in templates. */
const DEFAULTS: Template[] = [
  t('announcement.published', 'in_app', '{{announcement.title}}', '{{announcement.excerpt}}'),
  t(
    'announcement.published',
    'email',
    '{{school.name}}: {{announcement.title}}',
    'Dear {{recipient.name}},\n\n{{announcement.body}}\n\n— {{school.name}}',
  ),
  t(
    'announcement.published',
    'sms',
    '',
    '{{school.name}}: {{announcement.title}}. {{announcement.excerpt}}',
  ),
  t(
    'attendance.absent',
    'in_app',
    '{{student.name}} is absent today',
    '{{student.name}} was marked absent in {{section.name}} on {{date}}.',
  ),
  t(
    'attendance.absent',
    'email',
    '{{student.name}} was absent on {{date}}',
    "Dear {{guardian.name}},\n\n{{student.name}} was marked absent in {{section.name}} on {{date}}. If you weren't expecting this, please contact the school.\n\n— {{school.name}}",
  ),
  t(
    'attendance.absent',
    'sms',
    '',
    '{{school.name}}: {{student.name}} was absent from school on {{date}}.',
  ),
  t(
    'exams.results_published',
    'in_app',
    '{{exam.name}} results are out',
    '{{student.name}} scored {{result.percentage}}% ({{result.outcome}}).',
  ),
  t(
    'exams.results_published',
    'email',
    '{{exam.name}} results for {{student.name}}',
    "Dear {{guardian.name}},\n\n{{student.name}}'s {{exam.name}} results are published: {{result.percentage}}%, grade {{result.grade}} ({{result.outcome}}). Sign in to the parent portal to see the report card.\n\n— {{school.name}}",
  ),
  t(
    'exams.results_published',
    'sms',
    '',
    "{{school.name}}: {{student.name}}'s {{exam.name}} result: {{result.percentage}}% ({{result.outcome}}).",
  ),
  t(
    'fees.due',
    'in_app',
    'Fees due on {{fees.due_date}}',
    '{{fees.amount}} is due for {{student.name}} on {{fees.due_date}}.',
  ),
  t(
    'fees.due',
    'email',
    '{{school.name}}: fees due on {{fees.due_date}}',
    'Dear {{guardian.name}},\n\nA reminder that {{fees.amount}} is due for {{student.name}} on {{fees.due_date}} (invoice {{fees.invoices}}). Please pay by the due date to avoid a late fee.\n\n— {{school.name}}',
  ),
  t(
    'fees.due',
    'sms',
    '',
    '{{school.name}}: {{fees.amount}} for {{student.name}} is due on {{fees.due_date}}. Please pay on time.',
  ),
  t(
    'fees.overdue',
    'in_app',
    'Fees overdue for {{student.name}}',
    '{{fees.amount}} has been overdue since {{fees.due_date}}.',
  ),
  t(
    'fees.overdue',
    'email',
    '{{school.name}}: overdue fees for {{student.name}}',
    'Dear {{guardian.name}},\n\n{{fees.amount}} for {{student.name}} has been overdue since {{fees.due_date}} ({{fees.days_overdue}} days; invoice {{fees.invoices}}). Please clear the balance or contact the accounts office.\n\n— {{school.name}}',
  ),
  t(
    'fees.overdue',
    'sms',
    '',
    '{{school.name}}: {{fees.amount}} for {{student.name}} is overdue since {{fees.due_date}}. Please pay or contact the office.',
  ),
  t('comms.message', 'in_app', '{{sender.name}} · {{student.name}}', '{{message.excerpt}}'),
  t(
    'admissions.received',
    'email',
    '{{school.name}}: application {{application.number}} received',
    "Dear {{guardian.name}},\n\nThank you for applying for {{applicant.name}} to {{class.name}} at {{branch.name}} ({{year.name}}). Your application number is {{application.number}}; please quote it when you contact us. We'll be in touch about the next steps.\n\n— {{school.name}}",
  ),
  t(
    'admissions.received',
    'sms',
    '',
    "{{school.name}}: application {{application.number}} for {{applicant.name}} ({{class.name}}) received. We'll be in touch.",
  ),
  t(
    'admissions.test_scheduled',
    'email',
    '{{school.name}}: entrance test for {{applicant.name}}',
    "Dear {{guardian.name}},\n\n{{applicant.name}}'s entrance test for {{class.name}} is on {{test.date}} at {{test.venue}}. Please arrive 15 minutes early (application {{application.number}}).\n\n— {{school.name}}",
  ),
  t(
    'admissions.test_scheduled',
    'sms',
    '',
    "{{school.name}}: {{applicant.name}}'s entrance test is on {{test.date}} at {{test.venue}}.",
  ),
  t(
    'admissions.accepted',
    'email',
    '{{school.name}}: admission offered to {{applicant.name}}',
    "Dear {{guardian.name}},\n\nWe're pleased to offer {{applicant.name}} a place in {{class.name}} at {{branch.name}} for {{year.name}}. Please confirm by {{offer.expires_on}} to secure the seat.\n\n{{decision.note}}\n\n— {{school.name}}",
  ),
  t(
    'admissions.accepted',
    'sms',
    '',
    '{{school.name}}: {{applicant.name}} has been offered a place in {{class.name}}. Please confirm by {{offer.expires_on}}.',
  ),
  t(
    'admissions.waitlisted',
    'email',
    '{{school.name}}: application {{application.number}} waitlisted',
    "Dear {{guardian.name}},\n\n{{applicant.name}}'s application for {{class.name}} is on our waiting list. We'll contact you as soon as a seat opens.\n\n{{decision.note}}\n\n— {{school.name}}",
  ),
  t(
    'admissions.waitlisted',
    'sms',
    '',
    "{{school.name}}: {{applicant.name}}'s application ({{class.name}}) is waitlisted. We'll contact you when a seat opens.",
  ),
  t(
    'admissions.rejected',
    'email',
    '{{school.name}}: application {{application.number}}',
    "Dear {{guardian.name}},\n\nThank you for your interest in {{school.name}}. We're sorry that we can't offer {{applicant.name}} a place in {{class.name}} this time.\n\n{{decision.note}}\n\n— {{school.name}}",
  ),
  t(
    'admissions.rejected',
    'sms',
    '',
    "{{school.name}}: we're sorry, we can't offer {{applicant.name}} a place in {{class.name}} this time.",
  ),
];

const ROLES = [
  { id: 'r-principal', name: 'Principal', code: 'principal' },
  { id: 'r-branch-admin', name: 'Branch admin', code: 'branch_admin' },
  { id: 'r-accountant', name: 'Accountant', code: 'accountant' },
  { id: 'r-teacher', name: 'Teacher', code: 'teacher' },
  { id: 'r-class-teacher', name: 'Class teacher', code: 'class_teacher' },
];

const CLASSES = ['Nursery', 'Prep', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];

const STAFF = [
  'Sana Malik',
  'Bilal Ahmed',
  'Farah Naz',
  'Usman Tariq',
  'Hina Javed',
  'Kamran Ali',
  'Rabia Saeed',
  'Adeel Shah',
  'Nida Hussain',
  'Omer Farooq',
  'Saima Riaz',
  'Tahir Mehmood',
];
const PARENT_FIRST = [
  'Imran',
  'Ayesha',
  'Faisal',
  'Sadia',
  'Naveed',
  'Mehwish',
  'Asad',
  'Zainab',
  'Waqas',
  'Amna',
  'Junaid',
  'Sobia',
];
const PARENT_LAST = ['Khan', 'Qureshi', 'Siddiqui', 'Butt', 'Chaudhry', 'Raza', 'Iqbal', 'Sheikh'];

interface Person {
  id: string;
  name: string;
  type: 'owner' | 'staff' | 'guardian';
  email: string;
  phone: string;
  /** Guardians: the section their child is in. */
  section_id?: string;
  role_id?: string;
  portal: boolean;
}

interface StoredNotice extends Notice {
  reads: Receipt[];
}

const iso = (d: Date) => d.toISOString();
const hoursAgo = (h: number, now: Date) => new Date(now.getTime() - h * 3_600_000);

/** In-memory Communication backend for demo mode. */
export class CommsDemoBackend {
  private readonly now: Date;
  private readonly lookupsData: Lookups;
  private readonly people: Person[] = [];
  private notices: StoredNotice[] = [];
  private overrides: Template[] = [];
  private deliveriesData: Delivery[] = [];
  private seq = 0;

  constructor(now = new Date()) {
    this.now = now;
    const sections = CLASSES.flatMap((c, ci) =>
      (ci < 2 ? ['A'] : ['A', 'B']).map((s) => ({
        id: `sec-${ci}-${s}`,
        name: s,
        class_id: `cls-${ci}`,
        class_name: c,
        branch_name: 'Main Campus',
      })),
    );
    this.lookupsData = { roles: ROLES, sections, sms_enabled: true };
    STAFF.forEach((name, i) =>
      this.people.push({
        id: i === 0 ? ME : `u-staff-${i}`,
        name,
        type: i === 0 ? 'owner' : 'staff',
        email: `${name.split(' ')[0].toLowerCase()}@greenfield.school`,
        phone: `+92300${String(1000000 + i * 7919).slice(0, 7)}`,
        role_id:
          i === 0
            ? 'r-principal'
            : i < 3
              ? 'r-branch-admin'
              : i === 3
                ? 'r-accountant'
                : 'r-teacher',
        portal: true,
      }),
    );
    let g = 0;
    for (const s of sections) {
      for (let k = 0; k < 6; k++, g++) {
        const name = `${PARENT_FIRST[g % PARENT_FIRST.length]} ${PARENT_LAST[(g * 3 + k) % PARENT_LAST.length]}`;
        this.people.push({
          id: `u-guardian-${g}`,
          name,
          type: 'guardian',
          email: g % 3 === 2 ? '' : `${name.replace(' ', '.').toLowerCase()}${g}@mail.pk`,
          phone: `+92321${String(2000000 + g * 4241).slice(0, 7)}`,
          section_id: s.id,
          portal: g % 4 !== 3,
        });
      }
    }
    this.seed();
  }

  private id(prefix: string): string {
    return `${prefix}-${++this.seq}`;
  }

  // ── Seed ──

  private seed(): void {
    const now = this.now;
    const allSections = this.lookupsData.sections;
    const make = (
      title: string,
      body: string,
      audience: Partial<Audience>,
      opts: Partial<StoredNotice> & { readShare?: number; ackShare?: number },
    ) => {
      const a: StoredNotice = {
        id: this.id('ann'),
        branch_id: 'b-main',
        branch_name: 'Main Campus',
        title,
        body,
        audience: { ...this.blankAudience(), ...audience },
        channels: [],
        attachments: [],
        requires_ack: false,
        publish_at: null,
        expires_at: null,
        status: 'draft',
        published_at: null,
        recipients: 0,
        readers: 0,
        read_count: 0,
        ack_count: 0,
        created_by_name: ME_NAME,
        created_at: iso(hoursAgo(200, now)),
        updated_at: iso(hoursAgo(200, now)),
        reads: [],
        ...opts,
      };
      if (a.status === 'published' || a.status === 'archived') {
        const people = this.resolve(a.audience, a.branch_id);
        let i = 0;
        a.reads = people
          .filter((p) => p.portal)
          .map((p) => {
            i++;
            const read = p.id === ME ? false : (i * 37) % 100 < (opts.readShare ?? 0.6) * 100;
            const ack = read && a.requires_ack && (i * 53) % 100 < (opts.ackShare ?? 0.7) * 100;
            const at = a.published_at ? new Date(a.published_at).getTime() : now.getTime();
            return {
              user_id: p.id,
              full_name: p.name,
              user_type: p.type,
              read_at: read ? iso(new Date(at + ((i * 13) % 40) * 600_000)) : null,
              acknowledged_at: ack ? iso(new Date(at + ((i * 13) % 40) * 660_000)) : null,
            };
          });
        a.recipients = people.length;
        this.queueDeliveries(a, people, a.published_at ? new Date(a.published_at) : now);
      }
      this.counts(a);
      this.notices.push(a);
    };

    make(
      'Winter vacation schedule',
      'School will remain closed for winter vacation from 22 December to 4 January. Classes resume on Monday 5 January.\n\nHoliday homework is on the portal; please make sure it is completed before school reopens.',
      { all_staff: true, all_guardians: true },
      {
        status: 'scheduled',
        publish_at: iso(new Date(now.getTime() + 5 * 86_400_000)),
        channels: ['email', 'sms'],
        created_at: iso(hoursAgo(5, now)),
        updated_at: iso(hoursAgo(5, now)),
      },
    );
    make(
      'Sports day on Friday',
      'Our annual sports day is on Friday 11 December. Students should come in their house colours and bring a water bottle. Parents are welcome from 10 am.\n\nPlease acknowledge that you have read this notice.',
      { all_guardians: true, all_staff: true },
      {
        status: 'published',
        published_at: iso(hoursAgo(26, now)),
        channels: ['email', 'sms'],
        requires_ack: true,
        readShare: 0.72,
        ackShare: 0.64,
        attachments: [
          {
            id: 'f-sports',
            file_name: 'Sports day programme.pdf',
            mime: 'application/pdf',
            size_bytes: 248_000,
          },
        ],
        created_at: iso(hoursAgo(30, now)),
      },
    );
    make(
      'Staff meeting — mid-term review',
      'All teaching staff: mid-term review meeting in the staff room on Thursday at 1:30 pm. Bring your class result summaries.',
      { role_ids: ['r-principal', 'r-teacher', 'r-class-teacher'] },
      {
        status: 'published',
        published_at: iso(hoursAgo(3, now)),
        channels: ['email'],
        requires_ack: true,
        readShare: 0.4,
        ackShare: 0.5,
        created_at: iso(hoursAgo(4, now)),
      },
    );
    make(
      'Class 3 field trip permission',
      'Class 3 will visit the Lahore Museum on Wednesday 16 December. Please send the signed permission slip and Rs 500 with your child by Monday.',
      { class_ids: ['cls-4'] },
      {
        status: 'published',
        published_at: iso(hoursAgo(74, now)),
        channels: ['sms'],
        requires_ack: true,
        readShare: 0.85,
        ackShare: 0.8,
        created_at: iso(hoursAgo(80, now)),
      },
    );
    make(
      'Parent–teacher meeting',
      'The term 1 parent–teacher meeting is on Saturday 14 November from 9 am to 1 pm. Report cards will be handed over in the meeting.',
      { all_guardians: true },
      {
        status: 'archived',
        published_at: iso(hoursAgo(24 * 22, now)),
        channels: ['email', 'sms'],
        readShare: 0.9,
        created_at: iso(hoursAgo(24 * 23, now)),
      },
    );
    make(
      'Uniform policy reminder',
      'From January, students must wear the winter uniform (navy blazer and grey trousers / skirt). The school shop is open from 8 am to 2 pm.',
      { all_guardians: true },
      { created_at: iso(hoursAgo(1, now)), updated_at: iso(hoursAgo(1, now)) },
    );

    // Absence alerts from today's register.
    const absent = this.people.filter((p) => p.type === 'guardian').slice(4, 10);
    for (const g of absent) {
      const s = allSections.find((x) => x.id === g.section_id)!;
      const vars = {
        ...SAMPLE_VARS,
        'guardian.name': g.name,
        'student.name': `${['Ali', 'Hamza', 'Fatima', 'Zara', 'Ahmed', 'Maryam'][absent.indexOf(g)]} ${g.name.split(' ')[1]}`,
        'section.name': `${s.class_name} ${s.name}`,
      };
      this.deliver('attendance.absent', null, g, vars, hoursAgo(2, now), ['email', 'sms']);
    }
    this.deliveriesData.sort((a, b) => b.created_at.localeCompare(a.created_at));
    // A couple of failures so the log shows them.
    const sms = this.deliveriesData.filter((d) => d.channel === 'sms');
    for (const d of [sms[3], sms[11]].filter(Boolean)) {
      d.status = 'failed';
      d.error = 'Number not reachable (gateway 21)';
      d.attempts = 5;
      d.sent_at = null;
    }
  }

  private blankAudience(): Audience {
    return {
      all_staff: false,
      all_guardians: false,
      role_ids: [],
      class_ids: [],
      section_ids: [],
      user_ids: [],
    };
  }

  private resolve(a: Audience, branchId: string | null): Person[] {
    void branchId;
    const secClass = (sid?: string) =>
      this.lookupsData.sections.find((s) => s.id === sid)?.class_id ?? '';
    return this.people.filter((p) =>
      p.type === 'guardian'
        ? a.all_guardians ||
          a.section_ids.includes(p.section_id!) ||
          a.class_ids.includes(secClass(p.section_id))
        : a.all_staff || a.role_ids.includes(p.role_id!) || a.user_ids.includes(p.id),
    );
  }

  private counts(a: StoredNotice): void {
    a.readers = a.reads.length;
    a.read_count = a.reads.filter((r) => r.read_at).length;
    a.ack_count = a.reads.filter((r) => r.acknowledged_at).length;
  }

  private template(event: string, channel: string): Template | undefined {
    const t =
      this.overrides.find((o) => o.event_key === event && o.channel === channel) ??
      DEFAULTS.find((o) => o.event_key === event && o.channel === channel);
    return t?.is_active ? t : undefined;
  }

  private deliver(
    event: string,
    notice: StoredNotice | null,
    p: Person,
    vars: Record<string, string>,
    at: Date,
    channels: string[],
  ): void {
    for (const ch of channels as ('email' | 'sms')[]) {
      const addr = ch === 'email' ? p.email : p.phone;
      const tpl = this.template(event, ch);
      if (!addr || !tpl) continue;
      const body = renderTemplate(tpl.body, vars);
      const sentAt = new Date(at.getTime() + 20_000);
      this.deliveriesData.push({
        id: this.id('del'),
        event_key: event,
        announcement_id: notice?.id ?? null,
        channel: ch,
        recipient: addr,
        recipient_name: p.name,
        subject: renderTemplate(tpl.subject, vars),
        status: sentAt <= this.now ? 'sent' : 'queued',
        provider: ch === 'email' ? 'email' : 'log',
        error: null,
        attempts: sentAt <= this.now ? 1 : 0,
        cost_units: ch === 'sms' ? smsParts(body) : 0,
        sent_at: sentAt <= this.now ? iso(sentAt) : null,
        created_at: iso(at),
      });
    }
  }

  private queueDeliveries(a: StoredNotice, people: Person[], at: Date): void {
    const excerpt = a.body.replace(/\s+/g, ' ').slice(0, 140);
    for (const p of people) {
      this.deliver(
        'announcement.published',
        a,
        p,
        {
          'school.name': SCHOOL,
          'recipient.name': p.name,
          'announcement.title': a.title,
          'announcement.body': a.body,
          'announcement.excerpt': excerpt,
        },
        at,
        a.channels,
      );
    }
  }

  private find(id: string): StoredNotice {
    const a = this.notices.find((n) => n.id === id);
    if (!a) throw fail(404, 'not_found', 'Notice not found.');
    return a;
  }

  private notice(a: StoredNotice): Notice {
    const { reads, ...rest } = a;
    void reads;
    return rest;
  }

  private summary(a: StoredNotice): NoticeSummary {
    const { body, audience, attachments, updated_at, reads, ...rest } = a;
    (void body, audience, attachments, updated_at, reads);
    return rest;
  }

  private check(input: NoticeInput): void {
    const errors: { field: string; code: string; message: string }[] = [];
    if (!input.title.trim())
      errors.push({ field: 'title', code: 'required', message: 'Give the notice a title.' });
    if (!input.body.trim())
      errors.push({ field: 'body', code: 'required', message: 'Write the notice.' });
    if (audienceEmpty(input.audience))
      errors.push({
        field: 'audience',
        code: 'required',
        message: 'Choose who the notice is for.',
      });
    if (errors.length)
      throw new HttpErrorResponse({
        status: 422,
        error: {
          type: '',
          title: 'Validation failed',
          status: 422,
          code: 'validation_failed',
          detail: errors[0].message,
          errors,
        },
      });
  }

  // ── Admin ──

  lookups(): Lookups {
    return this.lookupsData;
  }

  countAudience(branchId: string | null, a: Audience): AudienceCount {
    if (audienceEmpty(a)) return { people: 0, in_app: 0, email: 0, sms: 0 };
    const people = this.resolve(a, branchId);
    return {
      people: people.length,
      in_app: people.filter((p) => p.portal).length,
      email: new Set(people.filter((p) => p.email).map((p) => p.email)).size,
      sms: new Set(people.filter((p) => p.phone).map((p) => p.phone)).size,
    };
  }

  list(f: NoticeFilter): Page<NoticeSummary> {
    const q = f.q?.trim().toLowerCase();
    const items = this.notices
      .filter((n) => !f.status || n.status === f.status)
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((n) => this.summary(n));
    return { items, next_cursor: null };
  }

  get(id: string): Notice {
    return this.notice(this.find(id));
  }

  save(id: string | null, input: NoticeInput): Notice {
    this.check(input);
    const now = iso(new Date());
    const attachments = input.attachments.map(
      (fid) =>
        this.notices.flatMap((n) => n.attachments).find((x) => x.id === fid) ?? {
          id: fid,
          file_name: 'Attachment.pdf',
          mime: 'application/pdf',
          size_bytes: 120_000,
        },
    );
    if (id) {
      const a = this.find(id);
      if (a.status === 'published' || a.status === 'archived')
        throw fail(409, 'not_editable', "Published notices can't be edited.");
      Object.assign(a, {
        ...input,
        attachments,
        status: 'draft',
        branch_name: input.branch_id ? 'Main Campus' : 'All branches',
        updated_at: now,
      });
      return this.notice(a);
    }
    const a: StoredNotice = {
      id: this.id('ann'),
      ...input,
      attachments,
      branch_name: input.branch_id ? 'Main Campus' : 'All branches',
      status: 'draft',
      published_at: null,
      recipients: 0,
      readers: 0,
      read_count: 0,
      ack_count: 0,
      created_by_name: ME_NAME,
      created_at: now,
      updated_at: now,
      reads: [],
    };
    this.notices.push(a);
    return this.notice(a);
  }

  remove(id: string): void {
    const a = this.find(id);
    if (a.status === 'published' || a.status === 'archived')
      throw fail(409, 'not_deletable', "Published notices can't be deleted.");
    this.notices = this.notices.filter((n) => n !== a);
  }

  publish(id: string): Notice {
    const a = this.find(id);
    if (a.status === 'published' || a.status === 'archived')
      throw fail(409, 'not_editable', 'This notice is already published.');
    const now = new Date();
    if (a.publish_at && new Date(a.publish_at) > now) {
      a.status = 'scheduled';
      return this.notice(a);
    }
    const people = this.resolve(a.audience, a.branch_id);
    if (!people.length) throw fail(422, 'no_recipients', 'Nobody matches this audience.');
    a.status = 'published';
    a.published_at = iso(now);
    a.recipients = people.length;
    a.reads = people
      .filter((p) => p.portal)
      .map((p) => ({
        user_id: p.id,
        full_name: p.name,
        user_type: p.type,
        read_at: null,
        acknowledged_at: null,
      }));
    this.queueDeliveries(a, people, now);
    this.deliveriesData.sort((x, y) => y.created_at.localeCompare(x.created_at));
    this.counts(a);
    return this.notice(a);
  }

  archive(id: string): Notice {
    const a = this.find(id);
    if (a.status !== 'published')
      throw fail(409, 'not_published', 'Only published notices can be archived.');
    a.status = 'archived';
    return this.notice(a);
  }

  receipts(id: string, pending: boolean): Receipt[] {
    const a = this.find(id);
    return a.reads
      .filter((r) => !pending || !r.read_at || (a.requires_ack && !r.acknowledged_at))
      .sort((x, y) => x.full_name.localeCompare(y.full_name));
  }

  // ── Templates ──

  templates(): TemplateList {
    return {
      events: EVENTS,
      templates: DEFAULTS.map(
        (d) =>
          this.overrides.find((o) => o.event_key === d.event_key && o.channel === d.channel) ?? d,
      ),
      sms_enabled: true,
    };
  }

  saveTemplate(input: TemplateInput): TemplateList {
    const ev = EVENTS.find((e) => e.key === input.event_key);
    if (!ev) throw fail(404, 'not_found', 'Template not found.');
    const unknown = unknownVars(`${input.subject} ${input.body}`, ev.variables);
    if (unknown.length)
      throw fail(422, 'validation_failed', `Unknown variables: ${unknown.join(', ')}.`);
    this.overrides = this.overrides.filter(
      (o) => !(o.event_key === input.event_key && o.channel === input.channel),
    );
    this.overrides.push({ ...input, locale: 'en', is_default: false });
    return this.templates();
  }

  resetTemplate(event: string, channel: string): TemplateList {
    this.overrides = this.overrides.filter(
      (o) => !(o.event_key === event && o.channel === channel),
    );
    return this.templates();
  }

  // ── Deliveries ──

  deliveries(f: DeliveryFilter): Page<Delivery> {
    const q = f.q?.trim().toLowerCase();
    const all = this.deliveriesData.filter(
      (d) =>
        (!f.channel || d.channel === f.channel) &&
        (!f.status || d.status === f.status) &&
        (!f.event_key || d.event_key === f.event_key) &&
        (!f.announcement_id || d.announcement_id === f.announcement_id) &&
        (!q ||
          d.recipient.toLowerCase().includes(q) ||
          d.recipient_name.toLowerCase().includes(q) ||
          d.subject.toLowerCase().includes(q)),
    );
    const start = f.cursor ? Number(f.cursor) : 0;
    const items = all.slice(start, start + 25);
    return { items, next_cursor: start + 25 < all.length ? String(start + 25) : null };
  }

  deliveryStats(): DeliveryStat[] {
    const by = new Map<string, DeliveryStat>();
    for (const d of this.deliveriesData) {
      const k = `${d.channel}/${d.status}`;
      const s = by.get(k) ?? { channel: d.channel, status: d.status, count: 0, units: 0 };
      s.count++;
      s.units += d.cost_units;
      by.set(k, s);
    }
    return [...by.values()];
  }

  // ── My notices ──

  feed(unread: boolean): Page<FeedItem> {
    const items = this.notices
      .filter((n) => n.status === 'published')
      .filter((n) => !n.expires_at || new Date(n.expires_at) > new Date())
      .map((n) => this.feedItemOf(n))
      .filter((f): f is FeedItem => !!f && (!unread || !f.read_at))
      .sort((a, b) => b.published_at.localeCompare(a.published_at));
    return { items, next_cursor: null };
  }

  private feedItemOf(n: StoredNotice): FeedItem | null {
    const r = n.reads.find((x) => x.user_id === ME);
    if (!r) return null;
    return {
      id: n.id,
      title: n.title,
      body: n.body,
      attachments: n.attachments,
      requires_ack: n.requires_ack,
      published_at: n.published_at!,
      expires_at: n.expires_at,
      created_by_name: n.created_by_name,
      read_at: r.read_at,
      acknowledged_at: r.acknowledged_at,
    };
  }

  feedItem(id: string, ack = false): FeedItem {
    const n = this.notices.find(
      (x) => x.id === id && (x.status === 'published' || x.status === 'archived'),
    );
    const r = n?.reads.find((x) => x.user_id === ME);
    if (!n || !r) throw fail(404, 'not_found', 'Notice not found.');
    if (ack && !n.requires_ack)
      throw fail(409, 'no_ack_needed', "This notice doesn't ask for an acknowledgement.");
    const now = iso(new Date());
    r.read_at ??= now;
    if (ack) r.acknowledged_at ??= now;
    this.counts(n);
    return this.feedItemOf(n)!;
  }
}
