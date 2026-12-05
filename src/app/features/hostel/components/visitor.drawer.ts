import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { HostelApi } from '../data-access/hostel.api';
import {
  hsError,
  type Hostel,
  type Visitor,
  type VisitorInput,
} from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface VisitorFormData {
  hostels: Hostel[];
  hostelId: string | null;
  yearId: string | null;
  save: (input: VisitorInput) => Promise<Visitor>;
}

/** Log a visitor coming into a hostel. */
@Component({
  selector: 'app-visitor-drawer',
  imports: [
    FormsModule,
    HsError,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Log a visitor"
      description="They are signed in now; sign them out when they leave."
    >
      <app-hs-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Hostel" for="vi-hostel" required>
          <select uiSelect id="vi-hostel" name="hostel" [(ngModel)]="hostelId">
            <option [ngValue]="null" disabled>Choose a hostel</option>
            @for (h of data.hostels; track h.id) {
              <option [ngValue]="h.id">{{ h.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Visitor’s name" for="vi-name" required>
          <input uiInput id="vi-name" name="name" maxlength="100" [(ngModel)]="name" />
        </ui-form-field>
        <ui-form-field
          label="Visiting"
          for="vi-student"
          hint="A resident, if they came to see one."
        >
          <ui-combobox
            id="vi-student"
            name="student"
            remote
            placeholder="Name or admission number"
            emptyText="Type at least 2 characters"
            [(ngModel)]="studentId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Relation" for="vi-rel">
            <input
              uiInput
              id="vi-rel"
              name="rel"
              maxlength="50"
              placeholder="Father"
              [(ngModel)]="relation"
            />
          </ui-form-field>
          <ui-form-field label="Phone" for="vi-phone">
            <input
              uiInput
              id="vi-phone"
              name="phone"
              type="tel"
              maxlength="30"
              [(ngModel)]="phone"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="ID card number" for="vi-id">
          <input uiInput id="vi-id" name="idno" maxlength="50" [(ngModel)]="idNo" />
        </ui-form-field>
        <ui-form-field label="Purpose" for="vi-purpose">
          <input uiInput id="vi-purpose" name="purpose" maxlength="300" [(ngModel)]="purpose" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Sign in</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class VisitorDrawer {
  protected readonly data = inject<VisitorFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Visitor>>(DialogRef);
  private readonly api = inject(HostelApi);
  protected hostelId: string | null =
    this.data.hostelId ?? (this.data.hostels.length === 1 ? this.data.hostels[0].id : null);
  protected studentId: string | null = null;
  protected name = '';
  protected relation = '';
  protected phone = '';
  protected idNo = '';
  protected purpose = '';
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim(), this.data.yearId));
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
    if (!this.hostelId) return this.error.set('Choose a hostel.');
    if (!this.name.trim()) return this.error.set('Give the visitor’s name.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (v: string) => v.trim() || undefined;
    try {
      this.ref.close(
        await this.data.save({
          hostel_id: this.hostelId,
          student_id: this.studentId ?? undefined,
          visitor_name: this.name.trim(),
          relation: opt(this.relation),
          phone: opt(this.phone),
          id_no: opt(this.idNo),
          purpose: opt(this.purpose),
        }),
      );
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t log the visitor.'));
    } finally {
      this.saving.set(false);
    }
  }
}
