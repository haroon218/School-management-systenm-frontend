import type { Me } from './auth.models';

/** Sample session for demo mode (environment.demoMode). Remove once backend auth (backlog 1.3) is live everywhere. */
export const DEMO_ME: Me = {
  id: 'demo-user',
  full_name: 'Sana Malik',
  email: 'principal@demo.school',
  phone: null,
  avatar_url: null,
  user_type: 'owner',
  tenant: {
    id: 'demo-tenant',
    slug: 'greenfield',
    name: 'Greenfield Grammar School',
    currency: 'PKR',
    locale: 'en-PK',
    timezone: 'Asia/Karachi',
    brand_hue: null,
  },
  tenants: [{ id: 'demo-tenant', slug: 'greenfield', name: 'Greenfield Grammar School' }],
  permissions: [
    'reports.dashboard.view',
    'students.student.view',
    'students.student.create',
    'academics.structure.view',
    'hr.employee.view',
    'fees.invoice.view',
    'fees.payment.create',
    'fees.setup.view',
    'school.settings.manage',
    'iam.user.view',
    'iam.user.create',
    'iam.user.update',
    'iam.role.view',
    'iam.role.manage',
    'iam.audit.view',
  ],
  branches: [
    { id: 'b-main', name: 'Main Campus', code: 'MAIN', is_main: true },
    { id: 'b-north', name: 'North Campus', code: 'NORTH', is_main: false },
  ],
  academic_years: [
    { id: 'y-2627', branch_id: 'b-main', name: '2026–27', status: 'active' },
    { id: 'y-2526', branch_id: 'b-main', name: '2025–26', status: 'closed' },
    { id: 'y-2627n', branch_id: 'b-north', name: '2026–27', status: 'active' },
  ],
};
