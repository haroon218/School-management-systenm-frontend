import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { AuthApi, SLUG_PATTERN, slugify } from './auth.api';

describe('slugify', () => {
  it.each([
    ['Green Valley School', 'green-valley-school'],
    ['  St. Mary’s High!! ', 'st-mary-s-high'],
    ['École Née', 'ecole-nee'],
    ['---', ''],
  ])('%s → %s', (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it('never exceeds 40 chars or ends with a hyphen', () => {
    const s = slugify('The Very Long International School of Science and Technology');
    expect(s.length).toBeLessThanOrEqual(40);
    expect(s.endsWith('-')).toBe(false);
    expect(SLUG_PATTERN.test(s)).toBe(true);
  });
});

describe('AuthApi', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );

  it('signs up with credentials (refresh cookie) and silences global error toasts', async () => {
    const api = TestBed.inject(AuthApi);
    const http = TestBed.inject(HttpTestingController);
    const res = firstValueFrom(
      api.signup({
        school_name: 'Green Valley',
        slug: 'green-valley',
        owner_name: 'Ayesha',
        email: 'a@b.co',
        password: 'password1',
        country: 'PK',
        currency: 'PKR',
        timezone: 'Asia/Karachi',
      }),
    );
    const req = http.expectOne((r) => r.url.endsWith('/public/signup'));
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.context.get(SILENT_ERRORS)).toBe(true);
    req.flush({
      data: {
        access_token: 't',
        expires_in: 900,
        tenant: { id: '1', slug: 'green-valley', name: 'Green Valley' },
      },
    });
    expect((await res).tenant.slug).toBe('green-valley');
  });

  it('checks slug availability via a query param', async () => {
    const api = TestBed.inject(AuthApi);
    const http = TestBed.inject(HttpTestingController);
    const res = firstValueFrom(api.checkSlug('green-valley'));
    const req = http.expectOne((r) => r.url.endsWith('/public/slug-available'));
    expect(req.request.params.get('slug')).toBe('green-valley');
    req.flush({ data: { slug: 'green-valley', available: false, reason: 'taken' } });
    expect(await res).toEqual({ slug: 'green-valley', available: false, reason: 'taken' });
  });
});

describe('regions', () => {
  it('always offers the browser time zone it guesses', async () => {
    const { guessRegion, timeZones } = await import('./regions');
    expect(timeZones()).toContain(guessRegion().timezone);
    expect(timeZones()).toContain('UTC');
  });
});
