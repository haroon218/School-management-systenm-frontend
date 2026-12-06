import { beforeEach, describe, expect, it } from 'vitest';
import {
  demoAnnouncements,
  demoArchiveAnnouncement,
  demoSaveAnnouncement,
  resetAnnouncementsDemo,
} from './announcements.demo';
import {
  annState,
  draftError,
  fromLocalInput,
  toLocalInput,
  windowText,
  type AnnouncementInput,
} from './announcements.models';

const NOW = new Date('2026-12-06T10:00:00Z');
const H = 3_600_000;
const iso = (h: number) => new Date(NOW.getTime() + h * H).toISOString();
const draft = (p: Partial<AnnouncementInput> = {}): AnnouncementInput => ({
  title: 'Maintenance',
  body: 'Down for an hour.',
  tone: 'warning',
  audience: 'staff',
  starts_at: null,
  ends_at: null,
  ...p,
});

describe('announcement models', () => {
  it('works out the state like the backend', () => {
    expect(annState({ starts_at: iso(1), ends_at: null }, NOW)).toBe('scheduled');
    expect(annState({ starts_at: iso(-1), ends_at: null }, NOW)).toBe('live');
    expect(annState({ starts_at: iso(-2), ends_at: iso(-1) }, NOW)).toBe('ended');
    expect(annState({ starts_at: iso(-1), ends_at: null, archived: true }, NOW)).toBe('archived');
  });

  it('checks a draft', () => {
    expect(draftError(draft(), NOW)).toBeNull();
    expect(draftError(draft({ title: '  ' }), NOW)).toMatch(/title/);
    expect(draftError(draft({ body: '' }), NOW)).toMatch(/message/);
    expect(draftError(draft({ ends_at: iso(-1) }), NOW)).toMatch(/after the start/);
    expect(draftError(draft({ starts_at: iso(5), ends_at: iso(4) }), NOW)).toMatch(/after/);
  });

  it('round-trips datetime-local values and describes the window', () => {
    const v = toLocalInput(iso(0));
    expect(v).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromLocalInput(v)).toBe(iso(0));
    expect(fromLocalInput('')).toBeNull();
    expect(toLocalInput(null)).toBe('');
    expect(windowText({ starts_at: iso(0), ends_at: null }, 'en-GB')).toMatch(/^From .* no end$/);
    expect(windowText({ starts_at: iso(0), ends_at: iso(5) }, 'en-GB')).toContain('→');
  });
});

describe('announcements demo', () => {
  beforeEach(() => resetAnnouncementsDemo());

  it('seeds every state, newest start first', () => {
    const all = demoAnnouncements(NOW);
    expect(new Set(all.map((a) => a.state))).toEqual(
      new Set(['live', 'scheduled', 'ended', 'archived']),
    );
    expect(all[0].starts_at >= all[1].starts_at).toBe(true);
  });

  it('posts, edits and archives', () => {
    const a = demoSaveAnnouncement(null, draft(), NOW);
    expect(a).toMatchObject({ state: 'live', created_by: 'Pat Platform', dismissals: 0 });
    const later = demoSaveAnnouncement(a.id, draft({ starts_at: iso(3) }), NOW);
    expect(later.state).toBe('scheduled');
    expect(demoArchiveAnnouncement(a.id, NOW).state).toBe('archived');
    expect(() => demoSaveAnnouncement(a.id, draft(), NOW)).toThrow(/no longer exists/);
    expect(() => demoSaveAnnouncement(null, draft({ body: '' }), NOW)).toThrow(/message/);
  });
});
