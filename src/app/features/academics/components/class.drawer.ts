import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
} from '../../../shared/ui';
import type { ClassInput, ClassLevel, SchoolClass } from '../data-access/academics.models';
import { applyError, fieldError } from './form-error';

export interface ClassDrawerData {
  cls: SchoolClass | null;
  levels: ClassLevel[];
  nextSort: number;
  save: (id: string | null, input: Partial<ClassInput>) => Promise<unknown>;
}

/** Add / edit a class (grade). */
@Component({
  selector: 'app-class-drawer',
  imports: [ReactiveFormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.cls ? 'Edit class' : 'Add class'"
      description="Classes stay from year to year; sections belong to one academic year."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-4" novalidate>
        <div class="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <ui-form-field label="Name" for="cl-name" required [error]="err('name')">
            <input uiInput id="cl-name" formControlName="name" placeholder="Class 1" />
          </ui-form-field>
          <ui-form-field label="Code" for="cl-code" required [error]="err('code')">
            <input uiInput id="cl-code" formControlName="code" class="uppercase" placeholder="C1" />
          </ui-form-field>
        </div>
        <ui-form-field label="Level" for="cl-level" hint="Groups classes on reports, e.g. Primary.">
          <select uiSelect id="cl-level" formControlName="level">
            <option value="">No level</option>
            @for (l of data.levels; track l.id) {
              <option [value]="l.id">{{ l.name }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field
          label="Order"
          for="cl-sort"
          [error]="err('sort')"
          hint="Lower numbers come first (promotion goes up this order)."
        >
          <input
            uiInput
            id="cl-sort"
            type="number"
            min="0"
            max="10000"
            formControlName="sort"
            class="w-32"
          />
        </ui-form-field>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.cls ? 'Save' : 'Add class' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ClassDrawer {
  protected readonly data = inject<ClassDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly c = this.data.cls;

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.c?.name ?? '', [Validators.required, Validators.maxLength(60)]],
    code: [
      this.c?.code ?? '',
      [Validators.required, Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9-]+$/)],
    ],
    level: [this.c?.class_level_id ?? ''],
    sort: [this.c?.sort ?? this.data.nextSort, [Validators.min(0), Validators.max(10000)]],
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected err(name: 'name' | 'code' | 'sort'): string | null {
    return fieldError(this.form.controls[name]);
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.c?.id ?? null, {
        name: v.name.trim(),
        code: v.code.trim().toUpperCase(),
        class_level_id: v.level || null,
        sort: Number(v.sort) || 0,
      });
      this.ref.close(true);
    } catch (e) {
      this.error.set(
        applyError(this.form, e, { class_code_taken: 'code' }, 'Could not save the class.'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
