import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { ApprovalsApi, type Delegation } from '../../../shared/approvals';
import {
  DialogService,
  DrawerService,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiPageHeader,
} from '../../../shared/ui';
import { DelegationDrawer, type DelegationData } from '../components/delegation.drawer';

/** `/approvals/delegations` — approvals handed to a colleague for a date range, given or received. */
@Component({
  selector: 'app-delegations-page',
  imports: [
    DatePipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Delegations"
      description="Away for a while? Let a colleague decide the approval steps waiting for you."
      [breadcrumbs]="[{ label: 'Approvals', link: '/approvals' }, { label: 'Delegations' }]"
    >
      <button uiButton icon="plus" [loading]="opening()" (click)="add()">Delegate</button>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load delegations" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="items() ?? []" [loading]="!items()">
          <ng-template uiCell="user_name" let-row>
            <span class="text-fg">{{ row.user_name }}</span>
            <span class="text-fg-muted"> → </span>
            <span class="text-fg">{{ row.delegate_name }}</span>
            @if (row.note) {
              <span class="block text-xs text-fg-muted">{{ row.note }}</span>
            }
          </ng-template>
          <ng-template uiCell="starts_on" let-row>
            <span class="whitespace-nowrap">
              {{ row.starts_on | date: 'MMM d' }} – {{ row.ends_on | date: 'MMM d, y' }}
            </span>
          </ng-template>
          <ng-template uiCell="active" let-row>
            <ui-badge [tone]="row.active ? 'success' : 'neutral'" dot>{{
              row.active ? 'Now' : 'Upcoming'
            }}</ui-badge>
          </ng-template>
          <ng-template uiCell="id" let-row>
            <span class="flex justify-end">
              <button
                uiButton
                size="sm"
                variant="ghost"
                [attr.aria-label]="'End delegation to ' + row.delegate_name"
                (click)="end(row)"
              >
                End
              </button>
            </span>
          </ng-template>
          <ui-empty-state
            empty
            icon="users"
            title="No delegations"
            description="Delegate before you go on leave so nothing waits on you."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class DelegationsPage {
  private readonly api = inject(ApprovalsApi);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);

  protected readonly items = signal<Delegation[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly opening = signal(false);
  protected readonly columns: TableColumn<Delegation>[] = [
    { key: 'user_name', header: 'From → to' },
    { key: 'starts_on', header: 'Dates' },
    { key: 'active', header: '', class: 'hidden sm:table-cell' },
    { key: 'id', header: '', align: 'right' },
  ];

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.delegations()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async add(): Promise<void> {
    this.opening.set(true);
    try {
      const setup = await firstValueFrom(this.api.setup());
      const me = this.auth.me();
      this.drawer
        .open<boolean, DelegationData, DelegationDrawer>(DelegationDrawer, {
          staff: setup.staff,
          me: { id: me?.id ?? '', name: me?.full_name ?? '' },
          save: (input) => firstValueFrom(this.api.addDelegation(input)),
        })
        .closed.subscribe((ok) => {
          if (!ok) return;
          this.toast.success('Delegated', 'They can now decide the steps waiting for you.');
          void this.load();
        });
    } catch (e) {
      this.toast.error('Couldn’t load staff', toProblem(e).detail);
    } finally {
      this.opening.set(false);
    }
  }

  protected async end(d: Delegation): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'End this delegation?',
      message: `${d.delegate_name} stops deciding approvals for ${d.user_name}.`,
      confirmText: 'End it',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteDelegation(d.id));
      this.items.update((l) => (l ?? []).filter((x) => x.id !== d.id));
      this.toast.success('Delegation ended');
    } catch (e) {
      this.toast.error('Couldn’t end it', toProblem(e).detail);
    }
  }
}
