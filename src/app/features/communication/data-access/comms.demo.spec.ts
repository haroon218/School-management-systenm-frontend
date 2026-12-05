import { describe, expect, it } from 'vitest';
import { CommsDemoBackend } from './comms.demo';
import { emptyAudience, type NoticeInput } from './comms.models';

const input = (p: Partial<NoticeInput> = {}): NoticeInput => ({
  branch_id: 'b-main',
  title: 'Science fair',
  body: 'Projects due Monday.',
  audience: { ...emptyAudience(), section_ids: ['sec-2-A'] },
  channels: ['email', 'sms'],
  attachments: [],
  requires_ack: true,
  publish_at: null,
  expires_at: null,
  ...p,
});

describe('CommsDemoBackend', () => {
  it('seeds notices in every status, newest first', () => {
    const d = new CommsDemoBackend();
    const list = d.list({}).items;
    expect(new Set(list.map((n) => n.status))).toEqual(
      new Set(['draft', 'scheduled', 'published', 'archived']),
    );
    expect(d.list({ status: 'published' }).items.every((n) => n.status === 'published')).toBe(true);
    expect(d.list({ q: 'sports' }).items.map((n) => n.title)).toEqual(['Sports day on Friday']);
  });

  it('publishes a draft: snapshots receipts and queues email and SMS', () => {
    const d = new CommsDemoBackend();
    const draft = d.save(null, input());
    expect(draft.status).toBe('draft');
    const count = d.countAudience('b-main', draft.audience);
    expect(count.people).toBe(6);
    const sent = d.publish(draft.id);
    expect(sent.status).toBe('published');
    expect(sent.recipients).toBe(6);
    expect(sent.readers).toBe(count.in_app);
    expect(d.receipts(sent.id, true)).toHaveLength(sent.readers);
    const log = d.deliveries({ announcement_id: sent.id }).items;
    expect(log.filter((x) => x.channel === 'sms')).toHaveLength(count.sms);
    expect(log.filter((x) => x.channel === 'email')).toHaveLength(count.email);
    expect(() => d.save(sent.id, input())).toThrow();
    expect(() => d.remove(sent.id)).toThrow();
    expect(d.archive(sent.id).status).toBe('archived');
  });

  it('schedules notices with a future publish time', () => {
    const d = new CommsDemoBackend();
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const n = d.save(null, input({ publish_at: future }));
    expect(d.publish(n.id).status).toBe('scheduled');
  });

  it('refuses to publish to nobody', () => {
    const d = new CommsDemoBackend();
    const n = d.save(null, input({ audience: { ...emptyAudience(), user_ids: ['nobody'] } }));
    expect(() => d.publish(n.id)).toThrow();
  });

  it('marks my notices read and acknowledged', () => {
    const d = new CommsDemoBackend();
    const feed = d.feed(true).items;
    expect(feed.length).toBeGreaterThan(0);
    const first = feed.find((f) => f.requires_ack)!;
    expect(d.feedItem(first.id).read_at).not.toBeNull();
    expect(d.feed(true).items.some((f) => f.id === first.id)).toBe(false);
    expect(d.feedItem(first.id, true).acknowledged_at).not.toBeNull();
  });

  it('overrides and resets templates, rejecting unknown variables', () => {
    const d = new CommsDemoBackend();
    expect(d.templates().templates).toHaveLength(26);
    expect(() =>
      d.saveTemplate({
        event_key: 'attendance.absent',
        channel: 'sms',
        subject: '',
        body: '{{nope}}',
        is_active: true,
      }),
    ).toThrow();
    const saved = d.saveTemplate({
      event_key: 'attendance.absent',
      channel: 'sms',
      subject: '',
      body: '{{student.name}} absent',
      is_active: true,
    });
    const t = saved.templates.find(
      (x) => x.event_key === 'attendance.absent' && x.channel === 'sms',
    )!;
    expect(t.is_default).toBe(false);
    const reset = d.resetTemplate('attendance.absent', 'sms');
    expect(reset.templates.every((x) => x.is_default)).toBe(true);
  });

  it('totals deliveries by channel and status', () => {
    const d = new CommsDemoBackend();
    const stats = d.deliveryStats();
    expect(stats.some((s) => s.status === 'failed')).toBe(true);
    const total = stats.reduce((n, s) => n + s.count, 0);
    expect(total).toBeGreaterThan(25);
    expect(d.deliveries({}).next_cursor).toBe('25');
  });
});
