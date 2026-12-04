import { CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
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
import { FeesNav } from '../components/fees-nav';
import { HeadDrawer, type HeadDrawerData } from '../components/head.drawer';
import { FEES_ERRORS, FREQ_LABEL, type FeeHead } from '../data-access/fees.models';
import { HeadsStore } from '../data-access/heads.store';

/** /fees/setup/heads — what the school charges for (tuition, admission, transport …). */
@Component({
  selector: 'app-heads-page',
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
  providers: [HeadsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Fee setup"
      description="Fee heads are shared by every branch and year."
      [breadcrumbs]="[{ label: 'Fees', link: '/fees' }, { label: 'Fee heads' }]"
    >
      <ng-container *hasPermission="'fees.setup.manage'">
        <button
          uiButton
          variant="outline"
          icon="sparkles"
          [loading]="adding()"
          (click)="addDefaults()"
        >
          Add standard heads
        </button>
        <button uiButton icon="plus" (click)="open()">Add fee head</button>
      </ng-container>
    </ui-page-header>
    <app-fees-nav />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load fee heads"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="store.heads()" [loading]="store.loading()">
          <ng-template uiCell="name" let-row>
            <p class="font-medium text-fg">{{ h(row).name }}</p>
            <p class="text-xs text-fg-muted">{{ h(row).code }}</p>
          </ng-template>
          <ng-template uiCell="frequency" let-row>{{ freq[h(row).frequency] }}</ng-template>
          <ng-template uiCell="is_refundable" let-row>
            <div class="flex flex-wrap gap-1">
              @if (h(row).is_refundable) {
                <ui-badge tone="info">Refundable</ui-badge>
              }
              @if (h(row).is_taxable) {
                <ui-badge tone="warning">Taxable</ui-badge>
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
                [attr.aria-label]="'Actions for ' + h(row).name"
                [cdkMenuTriggerFor]="menu"
              ></button>
              <ng-template #menu>
                <ui-menu>
                  <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="open(h(row))">
                    Edit
                  </button>
                  <button
                    uiMenuItem
                    icon="trash"
                    tone="danger"
                    (cdkMenuItemTriggered)="remove(h(row))"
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
            title="No fee heads yet"
            description="Start with the standard heads (tuition, admission, exam …) and adjust them."
          >
            <button
              uiButton
              icon="sparkles"
              (click)="addDefaults()"
              *hasPermission="'fees.setup.manage'"
            >
              Add standard heads
            </button>
          </ui-empty-state>
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class HeadsPage {
  protected readonly store = inject(HeadsStore);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly freq = FREQ_LABEL;
  protected readonly adding = signal(false);
  protected readonly columns: TableColumn<FeeHead>[] = [
    { key: 'name', header: 'Fee head' },
    { key: 'frequency', header: 'Charged', class: 'w-36' },
    { key: 'is_refundable', header: '', class: 'hidden sm:table-cell' },
    { key: 'id', header: '', class: 'w-14', align: 'right' },
  ];

  protected h(row: unknown): FeeHead {
    return row as FeeHead;
  }

  protected open(head?: FeeHead): void {
    this.drawer
      .open<boolean, HeadDrawerData, HeadDrawer>(HeadDrawer, {
        head,
        save: (input) => this.store.save(head?.id ?? null, input),
      })
      .closed.subscribe(
        (ok) => ok && this.toast.success(head ? 'Fee head saved' : 'Fee head added'),
      );
  }

  protected async addDefaults(): Promise<void> {
    this.adding.set(true);
    try {
      const n = await this.store.addDefaults();
      this.toast.success(n ? `${n} standard heads added` : 'All standard heads are already here');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not add the heads.');
    } finally {
      this.adding.set(false);
    }
  }

  protected async remove(head: FeeHead): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${head.name}?`,
      message:
        'Heads used by a fee structure can’t be deleted; remove them from the structures first.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.remove(head.id);
      this.toast.success('Fee head deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not delete the fee head.');
    }
  }
}
