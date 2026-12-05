import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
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
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiSkeleton,
  formatDate,
} from '../../../shared/ui';
import { StaffApi } from '../data-access/staff.api';
import {
  type Contract,
  type Employee,
  HR_RECORD_ERRORS,
  TYPE_LABEL,
} from '../data-access/staff.models';
import { ContractDrawer, type ContractDrawerData } from './contract.drawer';

/** Contract history on the staff profile (D048). */
@Component({
  selector: 'app-staff-contracts',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-card flush>
      <ui-card-header class="px-5 pt-5" title="Contracts" subtitle="Newest first">
        <button
          *hasPermission="['hr.employee.manage']"
          uiButton
          size="sm"
          icon="plus"
          (click)="edit(null)"
        >
          Add contract
        </button>
      </ui-card-header>
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn’t load contracts" [description]="err">
          <button uiButton variant="outline" size="sm" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!list()) {
        <div class="space-y-3 p-5"><ui-skeleton class="h-14" /><ui-skeleton class="h-14" /></div>
      } @else if (!list()!.length) {
        <ui-empty-state
          icon="file-text"
          title="No contracts recorded"
          description="Add the appointment or current contract to start the history."
        />
      } @else {
        <ul class="divide-y divide-border border-t border-border">
          @for (c of list(); track c.id) {
            <li class="flex flex-wrap items-start gap-3 px-5 py-3" [attr.aria-label]="label(c)">
              <div class="min-w-48 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-medium text-fg">{{ typeLabel[c.type] }}</span>
                  @if (c.is_current) {
                    <ui-badge tone="success" dot>Current</ui-badge>
                  }
                </div>
                <p class="mt-0.5 text-sm text-fg-muted">{{ period(c) }}</p>
                @if (c.terms) {
                  <p class="mt-1 text-sm text-fg">{{ c.terms }}</p>
                }
                @if (c.file_id) {
                  <p class="mt-1 flex items-center gap-1 text-xs text-fg-muted">
                    <ui-icon name="paperclip" [size]="12" />{{ c.file_name || 'Signed copy' }}
                  </p>
                }
              </div>
              @if (c.salary_minor !== null) {
                <span class="text-sm font-medium text-fg tabular-nums"
                  >{{ c.salary_minor | money
                  }}<span class="font-normal text-fg-muted"> /month</span></span
                >
              }
              <span *hasPermission="['hr.employee.manage']" class="flex gap-1">
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="pencil"
                  [attr.aria-label]="'Edit ' + label(c)"
                  (click)="edit(c)"
                ></button>
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  [attr.aria-label]="'Delete ' + label(c)"
                  (click)="remove(c)"
                ></button>
              </span>
            </li>
          }
        </ul>
      }
    </ui-card>
  `,
})
export class StaffContracts {
  readonly employee = input.required<Employee>();
  /** Fires after a change, since employment type follows today's contract. */
  readonly changed = output<void>();
  private readonly api = inject(StaffApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly list = signal<Contract[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.employee().id;
      untracked(() => void this.load());
    });
  }

  protected label(c: Contract): string {
    return `${TYPE_LABEL[c.type]} contract from ${formatDate(c.start_date)}`;
  }

  protected period(c: Contract): string {
    return `${formatDate(c.start_date)} – ${c.end_date ? formatDate(c.end_date) : 'open-ended'}`;
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    try {
      this.list.set(await firstValueFrom(this.api.contracts(this.employee().id)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected edit(c: Contract | null): void {
    const e = this.employee();
    this.drawer
      .open<boolean, ContractDrawerData, ContractDrawer>(
        ContractDrawer,
        {
          employee: e.full_name,
          contract: c,
          minStart: e.joining_date,
          save: (input) => firstValueFrom(this.api.saveContract(e.id, c?.id ?? null, input)),
        },
        '32rem',
      )
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(c ? 'Contract saved' : 'Contract added');
        void this.load();
        this.changed.emit();
      });
  }

  protected async remove(c: Contract): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this contract?',
      message: `${this.label(c)} is removed from the history. Use this only for a contract entered by mistake.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteContract(this.employee().id, c.id));
      this.toast.success('Contract deleted');
      void this.load();
      this.changed.emit();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', HR_RECORD_ERRORS[p.code] ?? p.detail);
    }
  }
}
