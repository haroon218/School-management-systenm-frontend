import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';
import {
  FEES_ERRORS,
  FREQUENCIES,
  type FeeHead,
  type FeeHeadInput,
  type Frequency,
} from '../data-access/fees.models';

export interface HeadDrawerData {
  head?: FeeHead;
  save: (input: FeeHeadInput) => Promise<unknown>;
}

/** Add or edit a fee head. */
@Component({
  selector: 'app-head-drawer',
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
      [title]="data.head ? 'Edit ' + data.head.name : 'Add fee head'"
      description="Fee heads are shared by every branch and year."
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
        <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <ui-form-field label="Name" for="fh-name" required [error]="err('name')">
            <input uiInput id="fh-name" formControlName="name" placeholder="Tuition fee" />
          </ui-form-field>
          <ui-form-field label="Code" for="fh-code" required [error]="err('code')">
            <input
              uiInput
              id="fh-code"
              formControlName="code"
              class="uppercase"
              placeholder="TUITION"
            />
          </ui-form-field>
        </div>
        <ui-form-field
          label="Charged"
          for="fh-freq"
          hint="The default for new structure lines; each line can override it."
        >
          <select uiSelect id="fh-freq" formControlName="frequency">
            @for (f of frequencies; track f.value) {
              <option [value]="f.value">{{ f.label }}</option>
            }
          </select>
        </ui-form-field>
        <ui-switch
          formControlName="is_refundable"
          description="Returned when the student leaves (e.g. security deposit)."
        >
          Refundable
        </ui-switch>
        <ui-switch formControlName="is_taxable" description="Tax is added on invoices."
          >Taxable</ui-switch
        >
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.head ? 'Save' : 'Add fee head' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class HeadDrawer {
  protected readonly data = inject<HeadDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly frequencies = FREQUENCIES;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.data.head?.name ?? '', [Validators.required, Validators.maxLength(80)]],
    code: [this.data.head?.code ?? '', [Validators.required, Validators.maxLength(30)]],
    frequency: [(this.data.head?.frequency ?? 'monthly') as Frequency],
    is_refundable: [this.data.head?.is_refundable ?? false],
    is_taxable: [this.data.head?.is_taxable ?? false],
  });

  protected err(name: 'name' | 'code'): string | null {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    return c.hasError('required') ? 'Required.' : 'Too long.';
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({ ...v, name: v.name.trim(), code: v.code.trim().toUpperCase() });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fe = p.errors?.find((x) => x.field === 'name' || x.field === 'code');
      if (p.code === 'fee_head_code_taken' || fe) {
        const c = this.form.controls[(fe?.field as 'name' | 'code') ?? 'code'];
        c.setErrors({ server: fe?.message ?? FEES_ERRORS[p.code] });
        c.markAsTouched();
      } else this.error.set(FEES_ERRORS[p.code] ?? p.detail ?? 'Could not save.');
    } finally {
      this.saving.set(false);
    }
  }
}
