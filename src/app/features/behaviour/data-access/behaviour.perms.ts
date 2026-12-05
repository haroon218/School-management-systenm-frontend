/** Discipline and behaviour permissions (M21, D066). */
export const VIEW = ['welfare.discipline.view', 'welfare.discipline.manage'];
export const REPORT = ['welfare.discipline.report', 'welfare.discipline.manage'];
export const MANAGE = ['welfare.discipline.manage'];
export const AWARD = ['welfare.behaviour.award', 'welfare.discipline.manage'];
/** The incident register: viewers, and reporters (who see their own reports). */
export const REGISTER = [...VIEW, 'welfare.discipline.report'];
/** Points log and class board. */
export const POINTS = [...VIEW, 'welfare.behaviour.award'];
