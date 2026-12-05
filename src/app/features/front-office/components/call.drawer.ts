import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  CALL_PURPOSES,
  foError,
  type Call,
  type CallInput,
  type CallPurpose,
  type Direction,
} from '../data-access/front-office.models';

export interface CallFormData {
  call?: Call;
  save: (input: CallInput) => Promise<Call>;
}

/** Log a phone call, with an optional follow-up date. */
@Component({
  selector: 'app-call-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="c ? 'Edit call' : 'Log a call'"
      [description]="c ? '' : 'The time is recorded now.'"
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
        @if (!c && branches().length > 1) {
          <ui-form-field label="Campus" for="ca-branch" required>
            <select uiSelect id="ca-branch" name="branch" [(ngModel)]="branchId">
              @for (b of branches(); track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Call" for="ca-dir" required>
            <select uiSelect id="ca-dir" name="dir" [(ngModel)]="direction">
              <option value="in">Incoming</option>
              <option value="out">Outgoing</option>
            </select>
          </ui-form-field>
          <ui-form-field label="Purpose" for="ca-purpose" required>
            <select uiSelect id="ca-purpose" name="purpose" [(ngModel)]="purpose">
              @for (p of purposes; track p[0]) {
                <option [value]="p[0]">{{ p[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Caller name" for="ca-name" required>
          <input uiInput id="ca-name" name="name" maxlength="100" [(ngModel)]="name" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Phone" for="ca-phone">
            <input
              uiInput
              id="ca-phone"
              name="phone"
              type="tel"
              maxlength="30"
              [(ngModel)]="phone"
            />
          </ui-form-field>
          <ui-form-field label="Minutes" for="ca-min">
            <input
              uiInput
              id="ca-min"
              name="minutes"
              type="number"
              min="0"
              max="600"
              [(ngModel)]="minutes"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Notes" for="ca-notes">
          <textarea
            uiInput
            id="ca-notes"
            name="notes"
            rows="3"
            maxlength="2000"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Follow up on" for="ca-follow" hint="Leave empty if nothing is owed.">
          <ui-date-picker id="ca-follow" name="follow" [min]="today" [(ngModel)]="followUpOn" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ c ? 'Save' : 'Log call' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CallDrawer {
  protected readonly data = inject<CallFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Call>>(DialogRef);
  private readonly ctx = inject(TenantContext);
  protected readonly branches = this.ctx.branches;
  protected readonly purposes = CALL_PURPOSES;
  protected readonly today = todayIso();
  protected readonly c = this.data.call;
  protected branchId = this.c?.branch_id ?? this.ctx.branchId() ?? '';
  protected direction: Direction = this.c?.direction ?? 'in';
  protected purpose: CallPurpose = this.c?.purpose ?? 'enquiry';
  protected name = this.c?.name ?? '';
  protected phone = this.c?.phone ?? '';
  protected minutes: number | null = this.c?.duration_minutes ?? null;
  protected notes = this.c?.notes ?? '';
  protected followUpOn: string | null = this.c?.follow_up_on ?? null;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.name.trim()) return this.error.set('Enter the caller’s name.');
    if (!this.branchId) return this.error.set('Choose a campus.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => s.trim() || null;
    const min =
      this.minutes === null || (this.minutes as unknown) === '' ? null : Number(this.minutes);
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId,
          direction: this.direction,
          name: this.name.trim(),
          phone: opt(this.phone),
          purpose: this.purpose,
          notes: opt(this.notes),
          duration_minutes: min,
          follow_up_on: this.followUpOn || null,
        }),
      );
    } catch (e) {
      this.error.set(foError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
