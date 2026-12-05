/** Transport permissions (M17, D061/D062). */
export const MANAGE = ['transport.manage'];
export const VIEW = ['transport.view', ...MANAGE];
export const ASSIGN = ['transport.assign'];
export const BOARD = ['transport.boarding.mark', ...ASSIGN];
/** Who can open the route list (the backend lets riders and boarding staff read routes). */
export const ROUTES = [...VIEW, ...ASSIGN, 'transport.boarding.mark'];
export const RIDERS = [...VIEW, ...ASSIGN];
