import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { InventoryApi } from '../data-access/inventory.api';
import { ivError, type Store, type StoreInput } from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface StoreFormData {
  store?: Store;
  branches: { id: string; name: string }[];
  branchId: string | null;
  save: (input: StoreInput) => Promise<Store>;
}

/** Add or edit a store. */
@Component({
  selector: 'app-store-drawer',
  imports: [
    FormsModule,
    IvError,
    UiButton,
    UiCheckbox,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="st ? 'Edit ' + st.name : 'New store'">
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="sd-name" required>
          <input uiInput id="sd-name" name="name" maxlength="80" [(ngModel)]="name" />
        </ui-form-field>
        @if (!st && data.branches.length > 1) {
          <ui-form-field label="Branch" for="sd-branch" required>
            <select uiSelect id="sd-branch" name="branch" [(ngModel)]="branchId">
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <ui-form-field label="Location" for="sd-loc">
          <input uiInput id="sd-loc" name="loc" maxlength="200" [(ngModel)]="location" />
        </ui-form-field>
        <ui-form-field label="Store keeper" for="sd-keeper" hint="A staff member of the branch.">
          <ui-combobox
            id="sd-keeper"
            name="keeper"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [(ngModel)]="keeperId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        @if (st) {
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="active" [(ngModel)]="active" />
            In use (untick to archive)
          </label>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ st ? 'Save' : 'Add store' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class StoreDrawer {
  protected readonly data = inject<StoreFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Store>>(DialogRef);
  private readonly api = inject(InventoryApi);
  protected readonly st = this.data.store;
  protected name = this.st?.name ?? '';
  protected branchId = this.st?.branch_id ?? this.data.branchId ?? this.data.branches[0]?.id ?? '';
  protected location = this.st?.location ?? '';
  protected keeperId: string | null = this.st?.keeper_employee_id ?? null;
  protected active = this.st?.active ?? true;
  protected readonly found = signal<ComboOption[]>(
    this.st?.keeper_employee_id
      ? [{ value: this.st.keeper_employee_id, label: this.st.keeper_name }]
      : [],
  );
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findEmployees(q.trim()));
      if (mine === this.seq)
        this.found.set(
          list.map((p) => ({
            value: p.id,
            label: p.name,
            hint: [p.code, p.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Give the store a name.');
    if (!this.branchId) return this.error.set('Choose a branch.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          name: this.name.trim(),
          location: this.location.trim() || null,
          keeper_employee_id: this.keeperId,
          active: this.active,
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save the store.'));
    } finally {
      this.saving.set(false);
    }
  }
}
