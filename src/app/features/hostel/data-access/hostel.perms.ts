/** Hostel permissions (M18, D070, D071). */
export const MANAGE = ['hostel.manage'];
export const ALLOCATE = ['hostel.allocate'];
export const VISITORS = ['hostel.visitor.log'];
export const OUTPASSES = ['hostel.outpass.manage'];
export const VIEW = ['hostel.view', ...MANAGE, ...ALLOCATE, ...VISITORS, ...OUTPASSES];
/** Who can read the visitor log / out-passes. */
export const VISITORS_VIEW = ['hostel.view', ...VISITORS];
export const OUTPASSES_VIEW = ['hostel.view', ...OUTPASSES];
