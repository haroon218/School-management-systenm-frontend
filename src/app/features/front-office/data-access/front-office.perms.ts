/** Front office permissions (M20, D063). */
export const VIEW = ['frontoffice.view', 'frontoffice.manage'];
export const MANAGE = ['frontoffice.manage'];
export const ISSUE = ['frontoffice.gatepass.issue', 'frontoffice.gatepass.override'];
export const OVERRIDE = 'frontoffice.gatepass.override';
/** Gate passes are readable by viewers and by whoever issues them. */
export const PASSES = [...VIEW, ...ISSUE];
