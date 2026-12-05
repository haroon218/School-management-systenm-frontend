import { HttpErrorResponse } from '@angular/common/http';
import { MessagesDemoBackend } from './messages.demo';
import { byDay, threadTitle } from './messages.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return ((e as HttpErrorResponse).error as { code: string }).code;
  }
  return null;
};

describe('MessagesDemoBackend', () => {
  it('lists threads newest first with unread counts, and opening one reads it', () => {
    const d = new MessagesDemoBackend();
    const { items } = d.list();
    expect(items.length).toBe(2);
    expect(items[0].last_message_at >= items[1].last_message_at).toBe(true);
    expect(items[0].unread).toBe(1);
    expect(d.unread()).toBe(1);
    const t = d.get(items[0].id);
    expect(t.messages.at(-1)!.mine).toBe(false);
    expect(d.unread()).toBe(0);
  });

  it('starts a conversation with the guardians, or refuses when none has an account', () => {
    const d = new MessagesDemoBackend();
    expect(code(() => d.recipients('st-4'))).toBe('no_portal_guardians');
    expect(code(() => d.start({ student_id: 'st-4', body: 'Hi' }))).toBe('no_portal_guardians');
    expect(code(() => d.start({ student_id: 'st-3', body: '  ' }))).toBe('validation_failed');
    const t = d.start({ student_id: 'st-3', subject: ' Trip ', body: 'Bus leaves at 8.' });
    expect(t.subject).toBe('Trip');
    expect(t.participants.map((p) => p.full_name)).toContain('Tariq Ahmed');
    expect(d.list().items[0].id).toBe(t.id);
    const m = d.reply(t.id, 'Please bring lunch.');
    expect(m.mine).toBe(true);
    expect(d.list('st-3').items).toHaveLength(1);
  });

  it('pages back through long threads', () => {
    const d = new MessagesDemoBackend();
    const t = d.start({ student_id: 'st-1', body: 'first' });
    for (let i = 0; i < 60; i++) d.reply(t.id, `m${i}`);
    const view = d.get(t.id);
    expect(view.messages).toHaveLength(50);
    expect(view.older_cursor).not.toBe('');
    const older = d.older(t.id, view.older_cursor);
    expect(older.items[0].body).toBe('first');
    expect(older.items.length + view.messages.length).toBeGreaterThanOrEqual(61);
  });
});

describe('messages models', () => {
  it('titles threads and groups messages by day', () => {
    expect(threadTitle({ subject: 'Trip', student_name: 'Ali' })).toBe('Trip');
    expect(threadTitle({ subject: '', student_name: 'Ali' })).toBe('About Ali');
    const at = (d: string) => ({
      id: d,
      sender_id: 'x',
      sender_name: 'X',
      body: '',
      mine: false,
      created_at: d,
    });
    const g = byDay([
      at('2026-12-01T09:00:00'),
      at('2026-12-01T10:00:00'),
      at('2026-12-02T09:00:00'),
    ]);
    expect(g.map((x) => x.messages.length)).toEqual([2, 1]);
  });
});
