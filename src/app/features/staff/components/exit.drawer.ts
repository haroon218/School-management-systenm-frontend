import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  EXIT_KIND_LABEL,
  type ExitInput,
  type ExitKind,
  HR_RECORD_ERRORS,
} from '../data-access/staff.models';

export interface ExitDrawerData {
  employee: string;
  joiningDate: string;
  save: (input: ExitInput) => Promise<unknown>;
}

/** Record a resignation, termination or other exit. */
@Component({
  selector: 'app-exit-drawer',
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
    <ui-drawer-shell title="Record exit" [description]="data.employee">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <p class="mb-4 text-sm text-fg-muted">
        Their status changes, running contracts end on the last working day and any leave after it
        is cancelled. You can undo this until the final settlement is marked done.
      </p>
      <div class="flex flex-col gap-4">
        <ui-form-field label="Reason for leaving" for="ex-kind" required>
          <select uiSelect id="ex-kind" [(ngModel)]="kind" [disabled]="saving()">
            @for (k of kinds; track k[0]) {
              <option [value]="k[0]">{{ k[1] }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Notice given" for="ex-notice" [error]="noticeError()">
            <ui-date-picker
              id="ex-notice"
              [ngModel]="notice()"
              (ngModelChange)="notice.set($event)"
              [disabled]="saving()"
            />
          </ui-form-field>
          <ui-form-field
            label="Last working day"
            for="ex-last"
            required
            [error]="tried() && !lastDay() ? 'Choose the last working day.' : null"
          >
            <ui-date-picker
              id="ex-last"
              [ngModel]="lastDay()"
              (ngModelChange)="lastDay.set($event)"
              [min]="data.joiningDate"
              [disabled]="saving()"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Details" for="ex-reason" hint="Optional, kept on their record">
          <textarea
            uiInput
            id="ex-reason"
            rows="3"
            maxlength="2000"
            [(ngModel)]="reason"
            [disabled]="saving()"
          ></textarea>
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton variant="danger" type="button" [loading]="saving()" (click)="submit()">
          Record exit
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ExitDrawer {
  protected readonly data = inject<ExitDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly kinds = Object.entries(EXIT_KIND_LABEL) as [ExitKind, string][];
  protected kind: ExitKind = 'resignation';
  protected readonly notice = signal<string | null>(null);
  protected readonly lastDay = signal<string | null>(null);
  protected reason = '';
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly noticeError = computed(() => {
    const n = this.notice();
    const l = this.lastDay();
    return n && l && n > l ? 'Notice comes before the last day.' : null;
  });

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.saving() || !this.lastDay() || this.noticeError()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        kind: this.kind,
        notice_date: this.notice() || undefined,
        last_working_day: this.lastDay()!,
        reason: this.reason.trim() || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(HR_RECORD_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
