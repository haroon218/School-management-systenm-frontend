import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {
  RouteReuseStrategy,
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { IonicRouteStrategy, Platform, provideIonicAngular } from '@ionic/angular';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { registerIcons } from './core/icons';
import { setupNative } from './core/native';
import { Session } from './core/session';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideIonicAngular({ mode: 'ios', swipeBackEnabled: true }),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideAppInitializer(async () => {
      registerIcons();
      const router = inject(Router);
      const platform = inject(Platform);
      await inject(Session).restore();
      void setupNative(platform, () => router.url);
    }),
  ],
};
