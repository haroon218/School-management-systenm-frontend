import { Pipe, type PipeTransform, inject } from '@angular/core';
import { Session } from './session';

/** Formats integer minor units in a currency and locale ("Rs 25,000"; decimals only when there are any). */
export function formatMoney(minor: number, currency = 'PKR', locale = 'en-PK'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: minor % 100 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

/** `{{ x.balance_minor | money }}` in the school's currency. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  private readonly session = inject(Session);

  transform(minor: number | null | undefined): string {
    if (minor === null || minor === undefined) return '—';
    const t = this.session.me()?.tenant;
    return formatMoney(minor, t?.currency, t?.locale);
  }
}
