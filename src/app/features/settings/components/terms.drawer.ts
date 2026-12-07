import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiIcon,
  UiInput,
  addDays,
} from '../../../shared/ui';
import { checkTerms, type AcademicYear, type Term } from '../data-access/settings.models';
import { problemMessage } from '../../../core/http/problem';

export interface TermsDrawerData {
  year: AcademicYear;
  save: (id: string, terms: Term[]) => Promise<unknown>;
}

/** Edit a year's terms (replaced as a whole). Checks order, bounds and overlaps before saving. */
@Component({
  selector: 'app-terms-drawer',
  imports: [FormsModule, UiButton, UiDatePicker, UiDrawerShell, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="'Terms · ' + data.year.name"
      [description]="'Between ' + data.year.start_date + ' and ' + data.year.end_date + '.'"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <ol class="flex flex-col gap-3">
        @for (t of terms(); track $index; let i = $index) {
          <li class="rounded-lg border border-border p-3" [class.border-danger]="problem(i)">
            <div class="mb-2 flex items-center gap-2">
              <input
                uiInput
                class="flex-1"
                [attr.aria-label]="'Term ' + (i + 1) + ' name'"
                maxlength="40"
                [ngModel]="t.name"
                (ngModelChange)="patch(i, { name: $event })"
              />
              <button
                uiButton
                type="button"
                variant="ghost"
                size="icon"
                icon="trash"
                [attr.aria-label]="'Remove term ' + (i + 1)"
                (click)="remove(i)"
              ></button>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <ui-date-picker
                placeholder="Starts"
                [min]="data.year.start_date"
                [max]="data.year.end_date"
                [ngModel]="t.start_date || null"
                (ngModelChange)="patch(i, { start_date: $event ?? '' })"
              />
              <ui-date-picker
                placeholder="Ends"
                [min]="data.year.start_date"
                [max]="data.year.end_date"
                [ngModel]="t.end_date || null"
                (ngModelChange)="patch(i, { end_date: $event ?? '' })"
              />
            </div>
            @if (submitted() && problem(i); as msg) {
              <p class="mt-2 text-xs text-danger">{{ msg }}</p>
            }
          </li>
        } @empty {
          <li
            class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-fg-muted"
          >
            No terms. Exams and report cards can still use the whole year.
          </li>
        }
      </ol>
      <button
        uiButton
        type="button"
        variant="ghost"
        size="sm"
        icon="plus"
        class="mt-3"
        (click)="add()"
      >
        Add term
      </button>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save terms</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class TermsDrawer {
  protected readonly data = inject<TermsDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);

  protected readonly terms = signal<Term[]>(this.data.year.terms.map((t) => ({ ...t })));
  protected readonly problems = computed(() => checkTerms(this.terms(), this.data.year));
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected problem(i: number): string | null {
    return this.problems().find((p) => p.index === i)?.message ?? null;
  }

  protected patch(i: number, change: Partial<Term>): void {
    this.terms.update((ts) => ts.map((t, j) => (j === i ? { ...t, ...change } : t)));
  }

  protected add(): void {
    const ts = this.terms();
    const last = ts.at(-1);
    const start = last?.end_date ? addDays(last.end_date, 1) : this.data.year.start_date;
    this.terms.set([
      ...ts,
      {
        name: `Term ${ts.length + 1}`,
        start_date: start <= this.data.year.end_date ? start : '',
        end_date: this.data.year.end_date,
      },
    ]);
  }

  protected remove(i: number): void {
    this.terms.update((ts) => ts.filter((_, j) => j !== i));
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.problems().length) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const sorted = [...this.terms()].sort((a, b) => a.start_date.localeCompare(b.start_date));
      await this.data.save(
        this.data.year.id,
        sorted.map((t) => ({ ...t, name: t.name.trim() })),
      );
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { fallback: 'Could not save the terms.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
