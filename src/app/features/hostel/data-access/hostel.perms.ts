/** Hostel permissions (M18, D070). */
export const MANAGE = ['hostel.manage'];
export const ALLOCATE = ['hostel.allocate'];
export const VIEW = ['hostel.view', ...MANAGE, ...ALLOCATE];
