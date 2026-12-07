import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { PLAN_ERRORS, type SyllabusUnit } from '../data-access/plans.models';
import { problemMessage } from '../../../core/http/problem';

export interface UnitFormData {
  heading: string;
  unit?: SyllabusUnit;
  save: (title: string, plannedPeriods: number | null) => Promise<SyllabusUnit>;
}

/** Add or rename a syllabus unit or topic. */
@Component({
  selector: 'app-unit-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.heading">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Title" for="un-title" required>
          <input uiInput id="un-title" name="title" maxlength="200" [(ngModel)]="title" />
        </ui-form-field>
        <ui-form-field
          label="Planned periods"
          for="un-periods"
          hint="Optional. A unit without a number counts its topics’ periods."
        >
          <input
            uiInput
            id="un-periods"
            name="periods"
            type="number"
            min="0"
            max="500"
            [(ngModel)]="periods"
          />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class UnitDrawer {
  protected readonly data = inject<UnitFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<SyllabusUnit>>(DialogRef);
  protected title = this.data.unit?.title ?? '';
  protected periods: number | string | null = this.data.unit?.planned_periods ?? null;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.title.trim()) return this.error.set('Enter a title.');
    const raw = this.periods === null || this.periods === '' ? null : Number(this.periods);
    if (raw !== null && (!Number.isInteger(raw) || raw < 0 || raw > 500))
      return this.error.set('Planned periods must be a whole number from 0 to 500.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.data.save(this.title.trim(), raw));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: PLAN_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
