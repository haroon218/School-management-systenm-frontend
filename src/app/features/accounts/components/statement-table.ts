import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import type { StatementSection } from '../data-access/reports.models';

/** One section of a financial statement: the account tree with amounts, and its total. */
@Component({
  selector: 'app-statement-table',
  imports: [MoneyPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <table class="w-full text-sm" [attr.aria-label]="title()">
      <thead>
        <tr class="border-b border-border">
          <th scope="col" class="px-4 py-2 text-left font-semibold text-fg">{{ title() }}</th>
          <th scope="col" class="px-4 py-2 text-right text-xs font-medium text-fg-muted">Amount</th>
        </tr>
      </thead>
      <tbody>
        @for (r of section().rows; track r.account_id) {
          <tr class="border-b border-border" [attr.data-code]="r.code">
            <td class="px-4 py-1.5" [style.padding-left.rem]="1 + r.depth * 1.25">
              @if (r.is_group) {
                <span class="font-medium text-fg">{{ r.name }}</span>
              } @else {
                <a
                  class="text-fg hover:text-primary-600 hover:underline"
                  routerLink="/accounts/ledger"
                  [queryParams]="{ account: r.account_id }"
                  >{{ r.code }} · {{ r.name }}</a
                >
              }
            </td>
            <td
              class="px-4 py-1.5 text-right tabular-nums"
              [class]="r.is_group ? 'font-medium text-fg' : 'text-fg'"
            >
              {{ r.amount_minor | money }}
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="2" class="px-4 py-3 text-fg-muted">Nothing posted.</td>
          </tr>
        }
        @for (x of extra(); track x.label) {
          <tr class="border-b border-border">
            <td class="px-4 py-1.5 text-fg">{{ x.label }}</td>
            <td class="px-4 py-1.5 text-right text-fg tabular-nums">{{ x.amount | money }}</td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr class="bg-surface-2 font-semibold text-fg">
          <td class="px-4 py-2">Total {{ title().toLowerCase() }}</td>
          <td
            class="px-4 py-2 text-right tabular-nums"
            [attr.data-testid]="'total-' + section().type"
          >
            {{ total() ?? section().total_minor | money }}
          </td>
        </tr>
      </tfoot>
    </table>
  `,
})
export class StatementTable {
  readonly title = input.required<string>();
  readonly section = input.required<StatementSection>();
  /** Rows added after the accounts (e.g. the unclosed surplus under equity). */
  readonly extra = input<{ label: string; amount: number }[]>([]);
  /** Overrides the section total (when extra rows add to it). */
  readonly total = input<number>();
}
