import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiCheckbox, UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import {
  POINT_CHOICES,
  bError,
  signed,
  type AwardInput,
  type BoardRow,
} from '../data-access/behaviour.models';
import { ErrorAlert } from './error-alert';

export interface AwardFormData {
  className: string;
  students: BoardRow[];
  /** Pre-ticked students. */
  selected?: string[];
  save: (input: AwardInput) => Promise<{ students: number; points: number }>;
}

/** Give merit or demerit points to one student or a group. */
@Component({
  selector: 'app-award-drawer',
  imports: [ErrorAlert, FormsModule, UiButton, UiCheckbox, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Give points" [description]="data.className">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Points</legend>
          <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Points">
            @for (p of choices; track p) {
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="points() === p"
                class="min-w-11 rounded-md border px-2.5 py-1.5 text-sm font-medium tabular-nums transition-colors"
                [class]="
                  points() === p
                    ? p > 0
                      ? 'border-success bg-success-soft text-success'
                      : 'border-danger bg-danger-soft text-danger'
                    : 'border-border text-fg-muted hover:text-fg'
                "
                (click)="points.set(p)"
              >
                {{ sign(p) }}
              </button>
            }
          </div>
        </fieldset>
        <ui-form-field label="Reason" for="aw-reason" required>
          <input uiInput id="aw-reason" name="reason" maxlength="200" [(ngModel)]="reason" />
        </ui-form-field>
        <fieldset>
          <div class="mb-2 flex items-center justify-between">
            <legend class="text-sm font-medium text-fg">
              Students <span class="text-fg-muted">({{ picked().size }} chosen)</span>
            </legend>
            <button uiButton variant="ghost" size="sm" type="button" (click)="toggleAll()">
              {{ allPicked() ? 'Clear' : 'Select all' }}
            </button>
          </div>
          <ul
            class="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border"
          >
            @for (s of data.students; track s.student_id) {
              <li>
                <label class="flex items-center gap-2 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    uiCheckbox
                    [name]="'st-' + s.student_id"
                    [ngModel]="picked().has(s.student_id)"
                    (ngModelChange)="toggle(s.student_id)"
                  />
                  <span class="flex-1">{{ s.name }}</span>
                  <span class="text-xs text-fg-muted tabular-nums">{{ s.admission_no }}</span>
                </label>
              </li>
            }
          </ul>
        </fieldset>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Give points</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AwardDrawer {
  protected readonly data = inject<AwardFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<{ students: number; points: number }>>(DialogRef);
  protected readonly choices = POINT_CHOICES;
  protected readonly sign = signed;
  protected readonly points = signal(1);
  protected reason = '';
  protected readonly picked = signal(new Set<string>(this.data.selected ?? []));
  protected readonly allPicked = computed(
    () => this.data.students.length > 0 && this.picked().size === this.data.students.length,
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected toggle(id: string): void {
    const next = new Set(this.picked());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.picked.set(next);
  }

  protected toggleAll(): void {
    this.picked.set(
      this.allPicked() ? new Set() : new Set(this.data.students.map((s) => s.student_id)),
    );
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.picked().size) return this.error.set('Choose at least one student.');
    if (!this.reason.trim()) return this.error.set('Say what the points are for.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_ids: [...this.picked()],
          points: this.points(),
          reason: this.reason.trim(),
        }),
      );
    } catch (e) {
      this.error.set(bError(e, 'Couldn’t give the points.'));
    } finally {
      this.saving.set(false);
    }
  }
}
