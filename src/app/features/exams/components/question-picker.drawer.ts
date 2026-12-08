import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiEmptyState,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import {
  DIFFICULTIES,
  DIFFICULTY,
  marksLabel,
  QTYPE,
  type Question,
  QUESTION_TYPES,
} from '../data-access/questions.models';

export interface QuestionPickerData {
  section: string;
  /** Active questions of the paper's subject that aren't in the paper yet. */
  pool: Question[];
}

/** Pick questions from the bank to add to a paper's section (E8). */
@Component({
  selector: 'app-question-picker-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="'Add questions to ' + data.section">
      <div class="mb-4 grid gap-3 sm:grid-cols-3">
        <ui-form-field label="Type" for="pk-type">
          <select uiSelect id="pk-type" [ngModel]="type()" (ngModelChange)="type.set($event)">
            <option value="">All types</option>
            @for (t of types; track t) {
              <option [value]="t">{{ typeLabel[t] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Difficulty" for="pk-diff">
          <select uiSelect id="pk-diff" [ngModel]="diff()" (ngModelChange)="diff.set($event)">
            <option value="">Any</option>
            @for (d of difficulties; track d) {
              <option [value]="d">{{ diffLabel[d] }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Search" for="pk-q">
          <input
            uiInput
            id="pk-q"
            type="search"
            placeholder="Words or chapter"
            [ngModel]="q()"
            (ngModelChange)="q.set($event)"
          />
        </ui-form-field>
      </div>

      @if (!shown().length) {
        <ui-empty-state
          icon="search"
          title="No questions to add"
          [description]="
            data.pool.length
              ? 'Nothing matches these filters.'
              : 'Every active question of this subject is already in the paper.'
          "
        />
      } @else {
        <ul class="flex flex-col divide-y divide-border rounded-md border border-border">
          @for (x of shown(); track x.id) {
            <li>
              <label class="flex cursor-pointer gap-3 px-3 py-2.5 hover:bg-surface-2">
                <input
                  type="checkbox"
                  uiCheckbox
                  class="mt-0.5"
                  [checked]="picked().has(x.id)"
                  (change)="toggle(x.id)"
                />
                <span class="flex-1 text-sm">
                  <span class="line-clamp-2 text-fg">{{ x.body }}</span>
                  <span class="text-xs text-fg-muted">
                    {{ typeLabel[x.type] }} · {{ diffLabel[x.difficulty] }}
                    @if (x.chapter) {
                      · {{ x.chapter }}
                    }
                    · {{ marks(x.marks) }} mark{{ x.marks === 1 ? '' : 's' }}
                    @if (x.used_in) {
                      · in {{ x.used_in }} paper{{ x.used_in === 1 ? '' : 's' }}
                    }
                  </span>
                </span>
              </label>
            </li>
          }
        </ul>
      }

      <div drawer-footer class="flex items-center justify-end gap-2">
        <span class="mr-auto text-sm text-fg-muted">{{ picked().size }} selected</span>
        <button uiButton variant="ghost" (click)="ref.close(null)">Cancel</button>
        <button uiButton [disabled]="!picked().size" (click)="done()">Add to paper</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class QuestionPickerDrawer {
  protected readonly data = inject<QuestionPickerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Question[] | null>>(DialogRef);
  protected readonly types = QUESTION_TYPES;
  protected readonly typeLabel = QTYPE;
  protected readonly difficulties = DIFFICULTIES;
  protected readonly diffLabel = DIFFICULTY;
  protected readonly marks = marksLabel;
  protected readonly type = signal('');
  protected readonly diff = signal('');
  protected readonly q = signal('');
  protected readonly picked = signal(new Set<string>());

  protected readonly shown = computed(() => {
    const t = this.type();
    const d = this.diff();
    const q = this.q().trim().toLowerCase();
    return this.data.pool.filter(
      (x) =>
        (!t || x.type === t) &&
        (!d || x.difficulty === d) &&
        (!q || x.body.toLowerCase().includes(q) || x.chapter.toLowerCase().includes(q)),
    );
  });

  protected toggle(id: string): void {
    this.picked.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  protected done(): void {
    const ids = this.picked();
    this.ref.close(this.data.pool.filter((x) => ids.has(x.id)));
  }
}
