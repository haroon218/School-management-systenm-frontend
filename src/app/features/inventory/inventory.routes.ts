import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { ASSETS, VIEW } from './data-access/inventory.perms';

/** Inventory (M19): items, stores and stock entries (4.12a, D072); purchase orders (4.12b, D073); store sales (4.13, D074);
 * fixed assets (4.14, D075). */
const page = (path: string, title: string, load: Routes[number]['loadComponent']) => ({
  path,
  title,
  canMatch: [permissionGuard],
  data: { permissions: VIEW },
  loadComponent: load,
});

const routes: Routes = [
  {
    ...page('', 'Inventory', () => import('./pages/items.page').then((m) => m.ItemsPage)),
    pathMatch: 'full',
  },
  page('entries', 'Stock entries', () => import('./pages/entries.page').then((m) => m.EntriesPage)),
  page('stores', 'Stores', () => import('./pages/stores.page').then((m) => m.StoresPage)),
  page('setup', 'Inventory setup', () => import('./pages/setup.page').then((m) => m.SetupPage)),
  page('items/:id', 'Item', () => import('./pages/item.page').then((m) => m.ItemPage)),
  page('purchase-orders', 'Purchase orders', () =>
    import('./pages/orders.page').then((m) => m.OrdersPage),
  ),
  page('sales', 'Store sales', () => import('./pages/sales.page').then((m) => m.SalesPage)),
  {
    ...page('assets', 'Fixed assets', () =>
      import('./pages/assets.page').then((m) => m.AssetsPage),
    ),
    data: { permissions: ASSETS },
  },
  {
    ...page('assets/:id', 'Asset', () => import('./pages/asset.page').then((m) => m.AssetPage)),
    data: { permissions: ASSETS },
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'School store',
    loadComponent: () => import('./pages/my-store.page').then((m) => m.MyStorePage),
  },
  page('purchase-orders/:id', 'Purchase order', () =>
    import('./pages/order.page').then((m) => m.OrderPage),
  ),
];

export default routes;
