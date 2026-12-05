/** Front office permissions (M20, D063/D064). */
export const VIEW = ['frontoffice.view', 'frontoffice.manage'];
export const MANAGE = ['frontoffice.manage'];
export const ISSUE = ['frontoffice.gatepass.issue', 'frontoffice.gatepass.override'];
export const OVERRIDE = 'frontoffice.gatepass.override';
/** Gate passes are readable by viewers and by whoever issues them. */
export const PASSES = [...VIEW, ...ISSUE];
/** Complaints (D064): see the register, log on someone's behalf, work them. */
export const COMPLAINTS = ['frontoffice.complaint.view', 'frontoffice.complaint.manage'];
export const LOG_COMPLAINT = ['frontoffice.complaint.log', 'frontoffice.complaint.manage'];
export const WORK_COMPLAINT = ['frontoffice.complaint.manage'];
