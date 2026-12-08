import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UiButton, UiDialogShell, UiIcon } from '../../../shared/ui';
import type { ImportPreview } from '../data-access/exams.models';

export interface ImportDialogData {
  file: string;
  students: number;
  preview: ImportPreview;
}

/** What a marks file holds before it fills the grid. Closes true to fill it in. */
@Component({
  selector: 'app-import-dialog',
  imports: [UiButton, UiDialogShell, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 36rem' },
  template: `
    @let p = data.preview;
    <ui-dialog-shell
      title="Import marks"
      [description]="data.file + ' — nothing is saved until you save the sheet.'"
    >
      <dl class="grid grid-cols-3 gap-3 text-center">
        <div class="rounded-lg border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">Ready</dt>
          <dd class="text-lg font-semibold text-fg tabular-nums">{{ p.matched }}</dd>
        </div>
        <div class="rounded-lg border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">Left blank</dt>
          <dd class="text-lg font-semibold text-fg tabular-nums">{{ p.blank }}</dd>
        </div>
        <div class="rounded-lg border border-border px-3 py-2">
          <dt class="text-xs text-fg-muted">Need fixing</dt>
          <dd
            class="text-lg font-semibold tabular-nums"
            [class]="p.problems.length ? 'text-danger' : 'text-fg'"
          >
            {{ p.problems.length }}
          </dd>
        </div>
      </dl>
      @if (p.matched) {
        <p class="mt-4 text-sm text-fg">
          {{ p.matched }} of {{ data.students }}
          {{ data.students === 1 ? 'student' : 'students' }} will be filled in. Rows you already
          typed for them are replaced; everyone else stays as is.
        </p>
      }
      @if (p.problems.length) {
        <h3 class="mt-4 text-sm font-medium text-fg">Rows skipped</h3>
        <ul
          class="mt-2 max-h-60 space-y-1 overflow-y-auto rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of p.problems; track $index) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
              <span>
                @if (e.row > 1) {
                  <span class="font-medium">Row {{ e.row }}:</span>
                }
                {{ e.message }}</span
              >
            </li>
          }
        </ul>
      }
      @if (!p.matched && !p.problems.length) {
        <p class="mt-4 text-sm text-fg-muted">The file has no marks to fill in.</p>
      }
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close(false)">Cancel</button>
        <button uiButton icon="upload" [disabled]="!p.matched" (click)="ref.close(true)">
          Fill in {{ p.matched }} {{ p.matched === 1 ? 'student' : 'students' }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class ImportDialog {
  protected readonly data = inject<ImportDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
}
