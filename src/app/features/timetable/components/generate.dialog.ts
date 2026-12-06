import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { UiButton, UiDialogShell, UiIcon, type IconName } from '../../../shared/ui';
import type { GenerateMode } from '../data-access/timetable.models';

export interface GenerateDialogData {
  sectionLabel: string;
  /** Lessons already in the draft or published version. */
  filled: number;
  /** Lessons the subjects' weekly targets ask for. */
  target: number;
}

/** Pick how the generator treats the lessons already placed. Closes with the mode or undefined. */
@Component({
  selector: 'app-generate-dialog',
  imports: [UiButton, UiDialogShell, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: '--dialog-w: 38rem' },
  template: `
    <ui-dialog-shell
      title="Generate timetable"
      [description]="data.sectionLabel + ' — fill the week from each subject’s periods a week.'"
    >
      <div class="flex flex-col gap-5">
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Start from</legend>
          <div class="grid gap-2 sm:grid-cols-2" role="radiogroup" data-testid="generate-modes">
            @for (m of modes; track m.id) {
              <label
                class="group flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-primary-500/30"
                [class]="
                  mode() === m.id
                    ? 'border-primary-500 bg-primary-50 shadow-xs dark:bg-primary-900/30'
                    : 'border-border hover:border-border-strong hover:bg-surface-2'
                "
              >
                <input
                  type="radio"
                  name="mode"
                  class="sr-only"
                  [checked]="mode() === m.id"
                  (change)="mode.set(m.id)"
                />
                <span
                  class="flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors"
                  [class]="
                    mode() === m.id
                      ? 'bg-primary-600 text-white'
                      : 'bg-surface-2 text-fg-muted group-hover:text-fg'
                  "
                >
                  <ui-icon [name]="m.icon" [size]="16" />
                </span>
                <span class="flex min-w-0 flex-col">
                  <span class="text-sm font-medium text-fg">{{ m.label }}</span>
                  <span class="text-xs leading-snug text-fg-muted">{{ m.hint }}</span>
                </span>
              </label>
            }
          </div>
          @if (mode() === 'fill' && data.filled && !remaining) {
            <p class="mt-2 text-xs text-fg-muted">
              Every subject already has its periods — choose Start over to rebuild the week.
            </p>
          } @else if (mode() === 'fill' && data.filled) {
            <p class="mt-2 text-xs text-fg-muted">
              Keeps the {{ data.filled }} lesson{{ data.filled === 1 ? '' : 's' }} already placed
              and adds up to {{ remaining }} more.
            </p>
          } @else if (mode() === 'replace' && data.filled) {
            <p class="mt-2 flex items-center gap-1.5 text-xs text-warning">
              <ui-icon name="warning" [size]="14" />
              Clears the {{ data.filled }} lesson{{ data.filled === 1 ? '' : 's' }} in the draft
              first.
            </p>
          }
        </fieldset>

        <div class="rounded-xl bg-surface-2 px-4 py-3">
          <p class="mb-2 text-xs font-semibold tracking-wide text-fg-muted uppercase">
            The generator always
          </p>
          <ul class="grid gap-x-4 gap-y-1.5 text-sm text-fg sm:grid-cols-2">
            @for (r of rules; track r) {
              <li class="flex gap-2">
                <ui-icon name="check" [size]="15" class="mt-0.5 shrink-0 text-success" />
                {{ r }}
              </li>
            }
          </ul>
        </div>
        <p class="text-xs text-fg-muted">
          The result is saved as a draft — review and adjust it before you publish.
        </p>
      </div>
      <div dialog-footer>
        <button uiButton variant="ghost" (click)="ref.close()">Cancel</button>
        <button uiButton icon="sparkles" (click)="ref.close(mode())">Generate draft</button>
      </div>
    </ui-dialog-shell>
  `,
})
export class GenerateDialog {
  protected readonly data = inject<GenerateDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<GenerateMode>>(DialogRef);
  protected readonly mode = signal<GenerateMode>(this.data.filled ? 'fill' : 'replace');
  protected readonly remaining = Math.max(0, this.data.target - this.data.filled);

  protected readonly modes: { id: GenerateMode; label: string; hint: string; icon: IconName }[] = [
    {
      id: 'fill',
      label: 'Fill the gaps',
      hint: 'Keep what’s placed and add the missing lessons.',
      icon: 'plus',
    },
    {
      id: 'replace',
      label: 'Start over',
      hint: 'Build the whole week again from scratch.',
      icon: 'rotate-ccw',
    },
  ];

  protected readonly rules = [
    'Keeps teachers out of two classes at once',
    'Respects teachers’ unavailable periods',
    'Stays within each teacher’s daily maximum',
    'Never double-books the section’s room',
    'Spreads each subject across the week',
    'Avoids the same subject back to back',
  ];
}
