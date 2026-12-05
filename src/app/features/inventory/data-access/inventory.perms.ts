/** Inventory permissions (M19, D072). */
export const MANAGE = ['inventory.manage'];
export const STOCK = ['inventory.stock'];
export const VIEW = ['inventory.view', ...MANAGE, ...STOCK];
