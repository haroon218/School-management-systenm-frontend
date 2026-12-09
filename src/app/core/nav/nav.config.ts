import type { UserType } from '../auth/auth.models';
import type { IconName } from '../../shared/ui/icon/icons';

/** Holding any of these opens the report center; each report then checks its own (API D092). */
export const REPORT_PERMISSIONS = [
  'reports.dashboard.view',
  'students.student.view',
  'attendance.student.view',
  'attendance.student.manage',
  'attendance.staff.view',
  'fees.report.view',
  'fees.invoice.view',
  'exams.results.view',
  'hr.employee.view',
  'hr.leave.manage',
  'hr.leave.approve',
  'payroll.run.view',
  'admissions.application.view',
  'admissions.enquiry.manage',
  'accounts.ledger.view',
  'library.circulation.manage',
  'transport.view',
  'hostel.view',
  'inventory.view',
];

export interface NavItem {
  label: string;
  icon: IconName;
  link: string;
  /** Visible if the user holds ANY of these (empty = everyone). */
  permissions?: string[];
  /** Product module code (docs/product/MODULES.md): hidden when the school's plan doesn't include it. */
  module?: string;
  /** Shown only to these account types (permissions are then ignored), e.g. the family portal. */
  userTypes?: UserType[];
}

/** Whether a nav item shows for the signed-in user. */
export function navVisible(
  i: NavItem,
  userType: UserType | undefined,
  canAny: (p: string[]) => boolean,
  modules?: string[],
): boolean {
  // Platform admins have no school: only the platform console's items apply.
  if (userType === 'platform_admin') {
    return (i.permissions ?? []).some((p) => p.startsWith('platform.')) && canAny(i.permissions!);
  }
  // Modules outside the school's plan are hidden (the backend drops their permissions too; D084).
  if (i.module && modules && !modules.includes(i.module)) return false;
  return i.userTypes ? !!userType && i.userTypes.includes(userType) : canAny(i.permissions ?? []);
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

/**
 * Sidebar navigation for the School Admin portal. Add a module's entry here when its routes ship.
 * Items whose feature isn't built yet route to the "coming soon" page (see app.routes.ts).
 */
export const ADMIN_NAV: NavSection[] = [
  {
    // The platform console (5.5): only platform-admin sessions hold platform.* permissions.
    title: 'Platform',
    items: [
      {
        label: 'Overview',
        icon: 'chart',
        link: '/platform',
        permissions: ['platform.tenant.view'],
        module: 'M00',
      },
      {
        label: 'Schools',
        icon: 'school',
        link: '/platform/tenants',
        permissions: ['platform.tenant.view'],
        module: 'M00',
      },
      {
        label: 'Announcements',
        icon: 'megaphone',
        link: '/platform/announcements',
        permissions: ['platform.announcement.manage'],
        module: 'M00',
      },
      {
        label: 'Support',
        icon: 'inbox',
        link: '/platform/support',
        permissions: ['platform.support.manage'],
        module: 'M00',
      },
    ],
  },
  {
    title: 'Overview',
    items: [
      {
        label: 'Dashboard',
        icon: 'dashboard',
        link: '/dashboard',
        permissions: ['reports.dashboard.view'],
      },
      {
        label: 'My day',
        icon: 'calendar-check',
        link: '/today',
        permissions: ['reports.dashboard.teacher'],
        module: 'M23',
      },
      {
        label: 'Approvals',
        icon: 'circle-check',
        link: '/approvals',
        permissions: ['approvals.inbox', 'approvals.workflow.manage'],
        module: 'M02',
      },
    ],
  },
  {
    title: 'People',
    items: [
      {
        label: 'Students',
        icon: 'graduation-cap',
        link: '/students',
        permissions: ['students.student.view'],
        module: 'M04',
      },
      {
        label: 'Admissions',
        icon: 'user-plus',
        link: '/admissions',
        permissions: [
          'admissions.enquiry.manage',
          'admissions.application.view',
          'admissions.application.manage',
          'admissions.application.decide',
          'admissions.setup.manage',
        ],
        module: 'M05',
      },
      {
        label: 'Staff',
        icon: 'users',
        link: '/staff',
        permissions: ['hr.employee.view'],
        module: 'M06',
      },
      {
        label: 'Leave',
        icon: 'calendar-check',
        link: '/leave',
        permissions: ['hr.leave.apply', 'hr.leave.approve', 'hr.leave.manage'],
        module: 'M06',
      },
    ],
  },
  {
    title: 'Academics',
    items: [
      {
        label: 'Classes & Subjects',
        icon: 'school',
        link: '/academics',
        permissions: ['academics.structure.view'],
        module: 'M03',
      },
      {
        label: 'Attendance',
        icon: 'user-check',
        link: '/attendance',
        permissions: ['attendance.student.view', 'attendance.staff.view'],
        module: 'M08',
      },
      {
        label: 'Timetable',
        icon: 'calendar',
        link: '/timetable',
        permissions: ['timetable.timetable.view', 'timetable.timetable.manage'],
        module: 'M09',
      },
      {
        label: 'Exams & Results',
        icon: 'clipboard',
        link: '/exams',
        permissions: [
          'exams.exam.view',
          'exams.exam.manage',
          'exams.marks.enter',
          'exams.results.view',
          'exams.questions.manage',
        ],
        module: 'M10',
      },
      {
        label: 'Learning',
        icon: 'book-open',
        link: '/learning',
        permissions: [
          'learning.homework.view',
          'learning.homework.assign',
          'learning.homework.manage',
          'learning.content.view',
          'learning.content.assign',
          'learning.content.manage',
          'learning.plan.view',
          'learning.plan.assign',
          'learning.plan.manage',
        ],
        module: 'M11',
      },
      {
        label: 'Learning',
        icon: 'book-open',
        link: '/learning/my',
        userTypes: ['guardian'],
        module: 'M11',
      },
    ],
  },
  {
    title: 'Finance',
    items: [
      {
        label: 'Fees',
        icon: 'receipt',
        link: '/fees',
        permissions: ['fees.invoice.view'],
        module: 'M07',
      },
      {
        label: 'Payroll',
        icon: 'wallet',
        link: '/payroll',
        permissions: [
          'payroll.setup.manage',
          'payroll.salary.view',
          'payroll.salary.manage',
          'payroll.run.view',
          'payroll.run.manage',
          'payroll.run.approve',
          'payroll.payslip.own',
          'payroll.claim.own',
          'payroll.claim.manage',
          'payroll.claim.approve',
        ],
        module: 'M13',
      },
      {
        label: 'Accounts',
        icon: 'landmark',
        link: '/accounts',
        permissions: [
          'accounts.ledger.view',
          'accounts.setup.manage',
          'accounts.journal.create',
          'accounts.journal.approve',
          'accounts.expense.manage',
          'accounts.expense.approve',
        ],
        module: 'M14',
      },
    ],
  },
  {
    title: 'Campus',
    items: [
      {
        label: 'Communication',
        icon: 'megaphone',
        link: '/communication',
        permissions: [
          'comms.announcement.view',
          'comms.announcement.manage',
          'comms.template.manage',
          'comms.delivery.view',
        ],
        module: 'M12',
      },
      {
        label: 'Messages',
        icon: 'message-square',
        link: '/messages',
        module: 'M12',
      },
      {
        label: 'Activities',
        icon: 'trophy',
        link: '/activities',
        permissions: ['activities.view', 'activities.manage', 'activities.members.manage'],
        module: 'M15',
      },
      {
        label: 'Activities',
        icon: 'trophy',
        link: '/activities/my',
        userTypes: ['guardian'],
        module: 'M15',
      },
      {
        label: 'Events',
        icon: 'calendar',
        link: '/events',
        permissions: [
          'activities.view',
          'activities.manage',
          'activities.members.manage',
          'activities.events.manage',
        ],
        module: 'M15',
      },
      {
        label: 'Events',
        icon: 'calendar',
        link: '/events/my',
        userTypes: ['guardian'],
        module: 'M15',
      },
      {
        label: 'Achievements',
        icon: 'award',
        link: '/achievements',
        permissions: [
          'activities.view',
          'activities.manage',
          'activities.members.manage',
          'activities.events.manage',
          'activities.achievements.manage',
          'activities.houses.award',
          'students.student.view',
        ],
        module: 'M15',
      },
      {
        label: 'House points',
        icon: 'shield',
        link: '/house-points',
        permissions: [
          'activities.view',
          'activities.manage',
          'activities.members.manage',
          'activities.events.manage',
          'activities.achievements.manage',
          'activities.houses.award',
        ],
        module: 'M15',
      },
      {
        label: 'Achievements',
        icon: 'award',
        link: '/achievements/my',
        userTypes: ['guardian'],
        module: 'M15',
      },
      {
        label: 'Library',
        icon: 'library',
        link: '/library',
        permissions: [
          'library.catalog.view',
          'library.catalog.manage',
          'library.circulation.manage',
        ],
        module: 'M16',
      },
      {
        label: 'Transport',
        icon: 'bus',
        link: '/transport',
        permissions: [
          'transport.view',
          'transport.manage',
          'transport.assign',
          'transport.boarding.mark',
        ],
        module: 'M17',
      },
      {
        label: 'Hostel',
        icon: 'home',
        link: '/hostel',
        permissions: [
          'hostel.view',
          'hostel.manage',
          'hostel.allocate',
          'hostel.visitor.log',
          'hostel.outpass.manage',
        ],
        module: 'M18',
      },
      {
        label: 'Hostel',
        icon: 'home',
        link: '/hostel/my',
        userTypes: ['guardian'],
        module: 'M18',
      },
      {
        label: 'Inventory',
        icon: 'archive',
        link: '/inventory',
        permissions: [
          'inventory.view',
          'inventory.manage',
          'inventory.stock',
          'inventory.purchase',
          'inventory.sell',
          'inventory.assets',
        ],
        module: 'M19',
      },
      {
        label: 'Library',
        icon: 'library',
        link: '/library/my',
        userTypes: ['guardian'],
        module: 'M16',
      },
      {
        label: 'Transport',
        icon: 'bus',
        link: '/transport/my',
        userTypes: ['guardian'],
        module: 'M17',
      },
      {
        label: 'School store',
        icon: 'receipt',
        link: '/inventory/my',
        userTypes: ['guardian'],
        module: 'M19',
      },
    ],
  },
  {
    title: 'Administration',
    items: [
      {
        label: 'Front office',
        icon: 'inbox',
        link: '/front-office',
        permissions: [
          'frontoffice.view',
          'frontoffice.manage',
          'frontoffice.gatepass.issue',
          'frontoffice.gatepass.override',
          'frontoffice.complaint.view',
          'frontoffice.complaint.log',
          'frontoffice.complaint.manage',
        ],
        module: 'M20',
      },
      {
        label: 'Complaints',
        icon: 'message-square',
        link: '/front-office/my',
        userTypes: ['guardian'],
        module: 'M20',
      },
      {
        label: 'Health',
        icon: 'heart-pulse',
        link: '/health',
        permissions: ['welfare.health.view', 'welfare.health.manage', 'welfare.infirmary.record'],
        module: 'M21',
      },
      {
        label: 'Health',
        icon: 'heart-pulse',
        link: '/health/my',
        userTypes: ['guardian'],
        module: 'M21',
      },
      {
        label: 'Behaviour',
        icon: 'scale',
        link: '/behaviour',
        permissions: [
          'welfare.discipline.view',
          'welfare.discipline.report',
          'welfare.discipline.manage',
          'welfare.behaviour.award',
        ],
        module: 'M21',
      },
      {
        label: 'Behaviour',
        icon: 'scale',
        link: '/behaviour/my',
        userTypes: ['guardian'],
        module: 'M21',
      },
      {
        label: 'Certificates',
        icon: 'award',
        link: '/documents',
        permissions: [
          'documents.template.manage',
          'documents.certificate.view',
          'documents.certificate.issue',
          'documents.certificate.revoke',
        ],
        module: 'M22',
      },
      {
        label: 'Reports',
        icon: 'chart',
        link: '/reports',
        permissions: REPORT_PERMISSIONS,
        module: 'M23',
      },
      {
        label: 'Users & Roles',
        icon: 'shield',
        link: '/settings/users',
        permissions: ['iam.user.view'],
        module: 'M01',
      },
      {
        label: 'Settings',
        icon: 'settings',
        link: '/settings',
        permissions: [
          'school.profile.update',
          'school.branch.view',
          'school.academic_year.view',
          'school.calendar.manage',
          'school.infrastructure.manage',
          'school.settings.manage',
          'school.subscription.view',
        ],
        module: 'M02',
      },
      {
        label: 'Help & support',
        icon: 'message-square',
        link: '/support',
        permissions: ['school.support.contact'],
        module: 'M00',
      },
    ],
  },
];

/** One page of a module, listed under the module's sidebar entry. */
export interface NavPage {
  label: string;
  link: string;
  /** Active only on this exact URL (the module's landing page). */
  exact?: boolean;
  /** Shown if the user holds ANY of these; omitted = everyone who sees the module. */
  permissions?: string[];
}

const ATT_VIEW = [
  'attendance.student.view',
  'attendance.student.manage',
  'attendance.section.update',
];
const TT_VIEW = ['timetable.timetable.view', 'timetable.timetable.manage'];
const EX_VIEW = ['exams.exam.view', 'exams.exam.manage'];
const EX_RESULTS = ['exams.results.view', 'exams.results.manage'];
const FEE_DESK = ['fees.invoice.view', 'fees.payment.create'];
const PAY_ANY = ['payroll.setup.manage', 'payroll.salary.view', 'payroll.salary.manage'];
const ACC_VIEW = [
  'accounts.ledger.view',
  'accounts.setup.manage',
  'accounts.journal.create',
  'accounts.journal.approve',
];
const ACC_EXP = ['accounts.ledger.view', 'accounts.expense.manage', 'accounts.expense.approve'];
const ADM_VIEW = [
  'admissions.application.view',
  'admissions.application.manage',
  'admissions.application.decide',
];
const LEAVE_STAFF = ['hr.leave.approve', 'hr.leave.manage'];
const AP_INBOX = ['approvals.inbox', 'approvals.workflow.manage'];
const COMMS_VIEW = ['comms.announcement.view', 'comms.announcement.manage'];
const FO_VIEW = ['frontoffice.view', 'frontoffice.manage'];
const TR_VIEW = ['transport.view', 'transport.manage'];
const BEH_VIEW = ['welfare.discipline.view', 'welfare.discipline.manage'];
const HEALTH_VIEW = ['welfare.health.view', 'welfare.health.manage'];
const DOC_VIEW = [
  'documents.certificate.view',
  'documents.certificate.issue',
  'documents.certificate.revoke',
];

/**
 * The pages of each module, keyed by the module's sidebar `link`. The sidebar lists them under the open module
 * (instead of a tab bar on every page), filtered by permission.
 */
export const MODULE_PAGES: Readonly<Record<string, readonly NavPage[]>> = {
  '/admissions': [
    {
      label: 'Enquiries',
      link: '/admissions/enquiries',
      permissions: ['admissions.enquiry.manage'],
    },
    { label: 'Applications', link: '/admissions/applications', permissions: ADM_VIEW },
    { label: 'Seats', link: '/admissions/seats', permissions: ADM_VIEW },
    { label: 'Online form', link: '/admissions/form', permissions: ['admissions.setup.manage'] },
  ],
  '/approvals': [
    { label: 'Inbox', link: '/approvals', exact: true, permissions: AP_INBOX },
    { label: 'Requests', link: '/approvals/requests', permissions: AP_INBOX },
    {
      label: 'Workflows',
      link: '/approvals/workflows',
      permissions: ['approvals.workflow.manage'],
    },
    { label: 'Delegations', link: '/approvals/delegations', permissions: AP_INBOX },
  ],
  '/leave': [
    { label: 'My leave', link: '/leave', exact: true, permissions: ['hr.leave.apply'] },
    { label: 'Requests', link: '/leave/requests', permissions: LEAVE_STAFF },
    { label: 'Balances', link: '/leave/balances', permissions: LEAVE_STAFF },
    { label: 'Leave types', link: '/leave/types', permissions: ['hr.leave.manage'] },
  ],
  '/academics': [
    {
      label: 'Classes & sections',
      link: '/academics/classes',
      permissions: ['academics.structure.view'],
    },
    { label: 'Subjects', link: '/academics/subjects', permissions: ['academics.structure.view'] },
    {
      label: 'Curriculum',
      link: '/academics/curriculum',
      permissions: ['academics.structure.view'],
    },
    {
      label: 'Teacher assignments',
      link: '/academics/assignments',
      permissions: ['academics.assignment.manage'],
    },
  ],
  '/attendance': [
    { label: 'Today', link: '/attendance', exact: true, permissions: ATT_VIEW },
    {
      label: 'Mark',
      link: '/attendance/mark',
      permissions: ['attendance.student.manage', 'attendance.section.update'],
    },
    { label: 'Monthly register', link: '/attendance/register', permissions: ATT_VIEW },
    {
      label: 'Staff',
      link: '/attendance/staff',
      permissions: ['attendance.staff.view', 'attendance.staff.manage'],
    },
  ],
  '/timetable': [
    { label: 'Sections', link: '/timetable', exact: true, permissions: TT_VIEW },
    { label: 'Teachers', link: '/timetable/teachers', permissions: TT_VIEW },
    { label: 'Rooms', link: '/timetable/rooms', permissions: TT_VIEW },
    { label: 'Teacher limits', link: '/timetable/limits', permissions: TT_VIEW },
    {
      label: 'Substitutions',
      link: '/timetable/substitutions',
      permissions: [...TT_VIEW, 'timetable.substitution.manage'],
    },
    { label: 'Bell schedules', link: '/timetable/bell-schedules', permissions: TT_VIEW },
  ],
  '/exams': [
    { label: 'Exams', link: '/exams', exact: true, permissions: EX_VIEW },
    {
      label: 'Mark sheets',
      link: '/exams/mark-sheets',
      permissions: ['exams.marks.enter', 'exams.marks.approve', 'exams.exam.manage'],
    },
    {
      label: 'Recheck requests',
      link: '/exams/rechecks',
      permissions: ['exams.marks.enter', 'exams.marks.approve', 'exams.exam.manage'],
    },
    { label: 'Combined results', link: '/exams/combined', permissions: EX_RESULTS },
    { label: 'Cumulative standings', link: '/exams/cumulative', permissions: EX_RESULTS },
    { label: 'Co-scholastic', link: '/exams/co-scholastic', permissions: EX_RESULTS },
    { label: 'Question bank', link: '/exams/questions', permissions: ['exams.questions.manage'] },
    {
      label: 'Question papers',
      link: '/exams/question-papers',
      permissions: ['exams.questions.manage'],
    },
    {
      label: 'Grading setup',
      link: '/exams/setup',
      permissions: [...EX_VIEW, 'exams.setup.manage'],
    },
  ],
  '/learning': [
    {
      label: 'Homework',
      link: '/learning',
      exact: true,
      permissions: [
        'learning.homework.view',
        'learning.homework.assign',
        'learning.homework.manage',
      ],
    },
    {
      label: 'Materials',
      link: '/learning/materials',
      permissions: ['learning.content.view', 'learning.content.assign', 'learning.content.manage'],
    },
    {
      label: 'Quizzes',
      link: '/learning/quizzes',
      permissions: ['learning.content.view', 'learning.content.assign', 'learning.content.manage'],
    },
    {
      label: 'Lesson plans',
      link: '/learning/plans',
      permissions: ['learning.plan.view', 'learning.plan.assign', 'learning.plan.manage'],
    },
    {
      label: 'Syllabus',
      link: '/learning/syllabus',
      permissions: ['learning.plan.view', 'learning.plan.assign', 'learning.plan.manage'],
    },
  ],
  '/learning/my': [
    { label: 'Homework', link: '/learning/my', exact: true },
    { label: 'Materials', link: '/learning/my/materials' },
    { label: 'Quizzes', link: '/learning/my/quizzes' },
  ],
  '/fees': [
    { label: 'Overview', link: '/fees', exact: true, permissions: ['reports.dashboard.view'] },
    { label: 'Collect', link: '/fees/collect', permissions: ['fees.payment.create'] },
    { label: 'Invoices', link: '/fees/invoices', permissions: ['fees.invoice.view'] },
    { label: 'Payments', link: '/fees/payments', permissions: FEE_DESK },
    { label: 'Defaulters', link: '/fees/defaulters', permissions: FEE_DESK },
    { label: 'Generate', link: '/fees/generate', permissions: ['fees.invoice.create'] },
    { label: 'Fee structures', link: '/fees/setup/structures', permissions: ['fees.setup.view'] },
    { label: 'Fee heads', link: '/fees/setup/heads', permissions: ['fees.setup.view'] },
    {
      label: 'Discount types',
      link: '/fees/setup/discount-types',
      permissions: ['fees.setup.view'],
    },
    {
      label: 'Student discounts',
      link: '/fees/discounts',
      permissions: ['fees.discount.create', 'fees.discount.approve', 'fees.invoice.view'],
    },
  ],
  '/payroll': [
    {
      label: 'Salaries',
      link: '/payroll',
      exact: true,
      permissions: ['payroll.salary.view', 'payroll.salary.manage'],
    },
    {
      label: 'Runs',
      link: '/payroll/runs',
      permissions: ['payroll.run.view', 'payroll.run.manage', 'payroll.run.approve'],
    },
    {
      label: 'Loans',
      link: '/payroll/loans',
      permissions: ['payroll.loan.manage', 'payroll.salary.view', 'payroll.salary.manage'],
    },
    {
      label: 'Claims',
      link: '/payroll/claims',
      permissions: ['payroll.claim.manage', 'payroll.claim.approve'],
    },
    { label: 'Tax', link: '/payroll/tax', permissions: PAY_ANY },
    { label: 'Attendance rules', link: '/payroll/attendance-rules', permissions: PAY_ANY },
    { label: 'Schemes', link: '/payroll/schemes', permissions: PAY_ANY },
    { label: 'Payslip options', link: '/payroll/payslip-options', permissions: PAY_ANY },
    {
      label: 'Increments',
      link: '/payroll/increments',
      permissions: ['payroll.salary.view', 'payroll.salary.manage'],
    },
    { label: 'Structures', link: '/payroll/structures', permissions: PAY_ANY },
    { label: 'Components', link: '/payroll/components', permissions: PAY_ANY },
    { label: 'My payslips', link: '/payroll/my', permissions: ['payroll.payslip.own'] },
    { label: 'My claims', link: '/payroll/my-claims', permissions: ['payroll.claim.own'] },
  ],
  '/accounts': [
    { label: 'Chart of accounts', link: '/accounts', exact: true, permissions: ACC_VIEW },
    { label: 'Journals', link: '/accounts/journals', permissions: ACC_VIEW },
    { label: 'Bills', link: '/accounts/bills', permissions: ACC_EXP },
    { label: 'Other income', link: '/accounts/income', permissions: ACC_EXP },
    { label: 'Vendors', link: '/accounts/vendors', permissions: ACC_EXP },
    { label: 'Bank & cash', link: '/accounts/money', permissions: ACC_EXP },
    { label: 'Ledger', link: '/accounts/ledger', permissions: ACC_VIEW },
    { label: 'Trial balance', link: '/accounts/trial-balance', permissions: ACC_VIEW },
    { label: 'Reports', link: '/accounts/reports', permissions: ACC_VIEW },
    { label: 'Budgets', link: '/accounts/budgets', permissions: ACC_VIEW },
    { label: 'Reconcile', link: '/accounts/reconcile', permissions: ACC_VIEW },
    { label: 'Fiscal years', link: '/accounts/fiscal-years', permissions: ACC_VIEW },
  ],
  '/communication': [
    { label: 'Notices', link: '/communication', exact: true, permissions: COMMS_VIEW },
    {
      label: 'Templates',
      link: '/communication/templates',
      permissions: ['comms.template.manage'],
    },
    {
      label: 'Delivery log',
      link: '/communication/deliveries',
      permissions: ['comms.delivery.view'],
    },
  ],
  '/library': [
    { label: 'Desk', link: '/library/desk', permissions: ['library.circulation.manage'] },
    {
      label: 'Catalog',
      link: '/library/books',
      permissions: ['library.catalog.view', 'library.catalog.manage'],
    },
    { label: 'Loans', link: '/library/loans', permissions: ['library.circulation.manage'] },
    {
      label: 'Reservations',
      link: '/library/reservations',
      permissions: ['library.circulation.manage'],
    },
  ],
  '/transport': [
    {
      label: 'Routes',
      link: '/transport/routes',
      permissions: [...TR_VIEW, 'transport.assign', 'transport.boarding.mark'],
    },
    { label: 'Riders', link: '/transport/riders', permissions: [...TR_VIEW, 'transport.assign'] },
    {
      label: 'Boarding',
      link: '/transport/boarding',
      permissions: ['transport.boarding.mark', 'transport.assign'],
    },
    { label: 'Vehicles', link: '/transport/vehicles', permissions: TR_VIEW },
    { label: 'Crew', link: '/transport/crew', permissions: TR_VIEW },
  ],
  '/hostel': [
    { label: 'Hostels', link: '/hostel', exact: true },
    { label: 'Residents', link: '/hostel/residents' },
    { label: 'Visitors', link: '/hostel/visitors' },
    { label: 'Out-passes', link: '/hostel/outpasses' },
  ],
  '/inventory': [
    { label: 'Items', link: '/inventory', exact: true },
    { label: 'Stock entries', link: '/inventory/entries' },
    { label: 'Purchase orders', link: '/inventory/purchase-orders' },
    { label: 'Store sales', link: '/inventory/sales' },
    { label: 'Fixed assets', link: '/inventory/assets' },
    { label: 'Stores', link: '/inventory/stores' },
    { label: 'Setup', link: '/inventory/setup' },
  ],
  '/front-office': [
    { label: 'Visitors', link: '/front-office/visitors', permissions: FO_VIEW },
    {
      label: 'Gate passes',
      link: '/front-office/gate-passes',
      permissions: [...FO_VIEW, 'frontoffice.gatepass.issue', 'frontoffice.gatepass.override'],
    },
    { label: 'Post', link: '/front-office/post', permissions: FO_VIEW },
    { label: 'Calls', link: '/front-office/calls', permissions: FO_VIEW },
    {
      label: 'Complaints',
      link: '/front-office/complaints',
      permissions: ['frontoffice.complaint.view', 'frontoffice.complaint.manage'],
    },
  ],
  '/health': [
    {
      label: 'Infirmary',
      link: '/health/infirmary',
      permissions: [...HEALTH_VIEW, 'welfare.infirmary.record'],
    },
    {
      label: 'Allergies & conditions',
      link: '/health/alerts',
      permissions: ['students.student.view', ...HEALTH_VIEW],
    },
  ],
  '/behaviour': [
    {
      label: 'Incidents',
      link: '/behaviour/incidents',
      permissions: [...BEH_VIEW, 'welfare.discipline.report'],
    },
    {
      label: 'Points',
      link: '/behaviour/points',
      permissions: [...BEH_VIEW, 'welfare.behaviour.award'],
    },
  ],
  '/documents': [
    { label: 'Issued register', link: '/documents/issued', permissions: DOC_VIEW },
    {
      label: 'Templates',
      link: '/documents/templates',
      permissions: ['documents.template.manage', 'documents.certificate.issue'],
    },
  ],
  '/settings/users': [
    { label: 'Users', link: '/settings/users', permissions: ['iam.user.view'] },
    { label: 'Roles & permissions', link: '/settings/roles', permissions: ['iam.role.view'] },
    { label: 'Audit log', link: '/settings/audit-log', permissions: ['iam.audit.view'] },
  ],
};
