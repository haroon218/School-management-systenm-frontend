import type { UserType } from '../auth/auth.models';
import type { IconName } from '../../shared/ui/icon/icons';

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
        permissions: ['reports.dashboard.view'],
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
