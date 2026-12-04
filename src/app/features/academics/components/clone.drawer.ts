import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect } from '../../../shared/ui';
import { ACADEMICS_ERRORS, type CloneResult } from '../data-access/academics.models';

export interface CloneDrawerData {
  targetName: string;
  years: { id: string; name: string; status: string }[];
  clone: (fromYearId: string) => Promise<CloneResult>;
}

/** Copy sections and curriculum from another year into the (empty) current one. */
@Component({
  selector: 'app-clone-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Copy from another year"
      [description]="'Set up ' + data.targetName + ' with the same sections and curriculum.'"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <ui-form-field label="Copy from" for="cl-from">
        <select uiSelect id="cl-from" [(ngModel)]="from">
          @for (y of data.years; track y.id) {
            <option [value]="y.id">
              {{ y.name }}{{ y.status === 'closed' ? ' (closed)' : '' }}
            </option>
          }
        </select>
      </ui-form-field>
      <ul class="mt-5 space-y-2 text-sm text-fg-muted">
        <li class="flex gap-2">
          <ui-icon name="check" [size]="16" class="mt-0.5 text-success" />Sections with capacity and
          room
        </li>
        <li class="flex gap-2">
          <ui-icon name="check" [size]="16" class="mt-0.5 text-success" />Each class’s subjects,
          periods, marks and elective groups
        </li>
        <li class="flex gap-2">
          <ui-icon name="x" [size]="16" class="mt-0.5 text-fg-subtle" />Not copied: students, class
          teachers, subject teachers
        </li>
      </ul>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          icon="copy"
          type="button"
          [disabled]="!from"
          [loading]="saving()"
          (click)="run()"
        >
          Copy structure
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CloneDrawer {
  protected readonly data = inject<CloneDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<CloneResult>>(DialogRef);
  protected from = this.data.years[0]?.id ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async run(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.ref.close(await this.data.clone(this.from));
    } catch (e) {
      const p = toProblem(e);
      this.error.set(ACADEMICS_ERRORS[p.code] ?? p.detail ?? 'Could not copy the structure.');
    } finally {
      this.saving.set(false);
    }
  }
}
