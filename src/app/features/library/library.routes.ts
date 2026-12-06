import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { permissionGuard } from '../../core/auth/guards';
import { CATALOG_VIEW, DESK } from './data-access/library.perms';

/** `/library` opens the desk for librarians, the catalog for everyone else. */
function landing(): string {
  const auth = inject(AuthService);
  if (auth.canAny(DESK)) return 'desk';
  return auth.canAny(CATALOG_VIEW) ? 'books' : '/forbidden';
}

/** Library (M16): catalog (4.1, D059) and circulation (4.2, D060). */
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: landing },
  {
    path: 'desk',
    title: 'Circulation desk',
    canMatch: [permissionGuard],
    data: { permissions: DESK },
    loadComponent: () => import('./pages/desk.page').then((m) => m.DeskPage),
  },
  {
    path: 'books',
    title: 'Catalog',
    canMatch: [permissionGuard],
    data: { permissions: CATALOG_VIEW },
    loadComponent: () => import('./pages/catalog.page').then((m) => m.CatalogPage),
  },
  {
    path: 'books/:id',
    title: 'Book',
    canMatch: [permissionGuard],
    data: { permissions: CATALOG_VIEW },
    loadComponent: () => import('./pages/book.page').then((m) => m.BookPage),
  },
  {
    path: 'loans',
    title: 'Loans',
    canMatch: [permissionGuard],
    data: { permissions: DESK },
    loadComponent: () => import('./pages/loans.page').then((m) => m.LoansPage),
  },
  {
    path: 'reservations',
    title: 'Reservations',
    canMatch: [permissionGuard],
    data: { permissions: DESK },
    loadComponent: () => import('./pages/reservations.page').then((m) => m.ReservationsPage),
  },
  // Families: the backend limits this to their own children; no permission needed.
  {
    path: 'my',
    title: 'Library',
    loadComponent: () => import('./pages/my-library.page').then((m) => m.MyLibraryPage),
  },
];

export default routes;
