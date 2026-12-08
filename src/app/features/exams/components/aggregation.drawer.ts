import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import { AGG_KIND, AGG_KINDS, type AggKind } from '../data-access/cumulative.models';
import type { GradingScale, IdName } from '../data-access/exams.models';
import {
  type AggComponent,
  type AggExam,
  type Aggregation,
  type AggregationInput,
  aggregationErrors,
  RESULT_ERRORS,
} from '../data-access/results.models';

export interface AggregationDrawerData {
  aggregation: Aggregation | null;
  exams: AggExam[];
  classes: IdName[];
  scales: GradingScale[];
  save: (input: AggregationInput) => Promise<unknown>;
}

/** Create or edit a combined result: which exams count, and how much each weighs. */
@Component({
  selector: 'app-aggregation-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.aggregation ? 'Edit ' + data.aggregation.name : 'New combined result'"
      description="Weights add up to 100. A class only counts the exams it sat."
    >
      @if (problems().length && tried()) {
        <ul
          role="alert"
          class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of problems(); track e) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
            </li>
          }
        </ul>
      }
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field label="Name" for="ag-name" required>
          <input
            uiInput
            id="ag-name"
            name="name"
            maxlength="80"
            placeholder="e.g. Annual result"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
          />
        </ui-form-field>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Exams and weights</legend>
          @if (!data.exams.length) {
            <p class="text-sm text-fg-muted">Create exams first.</p>
          }
          <ul class="divide-y divide-border rounded-md border border-border">
            @for (x of data.exams; track x.id) {
              @let w = weightOf(x.id);
              <li class="flex items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  uiCheckbox
                  [id]="'ag-x-' + x.id"
                  [checked]="w != null"
                  (change)="toggleExam(x)"
                />
                <label [for]="'ag-x-' + x.id" class="min-w-0 flex-1 text-sm text-fg">
                  {{ x.name }}
                  @if (!computedStatus(x.status)) {
                    <span class="block text-xs text-fg-muted">Results not computed yet</span>
                  }
                </label>
                @if (w != null) {
                  <input
                    uiInput
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    class="w-20"
                    [name]="'w-' + x.id"
                    [attr.aria-label]="x.name + ' weight'"
                    [ngModel]="w"
                    (ngModelChange)="setWeight(x.id, +$event)"
                  />
                  <span class="text-sm text-fg-muted" aria-hidden="true">%</span>
                }
              </li>
            }
          </ul>
          <p class="mt-1.5 text-xs" [class]="total() === 100 ? 'text-fg-muted' : 'text-warning'">
            Total {{ total() }}%
          </p>
        </fieldset>

        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Classes</legend>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            @for (c of data.classes; track c.id) {
              <label class="flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  uiCheckbox
                  [checked]="classIds().includes(c.id)"
                  (change)="toggleClass(c.id)"
                />
                {{ c.name }}
              </label>
            }
          </div>
        </fieldset>

        <ui-form-field label="Counts as" for="ag-kind" [hint]="kinds[kind()].hint">
          <select
            uiSelect
            id="ag-kind"
            name="kind"
            [ngModel]="kind()"
            (ngModelChange)="kind.set($event)"
          >
            @for (k of kindIds; track k) {
              <option [value]="k">{{ kinds[k].label }}</option>
            }
          </select>
        </ui-form-field>

        <ui-form-field label="Grading scale" for="ag-scale">
          <select
            uiSelect
            id="ag-scale"
            name="scale"
            [ngModel]="scaleId()"
            (ngModelChange)="scaleId.set($event)"
          >
            @for (s of data.scales; track s.id) {
              <option [value]="s.id">{{ s.name }}{{ s.is_default ? ' (default)' : '' }}</option>
            }
          </select>
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AggregationDrawer {
  protected readonly data = inject<AggregationDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly a = this.data.aggregation;
  protected readonly name = signal(this.a?.name ?? '');
  protected readonly components = signal<AggComponent[]>(
    this.a?.components.map((c) => ({ ...c })) ?? [],
  );
  protected readonly classIds = signal<string[]>(
    this.a?.class_ids ?? this.data.classes.map((c) => c.id),
  );
  protected readonly scaleId = signal(
    this.a?.grading_scale_id ??
      this.data.scales.find((s) => s.is_default)?.id ??
      this.data.scales[0]?.id ??
      '',
  );
  protected readonly kinds = AGG_KIND;
  protected readonly kindIds = AGG_KINDS;
  protected readonly kind = signal<AggKind>(this.a?.kind ?? 'other');
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);

  protected readonly total = computed(
    () => Math.round(this.components().reduce((s, c) => s + (c.weight || 0), 0) * 100) / 100,
  );
  protected readonly problems = computed(() => [
    ...aggregationErrors(
      { name: this.name(), class_ids: this.classIds(), components: this.components() },
      this.data.exams,
    ),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  protected computedStatus(s: string): boolean {
    return s === 'computed' || s === 'published' || s === 'locked';
  }

  protected weightOf(id: string): number | null {
    return this.components().find((c) => c.exam_id === id)?.weight ?? null;
  }

  /** A newly ticked exam takes its type's default weight, else what's left of 100. */
  protected toggleExam(x: AggExam): void {
    this.serverError.set(null);
    const has = this.components().some((c) => c.exam_id === x.id);
    if (has) {
      this.components.update((cs) => cs.filter((c) => c.exam_id !== x.id));
      return;
    }
    const left = Math.max(0, 100 - this.total());
    this.components.update((cs) => [
      ...cs,
      { exam_id: x.id, weight: x.default_weight ?? (left || 50) },
    ]);
  }

  protected setWeight(id: string, w: number): void {
    this.serverError.set(null);
    this.components.update((cs) =>
      cs.map((c) => (c.exam_id === id ? { ...c, weight: Number.isFinite(w) ? w : 0 } : c)),
    );
  }

  protected toggleClass(id: string): void {
    this.classIds.update((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      await this.data.save({
        name: this.name().trim(),
        class_ids: this.classIds(),
        components: this.components(),
        grading_scale_id: this.scaleId() || null,
        kind: this.kind(),
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(RESULT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
