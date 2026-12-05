import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  VISIT_PURPOSES,
  foError,
  type VisitPurpose,
  type Visitor,
  type VisitorInput,
} from '../data-access/front-office.models';

export interface VisitorFormData {
  visitor?: Visitor;
  save: (input: VisitorInput) => Promise<Visitor>;
}

/** Check a visitor in at the gate (or correct an entry): who, why, whom they meet and their badge. */
@Component({
  selector: 'app-visitor-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="v ? v.name : 'Check in a visitor'"
      [description]="v ? 'Correct the visitor entry.' : 'The time in is recorded now.'"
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
        @if (!v && branches().length > 1) {
          <ui-form-field label="Campus" for="vi-branch" required>
            <select uiSelect id="vi-branch" name="branch" [(ngModel)]="branchId">
              @for (b of branches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <ui-form-field label="Visitor name" for="vi-name" required>
          <input uiInput id="vi-name" name="name" maxlength="100" [(ngModel)]="name" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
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
          <ui-form-field label="People" for="vi-people" hint="Including the visitor.">
            <input
              uiInput
              id="vi-people"
              name="people"
              type="number"
              min="1"
              max="50"
              [(ngModel)]="people"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Purpose" for="vi-purpose" required>
          <select uiSelect id="vi-purpose" name="purpose" [(ngModel)]="purpose">
            @for (p of purposes; track p[0]) {
              <option [value]="p[0]">{{ p[1] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Details" for="vi-note">
          <input uiInput id="vi-note" name="note" maxlength="200" [(ngModel)]="purposeNote" />
        </ui-form-field>
        <ui-form-field
          label="Meeting (staff)"
          for="vi-emp"
          hint="Pick a staff member, or type below."
        >
          <ui-combobox
            id="vi-emp"
            name="employee"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [(ngModel)]="employeeId"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <ui-form-field label="Or meeting" for="vi-meet">
          <input
            uiInput
            id="vi-meet"
            name="meet"
            maxlength="100"
            placeholder="e.g. Admissions desk"
            [(ngModel)]="toMeet"
          />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="ID shown" for="vi-id">
            <input uiInput id="vi-id" name="idproof" maxlength="50" [(ngModel)]="idProof" />
          </ui-form-field>
          <ui-form-field label="Badge no." for="vi-badge">
            <input uiInput id="vi-badge" name="badge" maxlength="20" [(ngModel)]="badgeNo" />
          </ui-form-field>
        </div>
        <ui-form-field label="Notes" for="vi-notes">
          <textarea
            uiInput
            id="vi-notes"
            name="notes"
            rows="2"
            maxlength="1000"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ v ? 'Save' : 'Check in' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class VisitorDrawer {
  protected readonly data = inject<VisitorFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Visitor>>(DialogRef);
  private readonly api = inject(FrontOfficeApi);
  private readonly ctx = inject(TenantContext);
  protected readonly branches = this.ctx.branches;
  protected readonly purposes = VISIT_PURPOSES;
  protected readonly v = this.data.visitor;
  protected branchId = this.v?.branch_id ?? this.ctx.branchId() ?? '';
  protected name = this.v?.name ?? '';
  protected phone = this.v?.phone ?? '';
  protected people = this.v?.people ?? 1;
  protected purpose: VisitPurpose = this.v?.purpose ?? 'meeting';
  protected purposeNote = this.v?.purpose_note ?? '';
  protected employeeId: string | null = this.v?.employee_id ?? null;
  protected toMeet = this.v && !this.v.employee_id ? this.v.to_meet : '';
  protected idProof = this.v?.id_proof ?? '';
  protected badgeNo = this.v?.badge_no ?? '';
  protected notes = this.v?.notes ?? '';
  protected readonly found = signal<ComboOption[]>(
    this.v?.employee_id ? [{ value: this.v.employee_id, label: this.v.employee_name }] : [],
  );
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return this.found.set([]);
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
    if (!this.name.trim()) return this.error.set('Enter the visitor’s name.');
    if (!this.branchId) return this.error.set('Choose a campus.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => s.trim() || null;
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          name: this.name.trim(),
          phone: opt(this.phone),
          purpose: this.purpose,
          purpose_note: opt(this.purposeNote),
          to_meet: opt(this.toMeet),
          employee_id: this.employeeId,
          id_proof: opt(this.idProof),
          people: Math.max(1, Number(this.people) || 1),
          badge_no: opt(this.badgeNo),
          notes: opt(this.notes),
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
