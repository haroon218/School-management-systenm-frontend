import { describe, expect, it } from 'vitest';
import {
  describeAudience,
  emptyAudience,
  type Lookups,
  type NoticeInput,
  noticeErrors,
  percent,
  renderTemplate,
  smsParts,
  templateErrors,
  unknownVars,
} from './comms.models';

const input = (p: Partial<NoticeInput> = {}): NoticeInput => ({
  branch_id: 'b1',
  title: 'Sports day',
  body: 'Friday',
  audience: { ...emptyAudience(), all_staff: true },
  channels: [],
  attachments: [],
  requires_ack: false,
  publish_at: null,
  expires_at: null,
  ...p,
});

describe('comms models', () => {
  it('renders {{variables}} and blanks unknown ones', () => {
    expect(
      renderTemplate('Dear {{ guardian.name }}, {{x}}{{student.name}}', {
        'guardian.name': 'Raza',
        'student.name': 'Ali',
      }),
    ).toBe('Dear Raza, Ali');
  });

  it('lists unknown variables once', () => {
    expect(unknownVars('{{a}} {{b}} {{a}} {{student.name}}', ['student.name'])).toEqual(['a', 'b']);
  });

  it('counts SMS parts like the server', () => {
    expect(smsParts('a'.repeat(160))).toBe(1);
    expect(smsParts('a'.repeat(161))).toBe(2);
    expect(smsParts('a'.repeat(307))).toBe(3);
    expect(smsParts('ب'.repeat(70))).toBe(1);
    expect(smsParts('ب'.repeat(71))).toBe(2);
  });

  it('validates notices', () => {
    expect(noticeErrors(input())).toEqual([]);
    expect(noticeErrors(input({ title: ' ', body: '', audience: emptyAudience() }))).toEqual([
      'Give the notice a title.',
      'Write the notice.',
      'Choose who the notice is for.',
    ]);
    const now = new Date('2026-12-04T10:00:00Z');
    expect(
      noticeErrors(
        input({ publish_at: '2026-12-10T08:00:00Z', expires_at: '2026-12-09T00:00:00Z' }),
        now,
      ),
    ).toEqual(["The notice must expire after it's published."]);
  });

  it('validates templates', () => {
    const known = ['student.name', 'date'];
    const t = {
      event_key: 'attendance.absent',
      subject: '',
      body: '{{student.name}}',
      is_active: true,
    };
    expect(templateErrors({ ...t, channel: 'sms' }, known)).toEqual([]);
    expect(templateErrors({ ...t, channel: 'email' }, known)).toEqual(['The subject is required.']);
    expect(
      templateErrors({ ...t, channel: 'sms', body: 'x'.repeat(481) + '{{dat}}' }, known),
    ).toEqual(['SMS messages can be at most 480 characters.', 'Unknown variable: dat.']);
  });

  it('describes an audience', () => {
    const lookups: Lookups = {
      roles: [{ id: 'r1', name: 'Teacher', code: 'teacher' }],
      sections: [
        { id: 's1', name: 'A', class_id: 'c1', class_name: 'Class 1', branch_name: 'Main' },
        { id: 's2', name: 'B', class_id: 'c2', class_name: 'Class 2', branch_name: 'Main' },
      ],
      sms_enabled: true,
    };
    expect(
      describeAudience(
        {
          ...emptyAudience(),
          role_ids: ['r1'],
          class_ids: ['c1'],
          section_ids: ['s2'],
          user_ids: ['u'],
        },
        lookups,
      ),
    ).toBe('Teacher · Class 1 parents · Class 2 B parents · 1 person');
    expect(describeAudience(emptyAudience())).toBe('Nobody');
    expect(percent(1, 3)).toBe(33);
    expect(percent(1, 0)).toBe(0);
  });
});
