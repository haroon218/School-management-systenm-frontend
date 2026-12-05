import type { BadgeTone } from '../../../shared/ui';

/** Communication (M12) — notices, templates and the email/SMS outbox. Mirrors backend `comms` (D038). */

export type NoticeStatus = 'draft' | 'scheduled' | 'published' | 'archived';
export type Channel = 'in_app' | 'email' | 'sms';
export type DeliveryStatus = 'queued' | 'sent' | 'failed';

export interface Audience {
  all_staff: boolean;
  all_guardians: boolean;
  role_ids: string[];
  class_ids: string[];
  section_ids: string[];
  user_ids: string[];
}

export interface NoticeInput {
  branch_id: string | null;
  title: string;
  body: string;
  audience: Audience;
  channels: ('email' | 'sms')[];
  attachments: string[];
  requires_ack: boolean;
  publish_at: string | null;
  expires_at: string | null;
}

export interface Attachment {
  id: string;
  file_name: string;
  mime: string;
  size_bytes: number;
}

export interface NoticeSummary {
  id: string;
  branch_id: string | null;
  branch_name: string;
  title: string;
  status: NoticeStatus;
  requires_ack: boolean;
  channels: string[];
  publish_at: string | null;
  expires_at: string | null;
  published_at: string | null;
  /** People reached on any channel. */
  recipients: number;
  /** Recipients with a portal account; read and ack counts are among them. */
  readers: number;
  read_count: number;
  ack_count: number;
  created_by_name: string;
  created_at: string;
}

export interface Notice extends NoticeSummary {
  body: string;
  audience: Audience;
  attachments: Attachment[];
  updated_at: string;
}

export interface Receipt {
  user_id: string;
  full_name: string;
  user_type: string;
  read_at: string | null;
  acknowledged_at: string | null;
}

export interface FeedItem {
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

export interface LookupRole {
  id: string;
  name: string;
  code: string;
}
export interface LookupSection {
  id: string;
  name: string;
  class_id: string;
  class_name: string;
  branch_name: string;
}
export interface Lookups {
  roles: LookupRole[];
  sections: LookupSection[];
  sms_enabled: boolean;
}

export interface AudienceCount {
  people: number;
  in_app: number;
  email: number;
  sms: number;
}

export interface EventDef {
  key: string;
  name: string;
  description: string;
  variables: string[];
}

export interface Template {
  event_key: string;
  channel: Channel;
  locale: string;
  subject: string;
  body: string;
  is_active: boolean;
  is_default: boolean;
}

export interface TemplateList {
  events: EventDef[];
  templates: Template[];
  sms_enabled: boolean;
}

export interface TemplateInput {
  event_key: string;
  channel: Channel;
  subject: string;
  body: string;
  is_active: boolean;
}

export interface Delivery {
  id: string;
  event_key: string;
  announcement_id: string | null;
  channel: 'email' | 'sms';
  recipient: string;
  recipient_name: string;
  subject: string;
  status: DeliveryStatus;
  provider: string;
  error: string | null;
  attempts: number;
  cost_units: number;
  sent_at: string | null;
  created_at: string;
}

export interface DeliveryStat {
  channel: string;
  status: DeliveryStatus;
  count: number;
  units: number;
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface NoticeFilter {
  status?: NoticeStatus | '';
  q?: string;
  cursor?: string;
}

export interface DeliveryFilter {
  channel?: string;
  status?: string;
  event_key?: string;
  announcement_id?: string;
  q?: string;
  cursor?: string;
}

export const NOTICE_STATUS: Record<NoticeStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  published: { label: 'Published', tone: 'success' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export const DELIVERY_STATUS: Record<DeliveryStatus, { label: string; tone: BadgeTone }> = {
  queued: { label: 'Queued', tone: 'warning' },
  sent: { label: 'Sent', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  in_app: 'In-app',
  email: 'Email',
  sms: 'SMS',
};

export const EVENT_LABEL: Record<string, string> = {
  'announcement.published': 'Notice',
  'attendance.absent': 'Absence alert',
  'exams.results_published': 'Results published',
};

export const COMMS_ERRORS: Record<string, string> = {
  not_editable: "Published notices can't be edited; archive it and send a new one.",
  not_deletable: "Published notices can't be deleted; archive them instead.",
  no_recipients: 'Nobody matches this audience.',
  not_published: 'Only published notices can be archived.',
  no_ack_needed: "This notice doesn't ask for an acknowledgement.",
  branch_scope: 'You can only send notices to your own branches.',
  storage_unavailable: 'File storage is not set up on this server.',
};

export const SMS_MAX = 480;
export const TITLE_MAX = 200;

export function emptyAudience(): Audience {
  return {
    all_staff: false,
    all_guardians: false,
    role_ids: [],
    class_ids: [],
    section_ids: [],
    user_ids: [],
  };
}

export function audienceEmpty(a: Audience): boolean {
  return (
    !a.all_staff &&
    !a.all_guardians &&
    !a.role_ids.length &&
    !a.class_ids.length &&
    !a.section_ids.length &&
    !a.user_ids.length
  );
}

/** Client-side checks that mirror the server's (it re-checks). */
export function noticeErrors(n: NoticeInput, now = new Date()): string[] {
  const out: string[] = [];
  if (!n.title.trim()) out.push('Give the notice a title.');
  else if (n.title.trim().length > TITLE_MAX) out.push('Titles can be at most 200 characters.');
  if (!n.body.trim()) out.push('Write the notice.');
  if (audienceEmpty(n.audience)) out.push('Choose who the notice is for.');
  if (n.expires_at) {
    const start = n.publish_at && new Date(n.publish_at) > now ? new Date(n.publish_at) : now;
    if (new Date(n.expires_at) <= start) out.push("The notice must expire after it's published.");
  }
  return out;
}

/** "All staff · Teacher · Class 1 · Class 2 A" — a short human description of an audience. */
export function describeAudience(a: Audience, lookups?: Lookups | null): string {
  const parts: string[] = [];
  if (a.all_staff) parts.push('All staff');
  for (const id of a.role_ids) parts.push(lookups?.roles.find((r) => r.id === id)?.name ?? 'Role');
  if (a.all_guardians) parts.push('All parents');
  for (const id of a.class_ids) {
    const s = lookups?.sections.find((x) => x.class_id === id);
    parts.push(s ? `${s.class_name} parents` : 'Class parents');
  }
  for (const id of a.section_ids) {
    const s = lookups?.sections.find((x) => x.id === id);
    parts.push(s ? `${s.class_name} ${s.name} parents` : 'Section parents');
  }
  if (a.user_ids.length)
    parts.push(`${a.user_ids.length} ${a.user_ids.length === 1 ? 'person' : 'people'}`);
  return parts.join(' · ') || 'Nobody';
}

export function percent(n: number, of: number): number {
  return of ? Math.round((100 * n) / of) : 0;
}

// ── Templates ──

const VAR_RE = /\{\{\s*([a-z_.]+)\s*\}\}/g;

/** Replace {{name}} with vars[name]; unknown names become "" (as on the server). */
export function renderTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(VAR_RE, (_, name: string) => vars[name] ?? '');
}

/** {{names}} in text that the event doesn't offer. */
export function unknownVars(text: string, known: readonly string[]): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(VAR_RE)) {
    if (!known.includes(m[1]) && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

/** SMS segments: GSM-7 160 then 153 per part; Unicode 70 then 67 (same as the server). */
export function smsParts(text: string): number {
  const chars = [...text];
  const unicode = chars.some((c) => c.codePointAt(0)! > 127);
  const [single, multi] = unicode ? [70, 67] : [160, 153];
  if (chars.length <= single) return 1;
  return Math.ceil(chars.length / multi);
}

export function templateErrors(t: TemplateInput, known: readonly string[]): string[] {
  const out: string[] = [];
  if (!t.body.trim()) out.push('The message is required.');
  if (t.channel !== 'sms' && !t.subject.trim())
    out.push(t.channel === 'email' ? 'The subject is required.' : 'The title is required.');
  if (t.channel === 'sms' && [...t.body].length > SMS_MAX)
    out.push(`SMS messages can be at most ${SMS_MAX} characters.`);
  const unknown = unknownVars(`${t.subject} ${t.body}`, known);
  if (unknown.length)
    out.push(`Unknown variable${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}.`);
  return out;
}

/** Sample values for previews. */
export const SAMPLE_VARS: Record<string, string> = {
  'school.name': 'Greenfield Grammar School',
  'recipient.name': 'Ayesha Khan',
  'guardian.name': 'Imran Khan',
  'student.name': 'Hamza Khan',
  'announcement.title': 'Sports day on Friday',
  'announcement.body':
    'Sports day is on Friday 11 December. Students should come in house colours and bring water.',
  'announcement.excerpt': 'Sports day is on Friday 11 December. Students should come in house…',
  date: 'Fri, 4 Dec 2026',
  'section.name': 'Class 3 B',
  'exam.name': 'Mid-term Examination',
  'result.percentage': '82.5',
  'result.grade': 'A',
  'result.outcome': 'Passed',
  'fees.amount': 'PKR 12,500',
  'fees.due_date': '10 Dec 2026',
  'fees.days_overdue': '12',
  'fees.invoices': 'INV-00421',
  'sender.name': 'Sana Malik',
  'message.excerpt': 'Hamza did really well in the maths quiz today…',
  'applicant.name': 'Zara Malik',
  'application.number': 'APP-00042',
  'class.name': 'Class 1',
  'branch.name': 'Main Campus',
  'year.name': '2027–28',
  'test.date': 'Sat, 9 Jan 2027, 10:00 AM',
  'test.venue': 'Exam hall',
  'offer.expires_on': '20 Jan 2027',
  'decision.note': 'Welcome to Greenfield!',
};

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
