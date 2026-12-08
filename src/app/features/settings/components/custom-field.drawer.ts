import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { applyProblem, controlError } from '../../../core/http/problem';
import {
  CUSTOM_FIELD_ERRORS,
  CUSTOM_FIELD_TYPES,
  CustomFieldsApi,
  keyFromLabel,
  parseOptions,
  type CustomEntity,
  type CustomField,
  type CustomFieldInput,
  type CustomFieldType,
} from '../../../shared/custom-fields';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';

export interface CustomFieldDrawerData {
  entity: CustomEntity;
  record: string;
  field: CustomField | null;
}

/** Add or edit one custom field. Key and type are fixed once created (saved values depend on them). */
@Component({
  selector: 'app-custom-field-drawer',
  imports: [
    ReactiveFormsModule,
    UiButton,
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
      [title]="field ? 'Edit ' + field.label : 'Add a ' + data.record + ' field'"
      [description]="
        field
          ? 'Changes apply to every ' + data.record + ' record.'
          : 'It appears on every ' + data.record + ' form and profile.'
      "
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
        <ui-form-field label="Label" for="cfd-label" required [error]="e('label', 'Label')">
          <input
            uiInput
            id="cfd-label"
            formControlName="label"
            maxlength="60"
            autocomplete="off"
            (input)="syncKey()"
          />
        </ui-form-field>
        <ui-form-field
          label="Type"
          for="cfd-type"
          required
          [hint]="field ? 'The type can’t change once saved.' : typeHint()"
        >
          <select uiSelect id="cfd-type" formControlName="type">
            @for (t of types; track t.value) {
              <option [value]="t.value">{{ t.label }}</option>
            }
          </select>
        </ui-form-field>
        @if (hasOptions()) {
          <ui-form-field
            label="Options"
            for="cfd-options"
            required
            hint="One per line, in the order they should appear."
            [error]="e('options', 'Options')"
          >
            <textarea uiInput id="cfd-options" rows="5" formControlName="options"></textarea>
          </ui-form-field>
        }
        <ui-form-field
          label="Help text"
          for="cfd-help"
          hint="Shown under the field on forms."
          [error]="e('help', 'Help text')"
        >
          <input uiInput id="cfd-help" formControlName="help" maxlength="200" />
        </ui-form-field>
        <div class="flex flex-col gap-3 rounded-lg border border-border p-3">
          <ui-switch formControlName="required" [description]="requiredHint()">
            Required
          </ui-switch>
          @if (data.entity !== 'guardian') {
            <ui-switch
              formControlName="in_list"
              description="Adds a column to exports and the register reports."
            >
              Show in lists and reports
            </ui-switch>
          }
          @if (field) {
            <ui-switch
              formControlName="is_active"
              description="Turned-off fields disappear from forms; saved values are kept."
            >
              Active
            </ui-switch>
          }
        </div>
        <details class="text-sm" [open]="!!form.controls.key.errors?.['server']">
          <summary class="cursor-pointer text-fg-muted">Advanced</summary>
          <ui-form-field
            class="mt-3"
            label="Key"
            for="cfd-key"
            [hint]="
              field
                ? 'Used in imports and the API. It can’t change once saved.'
                : 'Used in imports and the API. Lowercase letters, digits and _.'
            "
            [error]="e('key', 'Key')"
          >
            <input
              uiInput
              id="cfd-key"
              class="font-mono"
              formControlName="key"
              maxlength="40"
              (input)="keyEdited = true"
            />
          </ui-form-field>
        </details>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ field ? 'Save' : 'Add field' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class CustomFieldDrawer {
  protected readonly data = inject<CustomFieldDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(CustomFieldsApi);
  protected readonly field = this.data.field;
  protected readonly types = CUSTOM_FIELD_TYPES;
  protected keyEdited = !!this.field;

  protected readonly form = new FormGroup({
    label: new FormControl(this.field?.label ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(60)],
    }),
    key: new FormControl(this.field?.key ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[a-z][a-z0-9_]{1,39}$/)],
    }),
    type: new FormControl<CustomFieldType>(this.field?.type ?? 'text', { nonNullable: true }),
    options: new FormControl((this.field?.options ?? []).join('\n'), { nonNullable: true }),
    help: new FormControl(this.field?.help ?? '', {
      nonNullable: true,
      validators: Validators.maxLength(200),
    }),
    required: new FormControl(this.field?.required ?? false, { nonNullable: true }),
    in_list: new FormControl(this.field?.in_list ?? false, { nonNullable: true }),
    is_active: new FormControl(this.field?.is_active ?? true, { nonNullable: true }),
  });
  private readonly type = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  protected readonly hasOptions = computed(
    () => this.type() === 'select' || this.type() === 'multiselect',
  );
  protected readonly typeHint = computed(
    () => CUSTOM_FIELD_TYPES.find((t) => t.value === this.type())?.hint ?? '',
  );
  protected readonly requiredHint = computed(() =>
    this.type() === 'boolean'
      ? 'A tick box always has an answer (unticked means No).'
      : this.field
        ? 'Checked when a ' + this.data.record + ' is next saved; existing records aren’t blocked.'
        : 'Forms can’t be saved without it.',
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    if (this.field) {
      this.form.controls.key.disable();
      this.form.controls.type.disable();
    }
  }

  protected syncKey(): void {
    if (!this.keyEdited)
      this.form.controls.key.setValue(keyFromLabel(this.form.controls.label.value));
  }

  protected e(name: keyof typeof this.form.controls, label: string): string | null {
    const c = this.form.controls[name];
    if (name === 'key' && c.touched && c.hasError('pattern'))
      return 'Use 2–40 lowercase letters, digits or _, starting with a letter.';
    return controlError(c, label);
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    const options = this.hasOptions() ? parseOptions(this.form.controls.options.value) : [];
    if (this.hasOptions() && !options.length) {
      this.form.controls.options.setErrors({ required: true });
    }
    if (this.form.invalid) {
      if (this.form.controls.key.invalid) this.openAdvanced();
      return;
    }
    const v = this.form.getRawValue();
    const body: CustomFieldInput = {
      label: v.label.trim(),
      options,
      help: v.help.trim(),
      required: v.required,
      in_list: v.in_list,
      is_active: v.is_active,
      ...(this.field ? {} : { entity: this.data.entity, key: v.key, type: v.type }),
    };
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.save(this.field?.id ?? null, body));
      this.ref.close(true);
    } catch (e) {
      this.error.set(applyProblem(this.form, e, { codes: CUSTOM_FIELD_ERRORS }));
      if (this.form.controls.key.errors?.['server']) this.openAdvanced();
    } finally {
      this.saving.set(false);
    }
  }

  private openAdvanced(): void {
    document
      .querySelector<HTMLDetailsElement>('app-custom-field-drawer details')
      ?.setAttribute('open', '');
  }
}
