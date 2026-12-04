import { TestBed } from '@angular/core/testing';
import { TenantContext } from '../../core/auth/tenant-context';
import { MoneyPipe } from './money.pipe';

describe('MoneyPipe', () => {
  function pipe(currency = 'USD', locale = 'en-US') {
    const ctx = TestBed.inject(TenantContext);
    ctx.tenant.set({ id: 't', slug: 's', name: 'S', currency, locale, timezone: 'UTC' });
    return TestBed.runInInjectionContext(() => new MoneyPipe());
  }

  it('formats minor units in tenant currency', () => {
    expect(pipe().transform(250_000)).toBe('$2,500');
    expect(pipe().transform(1999)).toBe('$19.99');
    expect(pipe().transform(2_958_750)).toBe('$29,587.50');
  });

  it('supports compact notation and nulls', () => {
    expect(pipe().transform(250_000_00, { compact: true })).toBe('$250K');
    expect(pipe().transform(null)).toBe('—');
  });
});
