import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiInput,
  UiSelect,
  todayIso,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  ADM_ERRORS,
  answerErrors,
  type Application,
  type ApplicationInput,
  applicationErrors,
  type Enquiry,
  type FormField,
  type Lookups,
  type Relationship,
  RELATIONSHIP_LABEL,
} from '../data-access/admissions.models';
import { AnswerFields, type Answers, compactAnswers } from './answer-fields';
import { AdmProblems } from './problems';
import { problemMessage } from '../../../core/http/problem';

export interface ApplicationDrawerData {
  application: Application | null;
  enquiry: Enquiry | null;
  branchId: string;
  lookups: Lookups;
  fields: FormField[];
  defaultFeeMinor: number;
  save: (input: ApplicationInput) => Promise<Application>;
}

/** Enter an application at the office (optionally from an enquiry) or edit an open one. */
@Component({
  selector: 'app-application-drawer',
  imports: [
    FormsModule,
    AdmProblems,
    AnswerFields,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.application ? 'Edit ' + data.application.application_no : 'New application'"
      [description]="
        data.enquiry
          ? 'From the enquiry by ' + data.enquiry.guardian_name + '.'
          : 'Applying for ' + (data.lookups.academic_year?.name ?? 'the active year') + '.'
      "
    >
      <app-adm-problems [items]="tried() ? problems() : []" />
      <form class="flex flex-col gap-5" novalidate (submit)="$event.preventDefault(); submit()">
        <fieldset class="grid gap-4 sm:grid-cols-2">
          <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
            Child
          </legend>
          <ui-form-field label="First name" for="ap-first" required>
            <input
              uiInput
              id="ap-first"
              name="first_name"
              maxlength="80"
              [ngModel]="m().first_name"
              (ngModelChange)="set('first_name', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Last name" for="ap-last">
            <input
              uiInput
              id="ap-last"
              name="last_name"
              maxlength="80"
              [ngModel]="m().last_name"
              (ngModelChange)="set('last_name', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Date of birth" for="ap-dob" required>
            <ui-date-picker
              id="ap-dob"
              name="dob"
              [max]="today"
              [ngModel]="m().dob || null"
              (ngModelChange)="set('dob', $event ?? '')"
            />
          </ui-form-field>
          <ui-form-field label="Gender" for="ap-gender" required>
            <select
              uiSelect
              id="ap-gender"
              name="gender"
              [ngModel]="m().gender"
              (ngModelChange)="set('gender', $event)"
            >
              <option value="" disabled>Select…</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </ui-form-field>
          <ui-form-field label="Class" for="ap-class" required>
            <select
              uiSelect
              id="ap-class"
              name="class_id"
              [ngModel]="m().class_id"
              (ngModelChange)="set('class_id', $event)"
            >
              <option value="" disabled>Select…</option>
              @for (c of data.lookups.classes; track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Previous school" for="ap-prev">
            <input
              uiInput
              id="ap-prev"
              name="previous_school"
              maxlength="160"
              [ngModel]="m().previous_school ?? ''"
              (ngModelChange)="set('previous_school', $event)"
            />
          </ui-form-field>
        </fieldset>
        <fieldset class="grid gap-4 sm:grid-cols-2">
          <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
            Parent or guardian
          </legend>
          <ui-form-field label="Name" for="ap-gname" required>
            <input
              uiInput
              id="ap-gname"
              name="guardian_name"
              maxlength="120"
              [ngModel]="m().guardian_name"
              (ngModelChange)="set('guardian_name', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Relationship" for="ap-rel">
            <select
              uiSelect
              id="ap-rel"
              name="guardian_relationship"
              [ngModel]="m().guardian_relationship"
              (ngModelChange)="set('guardian_relationship', $event)"
            >
              @for (r of relationships; track r) {
                <option [value]="r">{{ relLabel[r] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field
            label="Phone"
            for="ap-phone"
            required
            hint="An existing parent with this number is linked at enrolment."
          >
            <input
              uiInput
              id="ap-phone"
              name="guardian_phone"
              type="tel"
              maxlength="30"
              [ngModel]="m().guardian_phone"
              (ngModelChange)="set('guardian_phone', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Email" for="ap-email">
            <input
              uiInput
              id="ap-email"
              name="guardian_email"
              type="email"
              maxlength="254"
              [ngModel]="m().guardian_email ?? ''"
              (ngModelChange)="set('guardian_email', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Address" for="ap-address" class="sm:col-span-2">
            <input
              uiInput
              id="ap-address"
              name="address"
              maxlength="500"
              [ngModel]="m().address ?? ''"
              (ngModelChange)="set('address', $event)"
            />
          </ui-form-field>
        </fieldset>
        @if (data.fields.length) {
          <fieldset>
            <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
              Form questions
            </legend>
            <app-answer-fields
              prefix="ap-q-"
              [fields]="data.fields"
              [answers]="answers()"
              (answersChange)="answers.set($event)"
            />
          </fieldset>
        }
        @if (!data.application) {
          <ui-form-field
            label="Application fee"
            for="ap-fee"
            hint="Defaults to the online form's fee. Record payment later."
          >
            <input
              uiInput
              id="ap-fee"
              name="fee"
              inputmode="decimal"
              [ngModel]="fee()"
              (ngModelChange)="fee.set($event)"
            />
          </ui-form-field>
        }
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.application ? 'Save' : 'Submit application' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ApplicationDrawer {
  protected readonly data = inject<ApplicationDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Application>>(DialogRef);
  protected readonly today = todayIso();
  protected readonly relLabel = RELATIONSHIP_LABEL;
  protected readonly relationships = Object.keys(RELATIONSHIP_LABEL) as Relationship[];
  protected readonly m = signal<ApplicationInput>(this.initial());
  protected readonly answers = signal<Answers>({ ...(this.data.application?.answers ?? {}) });
  protected readonly fee = signal(fromMinor(this.data.defaultFeeMinor));
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly problems = computed(() => [
    ...applicationErrors(this.m(), this.today),
    ...answerErrors(this.data.fields, this.answers(), false),
    ...(!this.data.application && toMinor(this.fee() || '0') == null
      ? ['Enter the fee as an amount, e.g. 1500.']
      : []),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  private initial(): ApplicationInput {
    const a = this.data.application;
    if (a) {
      return {
        class_id: a.class_id,
        first_name: a.first_name,
        last_name: a.last_name,
        dob: a.dob,
        gender: a.gender,
        previous_school: a.previous_school,
        guardian_name: a.guardian_name,
        guardian_relationship: a.guardian_relationship,
        guardian_phone: a.guardian_phone,
        guardian_email: a.guardian_email,
        address: a.address,
      };
    }
    const e = this.data.enquiry;
    const [first, ...rest] = (e?.student_name ?? '').trim().split(/\s+/);
    return {
      branch_id: this.data.branchId,
      academic_year_id: e?.academic_year_id ?? this.data.lookups.academic_year?.id ?? null,
      enquiry_id: e?.id ?? null,
      class_id: e?.class_id ?? '',
      first_name: first ?? '',
      last_name: rest.join(' '),
      dob: e?.dob ?? '',
      gender: e?.gender ?? '',
      previous_school: null,
      guardian_name: e?.guardian_name ?? '',
      guardian_relationship: 'father',
      guardian_phone: e?.phone ?? '',
      guardian_email: e?.email ?? null,
      address: null,
    };
  }

  protected set<K extends keyof ApplicationInput>(k: K, v: ApplicationInput[K]): void {
    this.m.update((m) => ({ ...m, [k]: v }));
    this.serverError.set(null);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      const m = this.m();
      const input: ApplicationInput = {
        ...m,
        previous_school: m.previous_school?.trim() || null,
        guardian_email: m.guardian_email?.trim() || null,
        address: m.address?.trim() || null,
        answers: compactAnswers(this.answers()),
        ...(this.data.application ? {} : { fee_minor: toMinor(this.fee() || '0') }),
      };
      this.ref.close(await this.data.save(input));
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        p.code === 'duplicate_application'
          ? (p.detail ?? 'Something went wrong.')
          : problemMessage(p, { codes: ADM_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
