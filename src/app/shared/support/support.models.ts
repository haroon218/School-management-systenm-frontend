import type { BadgeTone } from '../ui/badge/badge';
import type { IconName } from '../ui/icon/icons';

/** Support tickets (5.11, D087): a school asks Campus OS for help; both sides reply in one thread. */
export type TicketStatus = 'open' | 'answered' | 'resolved';
export type TicketCategory = 'question' | 'problem' | 'billing' | 'data' | 'idea';
export type TicketPriority = 'normal' | 'urgent';
/** Whose screen this is: the school's help desk or the platform console. */
export type SupportSide = 'school' | 'platform';

export interface TicketPerson {
  id: string;
  name: string;
}

export interface Ticket {
  id: string;
  number: number;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  /** New messages from the other side, from the reader's point of view. */
  unread: boolean;
  opened_by: string;
  messages: number;
  last_message_at: string;
  created_at: string;
  resolved_at: string | null;
  /** Console only. */
  school?: { id: string; name: string; slug: string };
  assignee: TicketPerson | null;
}

export interface TicketMessage {
  id: string;
  from_platform: boolean;
  author: string;
  body: string;
  created_at: string;
}

export interface TicketThread extends Ticket {
  thread: TicketMessage[];
}

export interface NewTicket {
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  body: string;
}

export interface SupportAgent extends TicketPerson {
  role: 'super_admin' | 'support' | 'billing';
}

export interface SupportInbox {
  items: Ticket[];
  counts: { open: number; answered: number; resolved: number; unread: number; urgent: number };
  agents: SupportAgent[];
}

export interface TriageInput {
  status?: TicketStatus;
  priority?: TicketPriority;
  assigned_to?: string;
  unassign?: boolean;
}

export const CATEGORIES: TicketCategory[] = ['question', 'problem', 'billing', 'data', 'idea'];

export const CATEGORY_META: Record<
  TicketCategory,
  { label: string; icon: IconName; hint: string }
> = {
  question: { label: 'Question', icon: 'info', hint: 'How do I…? Where is…?' },
  problem: {
    label: 'Something’s wrong',
    icon: 'warning',
    hint: 'An error, or numbers that look off',
  },
  billing: { label: 'Plan & billing', icon: 'receipt', hint: 'Invoices, upgrades, limits' },
  data: { label: 'Data & imports', icon: 'upload', hint: 'Moving records in or out' },
  idea: { label: 'Idea', icon: 'sparkles', hint: 'Something you wish Campus OS did' },
};

/** Status as each side reads it: "open" means it's Campus OS's turn, "answered" the school's. */
export const STATUS_META: Record<
  SupportSide,
  Record<TicketStatus, { label: string; badge: BadgeTone; hint: string }>
> = {
  school: {
    open: { label: 'With support', badge: 'info', hint: 'Campus OS will reply here.' },
    answered: {
      label: 'Support replied',
      badge: 'warning',
      hint: 'Over to you: reply or mark it resolved.',
    },
    resolved: { label: 'Resolved', badge: 'success', hint: 'Reply to reopen it.' },
  },
  platform: {
    open: { label: 'Needs reply', badge: 'danger', hint: 'The school is waiting on us.' },
    answered: {
      label: 'Waiting on school',
      badge: 'info',
      hint: 'We replied; the ball is with the school.',
    },
    resolved: { label: 'Resolved', badge: 'success', hint: 'Closed. A school reply reopens it.' },
  },
};

export const ticketRef = (t: Pick<Ticket, 'number'>): string => `#${t.number}`;

/** Compact "when": 5 min ago, 3 h ago, Yesterday, 4 days ago, 12 Mar. */
export function when(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const mins = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** How long the ticket has been waiting on Campus OS — for the console's "waiting" chip. */
export function waiting(
  t: Pick<Ticket, 'status' | 'last_message_at'>,
  now: Date = new Date(),
): string | null {
  if (t.status !== 'open') return null;
  const hours = (now.getTime() - new Date(t.last_message_at).getTime()) / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

/** Waiting longer than a working day is overdue. */
export const overdue = (
  t: Pick<Ticket, 'status' | 'last_message_at'>,
  now: Date = new Date(),
): boolean =>
  t.status === 'open' && now.getTime() - new Date(t.last_message_at).getTime() > 24 * 3_600_000;

export interface ThreadDay {
  key: string;
  label: string;
  messages: TicketMessage[];
}

/** Messages grouped by calendar day (local time), labelled Today / Yesterday / 12 March. */
export function threadDays(thread: TicketMessage[], now: Date = new Date()): ThreadDay[] {
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  const out: ThreadDay[] = [];
  for (const m of thread) {
    const d = new Date(m.created_at);
    const key = dayKey(d);
    let day = out[out.length - 1];
    if (!day || day.key !== key) {
      day = {
        key,
        label:
          key === today
            ? 'Today'
            : key === yesterday
              ? 'Yesterday'
              : d.toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                  year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
                }),
        messages: [],
      };
      out.push(day);
    }
    day.messages.push(m);
  }
  return out;
}

/** First problem with a new ticket, or null when it can be sent. */
export function ticketError(t: Partial<NewTicket>): string | null {
  if (!t.category) return 'Pick what this is about.';
  if (!t.subject?.trim()) return 'Add a short subject.';
  if (t.subject.trim().length > 150) return 'Keep the subject under 150 characters.';
  if (!t.body?.trim()) return 'Describe what you need help with.';
  if (t.body.trim().length > 5000) return 'Keep the message under 5,000 characters.';
  return null;
}
