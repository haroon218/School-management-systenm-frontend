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
  UiSwitch,
} from '../../../shared/ui';
import type { Branch, BranchInput } from '../data-access/settings.models';

export interface BranchDrawerData {
  branch: Branch | null;
  save: (id: string | null, input: Partial<BranchInput>) => Promise<unknown>;
}

const MESSAGES: Record<string, string> = {
  plan_limit_reached: 'Your plan doesn’t allow more branches. Upgrade the plan to add one.',
  main_branch: 'The main branch can’t be deactivated.',
};

/** Add / edit a branch. */
@Component({
  selector: 'app-branch-drawer',
  imports: [ReactiveFormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.branch ? 'Edit branch' : 'Add branch'"
      description="Each branch has its own academic years, classes and fee data."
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
        <div class="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <ui-form-field label="Name" for="br-name" required [error]="err('name')">
            <input uiInput id="br-name" formControlName="name" placeholder="North Campus" />
          </ui-form-field>
          <ui-form-field
            label="Code"
            for="br-code"
            required
            [error]="err('code')"
            hint="Letters/digits"
          >
            <input
              uiInput
              id="br-code"
              formControlName="code"
              class="uppercase"
              placeholder="NORTH"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Phone" for="br-phone" [error]="err('phone')">
          <input uiInput id="br-phone" type="tel" formControlName="phone" />
        </ui-form-field>
        <ui-form-field label="Email" for="br-email" [error]="err('email')">
          <input uiInput id="br-email" type="email" formControlName="email" />
        </ui-form-field>
        <ui-form-field label="Address" for="br-line1">
          <input uiInput id="br-line1" formControlName="line1" />
        </ui-form-field>
        <ui-form-field label="City" for="br-city">
          <input uiInput id="br-city" formControlName="city" />
        </ui-form-field>
        @if (data.branch && !data.branch.is_main) {
          <ui-switch
            formControlName="active"
            description="Inactive branches are hidden from the branch switcher."
            >Active</ui-switch
          >
        }
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.branch ? 'Save' : 'Add branch' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class BranchDrawer {
  protected readonly data = inject<BranchDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly b = this.data.branch;

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [
      this.b?.name ?? '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(120)],
    ],
    code: [
      this.b?.code ?? '',
      [Validators.required, Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9]+$/)],
    ],
    phone: [this.b?.phone ?? '', Validators.maxLength(30)],
    email: [this.b?.email ?? '', [Validators.email, Validators.maxLength(254)]],
    line1: [this.b?.address?.line1 ?? ''],
    city: [this.b?.address?.city ?? ''],
    active: [(this.b?.status ?? 'active') === 'active'],
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected err(name: 'name' | 'code' | 'phone' | 'email'): string | null {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    if (c.hasError('required')) return 'Required.';
    if (c.hasError('email')) return 'Enter a valid email address.';
    if (c.hasError('pattern')) return 'Letters and digits only.';
    if (c.hasError('minlength')) return 'Too short.';
    return 'Too long.';
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const address = Object.fromEntries(
      Object.entries({ line1: v.line1.trim(), city: v.city.trim() }).filter(([, x]) => x),
    );
    const input: Partial<BranchInput> = {
      name: v.name.trim(),
      code: v.code.trim().toUpperCase(),
      phone: v.phone.trim() || null,
      email: v.email.trim() || null,
      address,
      ...(this.b && !this.b.is_main ? { status: v.active ? 'active' : 'inactive' } : {}),
    };
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(this.b?.id ?? null, input);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'branch_code_taken') {
        this.form.controls.code.setErrors({ server: p.detail });
      } else if (p.errors?.length) {
        for (const fe of p.errors) {
          const c = this.form.get(fe.field.split('.')[0]);
          if (c) c.setErrors({ server: fe.message });
          else this.error.set(fe.message);
        }
      } else {
        this.error.set(MESSAGES[p.code] ?? p.detail ?? 'Could not save the branch.');
      }
    } finally {
      this.saving.set(false);
    }
  }
}
