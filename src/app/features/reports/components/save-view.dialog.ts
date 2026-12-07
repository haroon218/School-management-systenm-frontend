import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDialogShell, UiFormField, UiInput, UiSwitch } from '../../../shared/ui';
import type { ReportView, Values } from '../data-access/report.models';
import { ReportsApi } from '../data-access/reports.api';
import { problemMessage } from '../../../core/http/problem';

export interface SaveViewData {
  reportId: string;
  params: Values;
}

/** Names the current filters and saves them as a view, optionally shared with the school. */
@Component({
  selector: 'app-save-view-dialog',
  imports: [FormsModule, UiButton, UiDialogShell, UiFormField, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell
      title="Save these filters"
      description="Open this report with the same filters in one click next time."
    >
      <form id="save-view" class="flex flex-col gap-4" (ngSubmit)="save()" novalidate>
        <ui-form-field label="Name" for="view-name" required [error]="nameError()">
          <input
            uiInput
            id="view-name"
            name="name"
            maxlength="80"
            autocomplete="off"
            placeholder="e.g. Class 5 defaulters"
            [ngModel]="name()"
            (ngModelChange)="name.set($event); nameError.set(null)"
          />
        </ui-form-field>
        <ui-switch
          name="shared"
          [checked]="shared()"
          (checkedChange)="shared.set($event)"
          description="Everyone who can open this report sees it in their saved views."
          >Share with the school</ui-switch
        >
        @if (error()) {
          <p role="alert" class="text-sm text-danger">{{ error() }}</p>
        }
      </form>
      <div dialog-footer class="flex justify-end gap-2">
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="submit" form="save-view" [loading]="busy()">Save view</button>
      </div>
    </ui-dialog-shell>
  `,
})
export class SaveViewDialog {
  protected readonly ref = inject<DialogRef<ReportView>>(DialogRef);
  private readonly data = inject<SaveViewData>(DIALOG_DATA);
  private readonly api = inject(ReportsApi);
  protected readonly name = signal('');
  protected readonly shared = signal(false);
  protected readonly busy = signal(false);
  protected readonly nameError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected save(): void {
    const name = this.name().trim().replace(/\s+/g, ' ');
    if (!name) {
      this.nameError.set('Give the view a name.');
      return;
    }
    if (name.length > 80) {
      this.nameError.set('Use at most 80 characters.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.api.saveView(this.data.reportId, name, this.data.params, this.shared()).subscribe({
      next: (v) => this.ref.close(v),
      error: (e) => {
        this.busy.set(false);
        const p = toProblem(e);
        const f = p.errors?.find((x) => x.field === 'name');
        if (f) this.nameError.set(f.message);
        else this.error.set(problemMessage(p, { fallback: 'Please try again.' }));
      },
    });
  }
}
