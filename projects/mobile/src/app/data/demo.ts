import { HttpErrorResponse } from '@angular/common/http';
import type { Child, Me } from '../core/models';
import type { Notice } from './family.models';

/** Sample family for demo mode (mirrors the web demo school). */
export const DEMO_ME: Me = {
  id: 'u-guardian',
  full_name: 'Imran Khan',
  email: 'imran.khan@example.com',
  phone: '+923001234567',
  user_type: 'guardian',
  tenant: {
    id: 't-demo',
    slug: 'greenfield',
    name: 'Greenfield Grammar School',
    currency: 'PKR',
    locale: 'en-PK',
    timezone: 'Asia/Karachi',
  },
  tenants: [{ id: 't-demo', slug: 'greenfield', name: 'Greenfield Grammar School' }],
};

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { status, code, detail } });

const iso = (daysAgo: number, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

/** In-memory family backend for demo mode; follows the API's rules. */
export class FamilyDemo {
  private readonly kids: Child[] = [
    { student_id: 'stu-1', full_name: 'Ahmed Khan', class_name: 'Class 1', section_name: 'A' },
    { student_id: 'stu-5', full_name: 'Ayesha Khan', class_name: 'Class 4', section_name: 'B' },
  ];
  private readonly notices: Notice[] = [
    {
      id: 'n-1',
      title: 'Winter vacation',
      body: 'The school will be closed from 22 December to 2 January. Classes resume on Monday 5 January.',
      attachments: [],
      requires_ack: true,
      published_at: iso(1),
      expires_at: null,
      created_by_name: 'Principal',
      read_at: null,
      acknowledged_at: null,
    },
    {
      id: 'n-2',
      title: 'Sports day',
      body: 'Sports day is on Friday. Children should come in their house T-shirts with water bottles.',
      attachments: [],
      requires_ack: false,
      published_at: iso(4),
      expires_at: null,
      created_by_name: 'Sports department',
      read_at: iso(3),
      acknowledged_at: null,
    },
    {
      id: 'n-3',
      title: 'Fee voucher for December',
      body: 'December fee vouchers have been issued. Please pay by the 10th to avoid the late fee.',
      attachments: [],
      requires_ack: false,
      published_at: iso(9),
      expires_at: null,
      created_by_name: 'Accounts office',
      read_at: iso(8),
      acknowledged_at: null,
    },
  ];

  children(): Child[] {
    return this.kids;
  }

  listNotices(unread = false): Notice[] {
    return this.notices.filter((n) => !unread || !n.read_at);
  }

  notice(id: string): Notice {
    const n = this.notices.find((x) => x.id === id);
    if (!n) throw fail(404, 'not_found', 'Notice not found.');
    n.read_at ??= new Date().toISOString();
    return n;
  }

  acknowledge(id: string): Notice {
    const n = this.notice(id);
    if (!n.requires_ack)
      throw fail(409, 'no_ack_needed', 'This notice doesn’t need acknowledging.');
    n.acknowledged_at ??= new Date().toISOString();
    return n;
  }
}
