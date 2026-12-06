/** Mirrors backend 5.9 platform announcements (D085). */
import type { BadgeTone, IconName } from '../../../shared/ui';

export type AnnouncementTone = 'info' | 'warning' | 'critical';
export type AnnouncementAudience = 'staff' | 'admins';
export type AnnouncementState = 'scheduled' | 'live' | 'ended' | 'archived';

export interface Announcement {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  audience: AnnouncementAudience;
  starts_at: string;
  ends_at: string | null;
  state: AnnouncementState;
  created_by: string | null;
  created_at: string;
  /** Users who dismissed it. */
  dismissals: number;
}

export interface AnnouncementInput {
  title: string;
  body: string;
  tone: AnnouncementTone;
  audience: AnnouncementAudience;
  /** null = now. */
  starts_at: string | null;
  ends_at: string | null;
}

export const TONE_META: Record<
  AnnouncementTone,
  { label: string; icon: IconName; badge: BadgeTone; hint: string }
> = {
  info: { label: 'Info', icon: 'megaphone', badge: 'info', hint: 'News and new features.' },
  warning: {
    label: 'Heads-up',
    icon: 'warning',
    badge: 'warning',
    hint: 'Planned maintenance or a change that needs action.',
  },
  critical: {
    label: 'Critical',
    icon: 'circle-alert',
    badge: 'danger',
    hint: "An outage or urgent issue. Can't be dismissed.",
  },
};

export const AUDIENCE_META: Record<AnnouncementAudience, { label: string; hint: string }> = {
  staff: { label: 'All staff', hint: 'Every staff member and owner, at every school.' },
  admins: { label: 'School admins', hint: 'Owners and principals who run the school account.' },
};

export const STATE_META: Record<AnnouncementState, { label: string; badge: BadgeTone }> = {
  live: { label: 'Live', badge: 'success' },
  scheduled: { label: 'Scheduled', badge: 'info' },
  ended: { label: 'Ended', badge: 'neutral' },
  archived: { label: 'Archived', badge: 'neutral' },
};

/** Where an announcement is at `now` (same rules as the backend). */
export function annState(
  a: Pick<Announcement, 'starts_at' | 'ends_at'> & { archived?: boolean },
  now = new Date(),
): AnnouncementState {
  if (a.archived) return 'archived';
  if (new Date(a.starts_at) > now) return 'scheduled';
  if (a.ends_at && new Date(a.ends_at) <= now) return 'ended';
  return 'live';
}

/** Problems with a draft, or null when it can be posted. */
export function draftError(d: AnnouncementInput, now = new Date()): string | null {
  if (!d.title.trim()) return 'Give it a title.';
  if (!d.body.trim()) return 'Write the message.';
  const start = d.starts_at ? new Date(d.starts_at) : now;
  if (d.ends_at && new Date(d.ends_at) <= start) return 'The end must be after the start.';
  return null;
}

/** "From 6 Dec, 14:00 · until 8 Dec, 02:00" style window text. */
export function windowText(
  a: Pick<Announcement, 'starts_at' | 'ends_at'>,
  locale?: string,
): string {
  const f = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const from = f.format(new Date(a.starts_at));
  return a.ends_at ? `${from} → ${f.format(new Date(a.ends_at))}` : `From ${from} · no end`;
}

/** `<input type="datetime-local">` value for an ISO time, in local time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** ISO time from a datetime-local value ('' → null). */
export function fromLocalInput(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}
