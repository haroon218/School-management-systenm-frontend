import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  LIB_ERRORS,
  type Borrower,
  type Reservation,
  type ReservationInput,
} from '../data-access/library.models';
import { BorrowerSearch } from './borrower-search';

export interface ReserveFormData {
  title: string;
  bookId: string;
  save: (input: ReservationInput) => Promise<Reservation>;
}

/** Put a borrower in the queue for a title that has no copy on the shelf. */
@Component({
  selector: 'app-reserve-drawer',
  imports: [BorrowerSearch, FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Reserve" [description]="data.title">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        @if (tenant.branches().length > 1) {
          <ui-form-field label="Branch" for="rs-branch">
            <select uiSelect id="rs-branch" name="branch" [(ngModel)]="branchId">
              @for (b of tenant.branches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        @if (who(); as w) {
          <div
            class="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
          >
            <span
              ><span class="font-medium text-fg">{{ w.name }}</span>
              <span class="text-fg-muted"> · {{ w.code }}</span></span
            >
            <button uiButton variant="ghost" size="sm" type="button" (click)="who.set(null)">
              Change
            </button>
          </div>
        } @else {
          <app-borrower-search (picked)="who.set($event)" />
        }
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [disabled]="!who()" [loading]="saving()" (click)="save()">
          Reserve
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ReserveDrawer {
  protected readonly data = inject<ReserveFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Reservation>>(DialogRef);
  protected readonly tenant = inject(TenantContext);
  protected branchId = this.tenant.branchId() ?? this.tenant.branches()[0]?.id ?? '';
  protected readonly who = signal<Borrower | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    const w = this.who();
    if (!w || this.saving()) return;
    this.error.set(null);
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          book_id: this.data.bookId,
          branch_id: this.branchId,
          ...(w.type === 'student' ? { student_id: w.id } : { employee_id: w.id }),
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(LIB_ERRORS[p.code] ?? p.detail ?? 'Couldn’t reserve.');
    } finally {
      this.saving.set(false);
    }
  }
}
