import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  COMPLAINT_CATEGORIES,
  PRIORITIES,
  foError,
  type Complaint,
  type ComplaintCategory,
  type Priority,
  type TriageInput,
} from '../data-access/front-office.models';

export interface TriageData {
  complaint: Complaint;
  save: (input: TriageInput) => Promise<Complaint>;
}

/** Category, priority and who works on the complaint. */
@Component({
  selector: 'app-triage-drawer',
  imports: [FormsModule, UiButton, UiCombobox, UiDrawerShell, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Assign and prioritise"
      [description]="c.complaint_no + ' · ' + c.subject"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field
          label="Assigned to"
          for="tr-emp"
          hint="A staff member who will follow it up."
        >
          <ui-combobox
            id="tr-emp"
            name="employee"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [(ngModel)]="assignedTo"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Category" for="tr-cat" required>
            <select uiSelect id="tr-cat" name="cat" [(ngModel)]="category">
              @for (x of categories; track x[0]) {
                <option [value]="x[0]">{{ x[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Priority" for="tr-priority" required>
            <select uiSelect id="tr-priority" name="priority" [(ngModel)]="priority">
              @for (p of priorities; track p[0]) {
                <option [value]="p[0]">{{ p[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class TriageDrawer {
  protected readonly data = inject<TriageData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Complaint>>(DialogRef);
  private readonly api = inject(FrontOfficeApi);
  protected readonly c = this.data.complaint;
  protected readonly categories = COMPLAINT_CATEGORIES;
  protected readonly priorities = PRIORITIES;
  protected category: ComplaintCategory = this.c.category;
  protected priority: Priority = this.c.priority;
  protected assignedTo: string | null = this.c.assigned_to ?? null;
  protected readonly found = signal<ComboOption[]>(
    this.c.assigned_to ? [{ value: this.c.assigned_to, label: this.c.assigned_name ?? '' }] : [],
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
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          category: this.category,
          priority: this.priority,
          assigned_to: this.assignedTo,
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
