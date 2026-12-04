import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiMenu,
  UiMenuItem,
  UiPageHeader,
  type TableColumn,
} from '../../../shared/ui';
import {
  DiscountTypeDrawer,
  type DiscountTypeDrawerData,
} from '../components/discount-type.drawer';
import { FeesNav } from '../components/fees-nav';
import { DiscountTypesStore } from '../data-access/discount-types.store';
import {
  FEES_ERRORS,
  RULE_LABEL,
  type DiscountType,
  discountValue,
} from '../data-access/fees.models';

/** /fees/setup/discount-types — scholarships, sibling and staff-child concessions, early-payment discounts. */
@Component({
  selector: 'app-discount-types-page',
  imports: [
    CdkMenuTrigger,
    FeesNav,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiMenu,
    UiMenuItem,
    UiPageHeader,
  ],
  providers: [DiscountTypesStore, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Fee setup"
      description="Discount types are shared by every branch. Automatic rules apply when invoices are generated."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Discount types' }]"
    >
      <button uiButton icon="plus" (click)="open()" *hasPermission="'fees.setup.manage'">
        Add discount type
      </button>
    </ui-page-header>
    <app-fees-nav />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load discount types"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="store.types()" [loading]="store.loading()">
          <ng-template uiCell="name" let-row>
            <p class="font-medium text-fg">{{ t(row).name }}</p>
            <p class="text-xs text-fg-muted">{{ t(row).code }}</p>
          </ng-template>
          <ng-template uiCell="rule" let-row>
            <span class="text-fg">{{ ruleLabel[t(row).rule] }}</span>
            @if (detail(t(row)); as d) {
              <p class="text-xs text-fg-muted">{{ d }}</p>
            }
          </ng-template>
          <ng-template uiCell="kind" let-row>
            <span class="tabular-nums text-fg">{{ value(t(row)) }}</span>
            @if (t(row).max_amount_minor) {
              <p class="text-xs text-fg-muted">up to {{ money(t(row).max_amount_minor!) }}</p>
            }
          </ng-template>
          <ng-template uiCell="is_active" let-row>
            <div class="flex flex-wrap gap-1">
              @if (!t(row).is_active) {
                <ui-badge>Inactive</ui-badge>
              }
              @if (t(row).requires_approval) {
                <ui-badge tone="warning">Needs approval</ui-badge>
              }
              @if (t(row).applies_to_fee_head_ids.length) {
                <ui-badge tone="info">{{ headNames(t(row)) }}</ui-badge>
              }
            </div>
          </ng-template>
          <ng-template uiCell="id" let-row>
            <ng-container *hasPermission="'fees.setup.manage'">
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="ellipsis"
                [attr.aria-label]="'Actions for ' + t(row).name"
                [cdkMenuTriggerFor]="menu"
              ></button>
              <ng-template #menu>
                <ui-menu>
                  <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="open(t(row))">
                    Edit
                  </button>
                  <button
                    uiMenuItem
                    icon="trash"
                    tone="danger"
                    (cdkMenuItemTriggered)="remove(t(row))"
                  >
                    Delete
                  </button>
                </ui-menu>
              </ng-template>
            </ng-container>
          </ng-template>
          <ui-empty-state
            empty
            icon="receipt"
            title="No discount types yet"
            description="Add scholarships, sibling or staff-child concessions."
          >
            <button uiButton icon="plus" (click)="open()" *hasPermission="'fees.setup.manage'">
              Add discount type
            </button>
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class DiscountTypesPage {
  protected readonly store = inject(DiscountTypesStore);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly moneyPipe = inject(MoneyPipe);
  protected readonly ruleLabel = RULE_LABEL;
  protected readonly columns: TableColumn<DiscountType>[] = [
    { key: 'name', header: 'Discount' },
    { key: 'rule', header: 'Applies', class: 'hidden sm:table-cell' },
    { key: 'kind', header: 'Value' },
    { key: 'is_active', header: '', class: 'hidden md:table-cell' },
    { key: 'id', header: '', class: 'w-14', align: 'right' },
  ];

  protected t(row: unknown): DiscountType {
    return row as DiscountType;
  }

  protected money(minor: number): string {
    return this.moneyPipe.transform(minor);
  }

  protected value(d: DiscountType): string {
    return discountValue(d, (m) => this.money(m));
  }

  protected detail(d: DiscountType): string | null {
    const c = (d.rule_config ?? {}) as Record<string, unknown>;
    if (d.rule === 'category')
      return ((c['categories'] as string[]) ?? []).map((x) => x.replace(/_/g, ' ')).join(', ');
    if (d.rule === 'early_payment') return `Paid ${c['days_before_due'] ?? 0} days before due`;
    return null;
  }

  protected headNames(d: DiscountType): string {
    const names = d.applies_to_fee_head_ids.map(
      (id) => this.store.heads().find((h) => h.id === id)?.name ?? '—',
    );
    return names.length > 2
      ? `${names.slice(0, 2).join(', ')} +${names.length - 2}`
      : names.join(', ');
  }

  protected open(type?: DiscountType): void {
    this.drawer
      .open<boolean, DiscountTypeDrawerData, DiscountTypeDrawer>(
        DiscountTypeDrawer,
        {
          type,
          heads: this.store.heads(),
          save: (input) => this.store.save(type?.id ?? null, input),
        },
        '34rem',
      )
      .closed.subscribe(
        (ok) => ok && this.toast.success(type ? 'Discount type saved' : 'Discount type added'),
      );
  }

  protected async remove(type: DiscountType): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${type.name}?`,
      message:
        'Types with approved or pending student discounts can’t be deleted; deactivate them instead.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.remove(type.id);
      this.toast.success('Discount type deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not delete the discount type.');
    }
  }
}
