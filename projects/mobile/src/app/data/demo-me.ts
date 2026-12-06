import type { Me } from '../core/models';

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
