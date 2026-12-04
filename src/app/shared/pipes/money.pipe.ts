import { Pipe, PipeTransform, inject } from '@angular/core';
import { TenantContext } from '../../core/auth/tenant-context';

/**
 * Formats integer minor units (API `*_minor`) in the tenant currency.
 *   {{ invoice.net_minor | money }}            → "Rs 25,000"
 *   {{ 250000 | money: { compact: true } }}    → "Rs 2.5K"
 * Never do money maths in the UI with floats — the backend sends computed totals.
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  private readonly tenant = inject(TenantContext);

  transform(
    minor: number | null | undefined,
    opts: { compact?: boolean; currency?: string } = {},
  ): string {
    if (minor === null || minor === undefined) return '—';
    const currency = opts.currency ?? this.tenant.currency();
    const fmt = new Intl.NumberFormat(this.tenant.locale(), {
      style: 'currency',
      currency,
      notation: opts.compact ? 'compact' : 'standard',
      maximumFractionDigits: opts.compact ? 1 : 2,
      // Whole amounts show no decimals; anything else shows both ("29,587.50", not "29,587.5").
      minimumFractionDigits: !opts.compact && minor % 100 !== 0 ? 2 : 0,
    });
    return fmt.format(minor / 100);
  }
}
