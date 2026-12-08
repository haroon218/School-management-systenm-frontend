import { Routes } from '@angular/router';
import { signedIn, signedOut } from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'tabs/home' },
  {
    path: 'login',
    canMatch: [signedOut],
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'tabs',
    canMatch: [signedIn],
    loadComponent: () => import('./pages/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        loadComponent: () => import('./pages/home.page').then((m) => m.HomePage),
      },
      {
        path: 'home/attendance',
        loadComponent: () => import('./pages/attendance.page').then((m) => m.AttendancePage),
      },
      {
        path: 'home/timetable',
        loadComponent: () => import('./pages/timetable.page').then((m) => m.TimetablePage),
      },
      {
        path: 'home/exams',
        loadComponent: () => import('./pages/exams.page').then((m) => m.ExamsPage),
      },
      {
        path: 'home/results',
        loadComponent: () => import('./pages/results.page').then((m) => m.ResultsPage),
      },
      {
        path: 'home/results/transcript',
        loadComponent: () => import('./pages/transcript.page').then((m) => m.TranscriptPage),
      },
      {
        path: 'home/results/:id',
        loadComponent: () => import('./pages/result.page').then((m) => m.ResultPage),
      },
      {
        path: 'home/homework',
        loadComponent: () => import('./pages/homework.page').then((m) => m.HomeworkPage),
      },
      {
        path: 'home/homework/:id',
        loadComponent: () => import('./pages/homework-item.page').then((m) => m.HomeworkItemPage),
      },
      {
        path: 'home/materials',
        loadComponent: () => import('./pages/materials.page').then((m) => m.MaterialsPage),
      },
      {
        path: 'home/transport',
        loadComponent: () => import('./pages/transport.page').then((m) => m.TransportPage),
      },
      {
        path: 'home/library',
        loadComponent: () => import('./pages/library.page').then((m) => m.LibraryPage),
      },
      {
        path: 'home/events',
        loadComponent: () => import('./pages/events.page').then((m) => m.EventsPage),
      },
      {
        path: 'home/events/:id',
        loadComponent: () => import('./pages/event.page').then((m) => m.EventPage),
      },
      {
        path: 'home/health',
        loadComponent: () => import('./pages/health.page').then((m) => m.HealthPage),
      },
      {
        path: 'home/behaviour',
        loadComponent: () => import('./pages/behaviour.page').then((m) => m.BehaviourPage),
      },
      {
        path: 'fees/purchases',
        loadComponent: () => import('./pages/purchases.page').then((m) => m.PurchasesPage),
      },
      {
        path: 'fees',
        loadComponent: () => import('./pages/fees.page').then((m) => m.FeesPage),
      },
      {
        path: 'fees/invoices/:id',
        loadComponent: () => import('./pages/invoice.page').then((m) => m.InvoicePage),
      },
      {
        path: 'fees/receipts/:id',
        loadComponent: () => import('./pages/receipt.page').then((m) => m.ReceiptPage),
      },
      {
        path: 'notices',
        loadComponent: () => import('./pages/notices.page').then((m) => m.NoticesPage),
      },
      {
        path: 'notices/:id',
        loadComponent: () => import('./pages/notice.page').then((m) => m.NoticePage),
      },
      {
        path: 'messages',
        loadComponent: () => import('./pages/messages.page').then((m) => m.MessagesPage),
      },
      {
        path: 'messages/new',
        loadComponent: () => import('./pages/new-message.page').then((m) => m.NewMessagePage),
      },
      {
        path: 'messages/:id',
        loadComponent: () => import('./pages/thread.page').then((m) => m.ThreadPage),
      },
      {
        path: 'more/notifications',
        loadComponent: () => import('./pages/notifications.page').then((m) => m.NotificationsPage),
      },
      {
        path: 'more',
        loadComponent: () => import('./pages/more.page').then((m) => m.MorePage),
      },
    ],
  },
  { path: '**', redirectTo: 'tabs/home' },
];
