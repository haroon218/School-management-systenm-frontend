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
import { HostelApi } from '../data-access/hostel.api';
import {
  HOSTEL_TYPES,
  hsError,
  type Hostel,
  type HostelInput,
  type HostelType,
} from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface HostelFormData {
  hostel?: Hostel;
  branches: { id: string; name: string }[];
  branchId: string | null;
  save: (input: HostelInput) => Promise<Hostel>;
}

/** Add or edit a hostel. */
@Component({
  selector: 'app-hostel-drawer',
  imports: [
    FormsModule,
    HsError,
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
    <ui-drawer-shell
      [title]="h ? 'Edit hostel' : 'New hostel'"
      [description]="h?.name ?? 'Rooms and beds are added on the hostel page.'"
    >
      <app-hs-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="hs-name" required>
          <input uiInput id="hs-name" name="name" maxlength="100" [(ngModel)]="name" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="For" for="hs-type" required>
            <select uiSelect id="hs-type" name="type" [(ngModel)]="type">
              @for (t of types; track t[0]) {
                <option [value]="t[0]">{{ t[1] }}</option>
              }
            </select>
          </ui-form-field>
          @if (!h && data.branches.length > 1) {
            <ui-form-field label="Branch" for="hs-branch" required>
              <select uiSelect id="hs-branch" name="branch" [(ngModel)]="branchId">
                @for (b of data.branches; track b.id) {
                  <option [value]="b.id">{{ b.name }}</option>
                }
              </select>
            </ui-form-field>
          }
        </div>
        <ui-form-field label="Warden" for="hs-warden" hint="A staff member of the branch.">
          <ui-combobox
            id="hs-warden"
            name="warden"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [(ngModel)]="wardenId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <ui-form-field label="Hostel phone" for="hs-phone">
          <input uiInput id="hs-phone" name="phone" type="tel" maxlength="30" [(ngModel)]="phone" />
        </ui-form-field>
        <ui-form-field label="Address" for="hs-address">
          <input uiInput id="hs-address" name="address" maxlength="300" [(ngModel)]="address" />
        </ui-form-field>
        @if (h) {
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="active" [(ngModel)]="active" />
            In use (untick to archive)
          </label>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ h ? 'Save' : 'Create hostel' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class HostelDrawer {
  protected readonly data = inject<HostelFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Hostel>>(DialogRef);
  private readonly api = inject(HostelApi);
  protected readonly h = this.data.hostel;
  protected readonly types = HOSTEL_TYPES;
  protected name = this.h?.name ?? '';
  protected type: HostelType = this.h?.type ?? 'boys';
  protected branchId = this.h?.branch_id ?? this.data.branchId ?? this.data.branches[0]?.id ?? '';
  protected wardenId: string | null = this.h?.warden_employee_id ?? null;
  protected phone = this.h?.phone ?? '';
  protected address = this.h?.address ?? '';
  protected active = this.h?.active ?? true;
  protected readonly found = signal<ComboOption[]>(
    this.h?.warden_employee_id
      ? [{ value: this.h.warden_employee_id, label: this.h.warden_name }]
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
    if (!this.name.trim()) return this.error.set('Give the hostel a name.');
    if (!this.branchId) return this.error.set('Choose a branch.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          name: this.name.trim(),
          type: this.type,
          warden_employee_id: this.wardenId || null,
          phone: this.phone.trim() || null,
          address: this.address.trim() || null,
          notes: this.h?.notes || null,
          active: this.active,
        }),
      );
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t save the hostel.'));
    } finally {
      this.saving.set(false);
    }
  }
}
