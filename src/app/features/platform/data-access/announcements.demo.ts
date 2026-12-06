import {
  annState,
  draftError,
  type Announcement,
  type AnnouncementInput,
} from './announcements.models';

interface Row extends Omit<Announcement, 'state'> {
  archived: boolean;
}

const HOUR = 3_600_000;
let rows: Row[] | null = null;

function seed(now: Date): Row[] {
  const at = (h: number) => new Date(now.getTime() + h * HOUR).toISOString();
  const row = (p: Partial<Row> & Pick<Row, 'id' | 'title' | 'body'>): Row => ({
    tone: 'info',
    audience: 'staff',
    starts_at: at(-24),
    ends_at: null,
    created_by: 'Pat Platform',
    created_at: at(-26),
    dismissals: 0,
    archived: false,
    ...p,
  });
  return [
    row({
      id: 'ann-1',
      title: 'Scheduled maintenance on Sunday night',
      body: 'Campus OS will be unavailable on Sunday from 01:00 to 02:00 PKT while we upgrade our database. Attendance taken offline syncs afterwards.',
      tone: 'warning',
      starts_at: at(-6),
      ends_at: at(60),
      created_at: at(-7),
      dismissals: 214,
    }),
    row({
      id: 'ann-2',
      title: 'Plan & billing is now in Settings',
      body: 'Owners and principals can see their plan, renewal date and usage against plan limits under Settings → Plan & billing.',
      audience: 'admins',
      starts_at: at(-72),
      ends_at: at(24 * 11),
      created_at: at(-73),
      dismissals: 38,
    }),
    row({
      id: 'ann-3',
      title: 'New report cards with weighted terms',
      body: 'Exams now support weighted terms on report cards. Set the weights under Exams → Grading.',
      starts_at: at(24 * 3),
      ends_at: at(24 * 17),
      created_at: at(-2),
      created_by: 'Rehan Q.',
    }),
    row({
      id: 'ann-4',
      title: 'SMS delays with one carrier',
      body: 'Some SMS to Jazz numbers were delayed by up to 40 minutes. Messages have now been delivered.',
      tone: 'critical',
      starts_at: at(-24 * 9),
      ends_at: at(-24 * 8),
      created_at: at(-24 * 9),
      dismissals: 0,
    }),
    row({
      id: 'ann-5',
      title: 'Holiday support hours',
      body: 'Support answers within 24 hours over the Eid holidays.',
      starts_at: at(-24 * 30),
      ends_at: at(-24 * 20),
      created_at: at(-24 * 31),
      dismissals: 512,
      archived: true,
    }),
  ];
}

function all(now = new Date()): Row[] {
  rows ??= seed(now);
  return rows;
}

const view = (r: Row, now: Date): Announcement => {
  const { archived, ...rest } = r;
  return { ...structuredClone(rest), state: annState({ ...r, archived }, now) };
};

export function resetAnnouncementsDemo(): void {
  rows = null;
}

export function demoAnnouncements(now = new Date()): Announcement[] {
  return all(now)
    .slice()
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .map((r) => view(r, now));
}

export function demoSaveAnnouncement(
  id: string | null,
  d: AnnouncementInput,
  now = new Date(),
): Announcement {
  const err = draftError(d, now);
  if (err) throw new Error(err);
  const fields = {
    title: d.title.trim(),
    body: d.body.trim(),
    tone: d.tone,
    audience: d.audience,
    starts_at: d.starts_at ?? now.toISOString(),
    ends_at: d.ends_at,
  };
  const list = all(now);
  if (!id) {
    const r: Row = {
      id: `ann-${list.length + 1}-${now.getTime()}`,
      ...fields,
      created_by: 'Pat Platform',
      created_at: now.toISOString(),
      dismissals: 0,
      archived: false,
    };
    list.push(r);
    return view(r, now);
  }
  const r = list.find((x) => x.id === id && !x.archived);
  if (!r) throw new Error('This announcement no longer exists.');
  Object.assign(r, fields);
  return view(r, now);
}

export function demoArchiveAnnouncement(id: string, now = new Date()): Announcement {
  const r = all(now).find((x) => x.id === id && !x.archived);
  if (!r) throw new Error('This announcement no longer exists.');
  r.archived = true;
  return view(r, now);
}
