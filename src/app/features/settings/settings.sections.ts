import type { IconName } from '../../shared/ui';

/** The cards on the /settings hub, in display order. */
export interface SettingsSection {
  title: string;
  description: string;
  icon: IconName;
  link: string;
  permissions: string[];
  /** Not built yet: shown greyed out so admins know it's coming. */
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    title: 'School profile',
    description: 'Name, logo, brand colour, contact details and region.',
    icon: 'school',
    link: '/settings/school',
    permissions: ['school.profile.update'],
  },
  {
    title: 'Plan & billing',
    description: 'Your plan, renewal date, and usage against its limits.',
    icon: 'wallet',
    link: '/settings/subscription',
    permissions: ['school.subscription.view'],
  },
  {
    title: 'Branches',
    description: 'Campuses of your school, each with its own years and data.',
    icon: 'landmark',
    link: '/settings/branches',
    permissions: ['school.branch.view'],
  },
  {
    title: 'Academic years & terms',
    description: 'Session dates, terms, and the year-end rollover.',
    icon: 'calendar-check',
    link: '/settings/academic-years',
    permissions: ['school.academic_year.view'],
  },
  {
    title: 'Calendar & holidays',
    description: 'Holidays, events and weekly offs used by attendance and fees.',
    icon: 'calendar',
    link: '/settings/calendar',
    permissions: ['school.calendar.manage'],
  },
  {
    title: 'Infrastructure',
    description: 'Buildings, rooms, departments and designations.',
    icon: 'home',
    link: '/settings/infrastructure',
    permissions: ['school.infrastructure.manage'],
  },
  {
    title: 'Preferences & numbering',
    description: 'Attendance mode, late fees, grading and number formats.',
    icon: 'settings',
    link: '/settings/preferences',
    permissions: ['school.settings.manage'],
  },
  {
    title: 'Custom fields',
    description: 'Extra fields on student, guardian and staff records.',
    icon: 'clipboard',
    link: '/settings/custom-fields',
    permissions: ['school.settings.manage'],
  },
  {
    title: 'Users & roles',
    description: 'Invite people and decide what each role can do.',
    icon: 'shield',
    link: '/settings/users',
    permissions: ['iam.user.view'],
  },
  {
    title: 'Audit log',
    description: 'Who changed what, and when.',
    icon: 'file-text',
    link: '/settings/audit-log',
    permissions: ['iam.audit.view'],
  },
];

/** Every permission that opens at least one settings section (used by the route guard and nav). */
export const SETTINGS_PERMISSIONS = [...new Set(SETTINGS_SECTIONS.flatMap((s) => s.permissions))];
