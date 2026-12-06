import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { DEMO_ME } from './demo-session';
import { TenantContext } from './tenant-context';

describe('AuthService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('logs in, loads /me and exposes permissions + tenant context', async () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);

    const done = auth.login({ login: 'a@b.c', password: 'password1' });
    http
      .expectOne((r) => r.url.endsWith('/auth/login'))
      .flush({ data: { access_token: 'tok', expires_in: 900 } });
    await Promise.resolve();
    const me = http.expectOne((r) => r.url.endsWith('/me'));
    expect(me.request.headers.get('Authorization')).toBeNull(); // interceptor not registered in this test
    me.flush({ data: DEMO_ME });
    await done;

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.token).toBe('tok');
    expect(auth.can('fees.invoice.view')).toBe(true);
    expect(auth.can('platform.tenant.manage')).toBe(false);
    expect(auth.canAny([])).toBe(true);
    expect(TestBed.inject(TenantContext).branch()?.is_main).toBe(true);
  });

  it('restore() stays signed out when refresh fails', async () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    const p = auth.restore();
    http
      .expectOne((r) => r.url.endsWith('/auth/refresh'))
      .flush({ code: 'invalid_token' }, { status: 401, statusText: 'Unauthorized' });
    await p;
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.token).toBeNull();
  });

  it('startSession() adopts sign-up tokens and copes with a tenant-less (platform) /me', async () => {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    const done = auth.startSession({ access_token: 'signup-tok', expires_in: 900 });
    http.expectOne((r) => r.url.endsWith('/me')).flush({ data: { ...DEMO_ME, tenant: null } });
    await done;
    expect(auth.token).toBe('signup-tok');
    expect(auth.isAuthenticated()).toBe(true);
    expect(TestBed.inject(TenantContext).tenant()).toBeNull();
  });

  it('a support session never refreshes and ends without signing the admin out', async () => {
    TestBed.inject(Router).resetConfig([{ path: '**', children: [] }]);
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    const done = auth.startSession({ access_token: 'imp-tok', expires_in: 900 });
    http
      .expectOne((r) => r.url.endsWith('/me'))
      .flush({
        data: {
          ...DEMO_ME,
          impersonation: { by: 'Pat Platform', ends_at: '2026-12-06T12:00:00Z' },
        },
      });
    await done;
    expect(auth.impersonating()).toBe(true);
    expect(await auth.refresh()).toBe(false);
    http.expectNone((r) => r.url.endsWith('/auth/refresh'));

    const out = auth.logout();
    http
      .expectOne((r) => r.url.endsWith('/impersonation/end'))
      .flush(null, { status: 204, statusText: '' });
    await out;
    http.expectNone((r) => r.url.endsWith('/auth/logout'));
    expect(auth.isAuthenticated()).toBe(false);
  });
});
