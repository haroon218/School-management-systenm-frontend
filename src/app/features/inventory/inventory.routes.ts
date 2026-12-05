import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { VIEW } from './data-access/inventory.perms';

/** Inventory (M19): items, stores and stock entries (4.12a, D072); purchase orders (4.12b, D073). */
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
  page('purchase-orders/:id', 'Purchase order', () =>
    import('./pages/order.page').then((m) => m.OrderPage),
  ),
];

export default routes;
