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
  UiSwitch,
} from '../../../shared/ui';
import {
  type Band,
  bandErrors,
  EXAM_ERRORS,
  type GradingScale,
  type ScaleInput,
  type ScaleType,
  sortBands,
} from '../data-access/exams.models';

export interface ScaleDrawerData {
  scale: GradingScale | null;
  save: (input: ScaleInput) => Promise<unknown>;
}

/** Create or edit a grading scale: percentage bands, highest first. */
@Component({
  selector: 'app-scale-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.scale ? 'Edit ' + data.scale.name : 'New grading scale'"
      description="Bands cover 0–100% without gaps; each starts 0.01 above the one below."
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
        <div class="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <ui-form-field label="Name" for="gs-name" required>
            <input
              uiInput
              id="gs-name"
              name="name"
              maxlength="60"
              [ngModel]="name()"
              (ngModelChange)="name.set($event)"
            />
          </ui-form-field>
          <ui-form-field label="Type" for="gs-type">
            <select
              uiSelect
              id="gs-type"
              name="type"
              [ngModel]="type()"
              (ngModelChange)="type.set($event)"
            >
              <option value="grade">Grades</option>
              <option value="gpa">Grades + GPA</option>
            </select>
          </ui-form-field>
        </div>
        <ui-switch
          name="default"
          [ngModel]="isDefault()"
          (ngModelChange)="isDefault.set($event)"
          [disabled]="!!data.scale?.is_default"
          description="New exams use it unless you pick another."
        >
          Default scale
        </ui-switch>

        <table class="w-full text-sm">
          <caption class="sr-only">
            Grade bands
          </caption>
          <thead>
            <tr class="text-left text-xs text-fg-muted">
              <th scope="col" class="pb-1.5 font-medium">Grade</th>
              <th scope="col" class="pb-1.5 font-medium">From %</th>
              <th scope="col" class="pb-1.5 font-medium">To %</th>
              @if (type() === 'gpa') {
                <th scope="col" class="pb-1.5 font-medium">Points</th>
              }
              <th scope="col" class="pb-1.5 font-medium">Fail</th>
              <th scope="col"><span class="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            @for (b of bands(); track $index; let i = $index) {
              <tr>
                <td class="py-1 pr-2">
                  <input
                    uiInput
                    class="w-16"
                    maxlength="8"
                    [name]="'g-' + i"
                    [attr.aria-label]="'Grade ' + (i + 1)"
                    [ngModel]="b.grade"
                    (ngModelChange)="patch(i, { grade: $event })"
                  />
                </td>
                <td class="py-1 pr-2">
                  <input
                    uiInput
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    class="w-20"
                    [name]="'min-' + i"
                    [attr.aria-label]="(b.grade || 'Band') + ' from'"
                    [ngModel]="b.min_percent"
                    (ngModelChange)="patch(i, { min_percent: +$event })"
                  />
                </td>
                <td class="py-1 pr-2">
                  <input
                    uiInput
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    class="w-20"
                    [name]="'max-' + i"
                    [attr.aria-label]="(b.grade || 'Band') + ' to'"
                    [ngModel]="b.max_percent"
                    (ngModelChange)="patch(i, { max_percent: +$event })"
                  />
                </td>
                @if (type() === 'gpa') {
                  <td class="py-1 pr-2">
                    <input
                      uiInput
                      type="number"
                      min="0"
                      max="5"
                      step="0.1"
                      class="w-16"
                      [name]="'pt-' + i"
                      [attr.aria-label]="(b.grade || 'Band') + ' grade point'"
                      [ngModel]="b.grade_point"
                      (ngModelChange)="
                        patch(i, { grade_point: $event === '' || $event == null ? null : +$event })
                      "
                    />
                  </td>
                }
                <td class="py-1 pr-2">
                  <input
                    type="checkbox"
                    uiCheckbox
                    [attr.aria-label]="(b.grade || 'Band') + ' is a fail'"
                    [checked]="b.is_fail"
                    (change)="patch(i, { is_fail: !b.is_fail })"
                  />
                </td>
                <td class="py-1 text-right">
                  <button
                    uiButton
                    type="button"
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Remove ' + (b.grade || 'band')"
                    (click)="remove(i)"
                  ></button>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div>
          <button uiButton type="button" variant="outline" size="sm" icon="plus" (click)="add()">
            Add grade
          </button>
        </div>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save scale</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ScaleDrawer {
  protected readonly data = inject<ScaleDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly name = signal(this.data.scale?.name ?? '');
  protected readonly type = signal<ScaleType>(this.data.scale?.type ?? 'grade');
  protected readonly isDefault = signal(this.data.scale?.is_default ?? false);
  protected readonly bands = signal<Band[]>(
    sortBands(
      this.data.scale?.bands ?? [
        {
          min_percent: 50,
          max_percent: 100,
          grade: 'P',
          grade_point: null,
          remark: 'Pass',
          is_fail: false,
        },
        {
          min_percent: 0,
          max_percent: 49.99,
          grade: 'F',
          grade_point: null,
          remark: 'Fail',
          is_fail: true,
        },
      ],
    ),
  );
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly problems = computed(() => [
    ...(this.name().trim() ? [] : ['Name the scale.']),
    ...bandErrors(this.type(), this.bands()),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  protected patch(i: number, x: Partial<Band>): void {
    this.serverError.set(null);
    this.bands.update((bs) => bs.map((b, k) => (k === i ? { ...b, ...x } : b)));
  }

  protected remove(i: number): void {
    this.bands.update((bs) => bs.filter((_, k) => k !== i));
  }

  /** A new band takes the bottom of the lowest one's range. */
  protected add(): void {
    const bs = sortBands(this.bands());
    const low = bs.at(-1);
    if (!low || low.max_percent - low.min_percent < 1) {
      this.bands.set([
        ...bs,
        {
          min_percent: 0,
          max_percent: 0,
          grade: '',
          grade_point: null,
          remark: '',
          is_fail: false,
        },
      ]);
      return;
    }
    const split =
      Math.round((low.min_percent + (low.max_percent - low.min_percent) / 2) * 100) / 100;
    this.bands.set([
      ...bs.slice(0, -1),
      { ...low, min_percent: split },
      {
        min_percent: low.min_percent,
        max_percent: Math.round((split - 0.01) * 100) / 100,
        grade: '',
        grade_point: null,
        remark: '',
        is_fail: low.is_fail,
      },
    ]);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      await this.data.save({
        name: this.name().trim(),
        type: this.type(),
        is_default: this.isDefault(),
        bands: sortBands(this.bands()).map((b) => ({ ...b, grade: b.grade.trim() })),
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(EXAM_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
