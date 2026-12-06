/** Inventory permissions (M19, D072). */
export const MANAGE = ['inventory.manage'];
export const STOCK = ['inventory.stock'];
export const PURCHASE = ['inventory.purchase'];
export const SELL = ['inventory.sell'];
export const ASSETS = ['inventory.assets'];
export const VIEW = ['inventory.view', ...MANAGE, ...STOCK, ...PURCHASE, ...SELL, ...ASSETS];
