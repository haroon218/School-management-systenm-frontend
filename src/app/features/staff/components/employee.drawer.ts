import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  CustomFieldsEditor,
  applyCustomErrors,
  useCustomFields,
} from '../../../shared/custom-fields';
import { toE164 } from '../../../shared/utils/phone';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
  todayIso,
} from '../../../shared/ui';
import {
  type Department,
  type Designation,
  EMPLOYMENT_TYPES,
  type Employee,
  type EmployeeInput,
  type EmployeeSummary,
  type EmploymentType,
  type Gender,
  STAFF_ERRORS,
  employeePatch,
} from '../data-access/staff.models';
import { StaffApi } from '../data-access/staff.api';

export interface EmployeeDrawerData {
  employee?: Employee;
  departments: Department[];
  designations: Designation[];
  /** Create: POST body. Edit: the changed fields only. */
  save: (input: EmployeeInput) => Promise<Employee | void>;
}

/** Add or edit an employee: personal, contact, job, emergency contact and qualifications. */
@Component({
  selector: 'app-employee-drawer',
  imports: [
    CustomFieldsEditor,
    ReactiveFormsModule,
    UiButton,
    UiDatePicker,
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
      [title]="emp ? 'Edit ' + emp.full_name : 'Add staff member'"
      [description]="emp ? emp.employee_code : 'They can be linked to a login later.'"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="flex flex-col gap-6">
        <fieldset class="flex flex-col gap-4">
          <legend class="mb-3 text-sm font-semibold text-fg">Personal</legend>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="First name" for="em-first" required [error]="e('first_name')">
              <input uiInput id="em-first" formControlName="first_name" autocomplete="off" />
            </ui-form-field>
            <ui-form-field label="Last name" for="em-last" [error]="e('last_name')">
              <input uiInput id="em-last" formControlName="last_name" autocomplete="off" />
            </ui-form-field>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Gender" for="em-gender">
              <select uiSelect id="em-gender" formControlName="gender">
                <option value="">Not set</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </ui-form-field>
            <ui-form-field label="Date of birth" for="em-dob" [error]="e('dob')">
              <ui-date-picker id="em-dob" formControlName="dob" [max]="today" />
            </ui-form-field>
            <ui-form-field label="CNIC / ID" for="em-nid" [error]="e('national_id')">
              <input uiInput id="em-nid" formControlName="national_id" />
            </ui-form-field>
          </div>
        </fieldset>

        <fieldset class="flex flex-col gap-4">
          <legend class="mb-3 text-sm font-semibold text-fg">Job</legend>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Designation" for="em-desig" [error]="e('designation_id')">
              <select uiSelect id="em-desig" formControlName="designation_id">
                <option value="">None</option>
                @for (d of data.designations; track d.id) {
                  <option [value]="d.id">{{ d.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Department" for="em-dept" [error]="e('department_id')">
              <select uiSelect id="em-dept" formControlName="department_id">
                <option value="">None</option>
                @for (d of data.departments; track d.id) {
                  <option [value]="d.id">{{ d.name }}</option>
                }
              </select>
            </ui-form-field>
          </div>
          <ui-form-field
            label="Reports to"
            for="em-mgr"
            hint="Approves their requests when a workflow asks for the reporting manager"
            [error]="e('reports_to_id')"
          >
            <select uiSelect id="em-mgr" formControlName="reports_to_id">
              <option value="">No one</option>
              @if (emp?.reports_to_id && !hasManager(emp!.reports_to_id!)) {
                <option [value]="emp!.reports_to_id">{{ emp!.reports_to_name }}</option>
              }
              @for (m of managers(); track m.id) {
                <option [value]="m.id">{{ m.full_name }}</option>
              }
            </select>
          </ui-form-field>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Employment" for="em-type">
              <select uiSelect id="em-type" formControlName="employment_type">
                @for (t of types; track t.value) {
                  <option [value]="t.value">{{ t.label }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Joining date" for="em-join" required [error]="e('joining_date')">
              <ui-date-picker id="em-join" formControlName="joining_date" />
            </ui-form-field>
            <ui-form-field
              label="Employee code"
              for="em-code"
              [error]="e('employee_code')"
              [hint]="emp ? 'Fixed once issued' : 'Blank = next number'"
            >
              <input uiInput id="em-code" formControlName="employee_code" class="uppercase" />
            </ui-form-field>
          </div>
          <ui-switch
            formControlName="is_teaching"
            description="Teachers can be given classes, subjects and a homeroom."
          >
            Teaching staff
          </ui-switch>
        </fieldset>

        <fieldset class="flex flex-col gap-4">
          <legend class="mb-3 text-sm font-semibold text-fg">Contact</legend>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field label="Phone" for="em-phone" [error]="e('phone')">
              <input uiInput id="em-phone" type="tel" formControlName="phone" />
            </ui-form-field>
            <ui-form-field label="Email" for="em-email" [error]="e('email')">
              <input uiInput id="em-email" type="email" formControlName="email" />
            </ui-form-field>
          </div>
          <div class="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <ui-form-field label="Address" for="em-line1">
              <input uiInput id="em-line1" formControlName="line1" />
            </ui-form-field>
            <ui-form-field label="City" for="em-city">
              <input uiInput id="em-city" formControlName="city" />
            </ui-form-field>
          </div>
          <div class="grid gap-4 sm:grid-cols-3">
            <ui-form-field label="Emergency contact" for="em-ec-name">
              <input uiInput id="em-ec-name" formControlName="ec_name" />
            </ui-form-field>
            <ui-form-field label="Their phone" for="em-ec-phone">
              <input uiInput id="em-ec-phone" type="tel" formControlName="ec_phone" />
            </ui-form-field>
            <ui-form-field label="Relationship" for="em-ec-rel">
              <input uiInput id="em-ec-rel" formControlName="ec_rel" placeholder="Spouse" />
            </ui-form-field>
          </div>
        </fieldset>

        @if (custom.fields().length) {
          <fieldset>
            <legend class="mb-3 text-sm font-semibold text-fg">More details</legend>
            <app-custom-fields-editor
              idPrefix="em-"
              [fields]="custom.fields()"
              [group]="custom.group()"
            />
          </fieldset>
        }

        <fieldset class="flex flex-col gap-3" formArrayName="qualifications">
          <legend class="mb-3 text-sm font-semibold text-fg">Qualifications</legend>
          @for (q of form.controls.qualifications.controls; track q; let i = $index) {
            <div
              class="grid gap-2 sm:grid-cols-[2fr_2fr_5rem_auto] sm:items-end"
              [formGroupName]="i"
            >
              <ui-form-field [label]="i === 0 ? 'Degree' : ''" [for]="'em-q-deg-' + i">
                <input
                  uiInput
                  [id]="'em-q-deg-' + i"
                  formControlName="degree"
                  placeholder="B.Ed."
                  [attr.aria-label]="'Degree ' + (i + 1)"
                />
              </ui-form-field>
              <ui-form-field [label]="i === 0 ? 'Institution' : ''" [for]="'em-q-inst-' + i">
                <input
                  uiInput
                  [id]="'em-q-inst-' + i"
                  formControlName="institution"
                  [attr.aria-label]="'Institution ' + (i + 1)"
                />
              </ui-form-field>
              <ui-form-field [label]="i === 0 ? 'Year' : ''" [for]="'em-q-year-' + i">
                <input
                  uiInput
                  [id]="'em-q-year-' + i"
                  formControlName="year"
                  inputmode="numeric"
                  maxlength="4"
                  [attr.aria-label]="'Year ' + (i + 1)"
                />
              </ui-form-field>
              <button
                uiButton
                type="button"
                variant="ghost"
                size="sm"
                icon="trash"
                [attr.aria-label]="'Remove qualification ' + (i + 1)"
                (click)="form.controls.qualifications.removeAt(i)"
              ></button>
            </div>
          }
          <div>
            <button
              uiButton
              type="button"
              variant="outline"
              size="sm"
              icon="plus"
              (click)="addQualification()"
            >
              Add qualification
            </button>
          </div>
        </fieldset>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ emp ? 'Save' : 'Add staff member' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EmployeeDrawer {
  protected readonly data = inject<EmployeeDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Employee | true>>(DialogRef);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly emp = this.data.employee;
  protected readonly types = EMPLOYMENT_TYPES;
  protected readonly today = todayIso();
  protected readonly custom = useCustomFields('employee', this.emp?.custom_fields);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly api = inject(StaffApi);
  protected readonly managers = signal<EmployeeSummary[]>([]);

  protected hasManager(id: string): boolean {
    return this.managers().some((m) => m.id === id);
  }

  protected readonly form = this.fb.group({
    first_name: [this.emp?.first_name ?? '', [Validators.required, Validators.maxLength(80)]],
    last_name: [this.emp?.last_name ?? '', Validators.maxLength(80)],
    gender: [(this.emp?.gender ?? '') as Gender | ''],
    dob: [this.emp?.dob ?? ''],
    national_id: [this.emp?.national_id ?? '', Validators.maxLength(40)],
    phone: [this.emp?.phone ?? '', Validators.maxLength(30)],
    email: [this.emp?.email ?? '', [Validators.email, Validators.maxLength(254)]],
    line1: [this.emp?.address?.line1 ?? ''],
    city: [this.emp?.address?.city ?? ''],
    designation_id: [this.emp?.designation_id ?? ''],
    department_id: [this.emp?.department_id ?? ''],
    reports_to_id: [this.emp?.reports_to_id ?? ''],
    employment_type: [(this.emp?.employment_type ?? 'permanent') as EmploymentType],
    joining_date: [this.emp?.joining_date ?? todayIso(), Validators.required],
    employee_code: [this.emp?.employee_code ?? '', Validators.maxLength(30)],
    is_teaching: [this.emp?.is_teaching ?? false],
    ec_name: [this.emp?.emergency_contact?.name ?? ''],
    ec_phone: [this.emp?.emergency_contact?.phone ?? ''],
    ec_rel: [this.emp?.emergency_contact?.relationship ?? ''],
    qualifications: this.fb.array(
      (this.emp?.qualifications ?? []).map((q) =>
        this.qualification(q.degree, q.institution, q.year),
      ),
    ),
  });

  constructor() {
    if (this.emp) this.form.controls.employee_code.disable();
    // Possible managers: active staff other than this person (silent; the field just stays short on error).
    this.api.list({ status: 'active' }, { limit: 100 }).subscribe({
      next: (r) => this.managers.set(r.data.filter((m) => m.id !== this.emp?.id)),
      error: () => undefined,
    });
    // A designation brings its teaching flag, as on the backend.
    this.form.controls.designation_id.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      const d = this.data.designations.find((x) => x.id === id);
      if (d) this.form.controls.is_teaching.setValue(d.is_teaching);
    });
  }

  private qualification(degree = '', institution = '', year = '') {
    return this.fb.group({ degree: [degree], institution: [institution], year: [year] });
  }

  protected addQualification(): void {
    this.form.controls.qualifications.push(this.qualification());
  }

  protected e(name: keyof typeof this.form.controls): string | null {
    const c: AbstractControl = this.form.controls[name];
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    if (c.hasError('required')) return 'Required.';
    if (c.hasError('email')) return 'Enter a valid email.';
    return 'Too long.';
  }

  private value(): EmployeeInput {
    const v = this.form.getRawValue();
    const t = (s: string) => s.trim();
    const ec = { name: t(v.ec_name), phone: toE164(v.ec_phone), relationship: t(v.ec_rel) };
    const address = { line1: t(v.line1), city: t(v.city) };
    const strip = <T extends object>(o: T) =>
      Object.fromEntries(Object.entries(o).filter(([, x]) => x)) as Partial<T>;
    return {
      first_name: t(v.first_name),
      last_name: t(v.last_name),
      gender: v.gender,
      dob: v.dob,
      national_id: t(v.national_id),
      phone: toE164(v.phone),
      email: t(v.email).toLowerCase(),
      address: strip(address),
      designation_id: v.designation_id,
      department_id: v.department_id,
      reports_to_id: v.reports_to_id,
      employment_type: v.employment_type,
      joining_date: v.joining_date,
      employee_code: t(v.employee_code).toUpperCase(),
      is_teaching: v.is_teaching,
      emergency_contact: strip(ec),
      qualifications: v.qualifications
        .map((q) => strip({ degree: t(q.degree), institution: t(q.institution), year: t(q.year) }))
        .filter((q) => q.degree)
        .map((q) => ({ degree: q.degree!, ...q })),
    };
  }

  /** POST body: blanks left out. */
  private createBody(v: EmployeeInput): EmployeeInput {
    return Object.fromEntries(
      Object.entries(v).filter(([, x]) => x !== '' && x !== undefined),
    ) as EmployeeInput;
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    const customOk = this.custom.check();
    if (this.form.invalid || !customOk) return;
    const v = this.value();
    let body: EmployeeInput;
    if (this.emp) {
      // The code is fixed once issued (PATCH doesn't take it).
      body = employeePatch(this.emp, { ...v, employee_code: undefined });
      const custom = this.custom.value(true);
      if (custom) body.custom_fields = custom;
      if (!Object.keys(body).length) {
        this.ref.close();
        return;
      }
    } else body = { ...this.createBody(v), custom_fields: this.custom.value() };
    this.saving.set(true);
    this.error.set(null);
    try {
      const saved = await this.data.save(body);
      this.ref.close(saved ?? true);
    } catch (e) {
      const raw = toProblem(e);
      const p = applyCustomErrors(this.custom.group(), raw);
      let shown = p !== raw;
      for (const fe of p.errors ?? []) {
        const c = (this.form.controls as Record<string, AbstractControl>)[fe.field];
        if (c) {
          c.setErrors({ server: fe.message });
          c.markAsTouched();
          shown = true;
        }
      }
      if (p.code === 'employee_code_taken') {
        this.form.controls.employee_code.setErrors({ server: STAFF_ERRORS[p.code] });
        this.form.controls.employee_code.markAsTouched();
        shown = true;
      }
      this.error.set(
        shown
          ? 'Check the highlighted fields.'
          : (STAFF_ERRORS[p.code] ?? p.detail ?? 'Could not save.'),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
