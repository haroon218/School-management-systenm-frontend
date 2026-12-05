/** Student health permissions (M21, D065). */
export const VIEW = ['welfare.health.view', 'welfare.health.manage'];
export const MANAGE = ['welfare.health.manage'];
export const RECORD = ['welfare.infirmary.record'];
/** The infirmary log is readable by health viewers and by whoever records visits. */
export const LOG = [...VIEW, ...RECORD];
/** The allergy list is safety information: anyone who can open students sees it. */
export const ALERTS = ['students.student.view', ...VIEW];
