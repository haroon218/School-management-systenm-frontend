/** Library permissions (M16, D059/D060). */
export const CATALOG_MANAGE = ['library.catalog.manage'];
export const CATALOG_VIEW = ['library.catalog.view', ...CATALOG_MANAGE];
export const DESK = ['library.circulation.manage'];
export const ANY = [...CATALOG_VIEW, ...DESK];
