import { CdkMenuTrigger } from '@angular/cdk/menu';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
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
  UiTabs,
  type TabItem,
  type TableColumn,
} from '../../../shared/ui';
import {
  DecideDialog,
  type DecideAction,
  type DecideDialogData,
} from '../components/decide.dialog';
import { FeesNav } from '../components/fees-nav';
import { GrantDrawer, type GrantDrawerData } from '../components/grant.drawer';
import {
  DISCOUNT_STATUS,
  type DiscountStatus,
  type StudentDiscount,
} from '../data-access/fees.models';
import { StudentDiscountsStore } from '../data-access/student-discounts.store';

const TAB_ORDER: (DiscountStatus | 'all')[] = ['pending', 'approved', 'rejected', 'revoked', 'all'];

/** /fees/discounts — discounts granted to individual students this year, and their approval. */
@Component({
  selector: 'app-student-discounts-page',
  imports: [
    CdkMenuTrigger,
    DatePipe,
    FeesNav,
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiMenu,
    UiMenuItem,
    UiPageHeader,
    UiTabs,
  ],
  providers: [StudentDiscountsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Student discounts"
      description="Scholarships and concessions granted to individual students this year. Sibling, staff-child and category discounts apply automatically."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Student discounts' }]"
    >
      <button
        uiButton
        icon="plus"
        *hasPermission="'fees.discount.create'"
        [disabled]="!store.grantable().length"
        (click)="grant()"
      >
        Grant discount
      </button>
    </ui-page-header>
    <app-fees-nav />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load discounts"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-tabs
        class="mb-4"
        [tabs]="tabs()"
        [active]="store.status()"
        (activeChange)="store.setStatus($any($event))"
      />
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="store.visible()" [loading]="store.loading()">
          <ng-template uiCell="student_name" let-row>
            <a
              class="font-medium text-fg hover:underline"
              [routerLink]="['/students', d(row).student_id]"
            >
              {{ d(row).student_name }}
            </a>
            <p class="text-xs text-fg-muted">{{ d(row).admission_no }}</p>
          </ng-template>
          <ng-template uiCell="discount_name" let-row>
            <p class="text-fg">{{ d(row).discount_name }}</p>
            <p class="text-xs tabular-nums text-fg-muted">
              @if (d(row).kind === 'percentage') {
                {{ d(row).percent }}% off
              } @else {
                {{ d(row).amount_minor | money }} off
              }
            </p>
          </ng-template>
          <ng-template uiCell="reason" let-row>
            <p class="line-clamp-2 max-w-xs text-sm text-fg-muted">{{ d(row).reason }}</p>
            @if (d(row).decision_note) {
              <p class="mt-0.5 line-clamp-1 text-xs text-fg-subtle">
                Note: {{ d(row).decision_note }}
              </p>
            }
          </ng-template>
          <ng-template uiCell="valid_from" let-row>
            <span class="whitespace-nowrap text-sm text-fg-muted">
              {{ d(row).valid_from | date: 'MMM d' }} –
              {{ d(row).valid_to ? (d(row).valid_to | date: 'MMM d, y') : 'year end' }}
            </span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="statusMeta[d(row).status].tone" dot>{{
              statusMeta[d(row).status].label
            }}</ui-badge>
          </ng-template>
          <ng-template uiCell="id" let-row>
            @if (actions(d(row)).length) {
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="ellipsis"
                [attr.aria-label]="'Actions for ' + d(row).student_name"
                [cdkMenuTriggerFor]="menu"
              ></button>
              <ng-template #menu>
                <ui-menu>
                  @for (a of actions(d(row)); track a) {
                    <button
                      uiMenuItem
                      [icon]="a === 'approve' ? 'check' : 'x'"
                      [tone]="a === 'approve' ? 'default' : 'danger'"
                      (cdkMenuItemTriggered)="decide(d(row), a)"
                    >
                      {{ actionLabel[a] }}
                    </button>
                  }
                </ui-menu>
              </ng-template>
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="inbox"
            [title]="emptyTitle()"
            description="Grant scholarships or hardship concessions from here."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class StudentDiscountsPage {
  protected readonly store = inject(StudentDiscountsStore);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly statusMeta = DISCOUNT_STATUS;
  protected readonly actionLabel: Record<DecideAction, string> = {
    approve: 'Approve',
    reject: 'Reject',
    revoke: 'Revoke',
  };
  private readonly canApprove = this.auth.can('fees.discount.approve');
  protected readonly columns: TableColumn<StudentDiscount>[] = [
    { key: 'student_name', header: 'Student' },
    { key: 'discount_name', header: 'Discount' },
    { key: 'reason', header: 'Reason', class: 'hidden lg:table-cell' },
    { key: 'valid_from', header: 'Valid', class: 'hidden md:table-cell' },
    { key: 'status', header: 'Status' },
    { key: 'id', header: '', class: 'w-14', align: 'right' },
  ];

  protected readonly tabs = computed<TabItem[]>(() =>
    TAB_ORDER.map((id) => ({
      id,
      label: id === 'all' ? 'All' : DISCOUNT_STATUS[id].label,
      count: this.store.counts()[id] ?? 0,
    })),
  );

  protected readonly emptyTitle = computed(() => {
    const s = this.store.status();
    return s === 'all'
      ? 'No discounts granted this year'
      : `No ${DISCOUNT_STATUS[s].label.toLowerCase()} discounts`;
  });

  protected d(row: unknown): StudentDiscount {
    return row as StudentDiscount;
  }

  protected actions(x: StudentDiscount): DecideAction[] {
    if (!this.canApprove) return [];
    if (x.status === 'pending') return ['approve', 'reject'];
    if (x.status === 'approved') return ['revoke'];
    return [];
  }

  protected grant(): void {
    this.drawer
      .open<boolean, GrantDrawerData, GrantDrawer>(
        GrantDrawer,
        {
          types: this.store.grantable(),
          canApprove: this.canApprove,
          save: (input) => this.store.grant(input),
        },
        '32rem',
      )
      .closed.subscribe((ok) => {
        if (!ok) return;
        const latest = this.store.discounts()[0];
        const pending = latest?.status === 'pending';
        this.toast.success(
          pending ? 'Discount requested' : 'Discount granted',
          pending ? 'It waits for approval.' : undefined,
        );
        this.store.setStatus(pending ? 'pending' : 'approved');
      });
  }

  protected decide(x: StudentDiscount, action: DecideAction): void {
    this.dialogs
      .open<boolean, DecideDialogData, DecideDialog>(DecideDialog, {
        discount: x,
        action,
        decide: (note) => this.store.decide(x.id, action, note),
      })
      .closed.subscribe((ok) => {
        if (ok)
          this.toast.success(
            `Discount ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'revoked'}`,
          );
      });
  }
}
