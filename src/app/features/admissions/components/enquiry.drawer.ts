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
import {
  ADM_ERRORS,
  type Enquiry,
  type EnquiryInput,
  enquiryErrors,
  type EnquirySource,
  type Lookups,
  SOURCE_LABEL,
} from '../data-access/admissions.models';
import { AdmProblems } from './problems';
import { problemMessage } from '../../../core/http/problem';

export interface EnquiryDrawerData {
  enquiry: Enquiry | null;
  branchId: string;
  lookups: Lookups;
  save: (input: EnquiryInput) => Promise<Enquiry>;
}

/** Log or edit an enquiry. */
@Component({
  selector: 'app-enquiry-drawer',
  imports: [
    FormsModule,
    AdmProblems,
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
      [title]="data.enquiry ? 'Edit enquiry' : 'New enquiry'"
      description="A family asking about admission. Log every call or visit as a follow-up."
    >
      <app-adm-problems [items]="tried() ? problems() : []" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <fieldset class="grid gap-4 sm:grid-cols-2">
          <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
            Child
          </legend>
          <ui-form-field label="Child's name" for="eq-name" required class="sm:col-span-2">
            <input
              uiInput
              id="eq-name"
              name="student_name"
              maxlength="120"
              [ngModel]="m().student_name"
              (ngModelChange)="set('student_name', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Class wanted" for="eq-class">
            <select
              uiSelect
              id="eq-class"
              name="class_id"
              [ngModel]="m().class_id ?? ''"
              (ngModelChange)="set('class_id', $event || null)"
            >
              <option value="">Not sure yet</option>
              @for (c of data.lookups.classes; track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Date of birth" for="eq-dob">
            <ui-date-picker
              id="eq-dob"
              name="dob"
              [max]="today"
              [ngModel]="m().dob ?? null"
              (ngModelChange)="set('dob', $event)"
            />
          </ui-form-field>
        </fieldset>
        <fieldset class="grid gap-4 sm:grid-cols-2">
          <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
            Family
          </legend>
          <ui-form-field
            label="Parent or guardian"
            for="eq-guardian"
            required
            class="sm:col-span-2"
          >
            <input
              uiInput
              id="eq-guardian"
              name="guardian_name"
              maxlength="120"
              [ngModel]="m().guardian_name"
              (ngModelChange)="set('guardian_name', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Phone" for="eq-phone" required>
            <input
              uiInput
              id="eq-phone"
              name="phone"
              type="tel"
              maxlength="30"
              [ngModel]="m().phone"
              (ngModelChange)="set('phone', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Email" for="eq-email">
            <input
              uiInput
              id="eq-email"
              name="email"
              type="email"
              maxlength="254"
              [ngModel]="m().email ?? ''"
              (ngModelChange)="set('email', $event)"
            />
          </ui-form-field>
        </fieldset>
        <fieldset class="grid gap-4 sm:grid-cols-2">
          <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
            Follow-up
          </legend>
          <ui-form-field label="How they heard of us" for="eq-source">
            <select
              uiSelect
              id="eq-source"
              name="source"
              [ngModel]="m().source"
              (ngModelChange)="set('source', $event)"
            >
              @for (s of sources; track s) {
                <option [value]="s">{{ sourceLabel[s] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Assigned to" for="eq-assigned">
            <select
              uiSelect
              id="eq-assigned"
              name="assigned_to"
              [ngModel]="m().assigned_to ?? ''"
              (ngModelChange)="set('assigned_to', $event || null)"
            >
              <option value="">Nobody</option>
              @for (s of data.lookups.staff; track s.id) {
                <option [value]="s.id">{{ s.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field
            label="Next follow-up"
            for="eq-next"
            hint="Shows up in “Due” on this date."
          >
            <ui-date-picker
              id="eq-next"
              name="next_follow_up"
              [ngModel]="m().next_follow_up ?? null"
              (ngModelChange)="set('next_follow_up', $event)"
            />
          </ui-form-field>
          <ui-form-field label="Notes" for="eq-notes" class="sm:col-span-2">
            <textarea
              uiInput
              id="eq-notes"
              name="notes"
              rows="3"
              maxlength="4000"
              [ngModel]="m().notes ?? ''"
              (ngModelChange)="set('notes', $event)"
            ></textarea>
          </ui-form-field>
        </fieldset>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.enquiry ? 'Save' : 'Log enquiry' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EnquiryDrawer {
  protected readonly data = inject<EnquiryDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Enquiry>>(DialogRef);
  protected readonly today = todayIso();
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly sources = Object.keys(SOURCE_LABEL) as EnquirySource[];
  protected readonly m = signal<EnquiryInput>(this.initial());
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly problems = computed(() => [
    ...enquiryErrors(this.m()),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  private initial(): EnquiryInput {
    const e = this.data.enquiry;
    return {
      branch_id: e?.branch_id ?? this.data.branchId,
      academic_year_id: e?.academic_year_id ?? this.data.lookups.academic_year?.id ?? null,
      class_id: e?.class_id ?? null,
      student_name: e?.student_name ?? '',
      dob: e?.dob ?? null,
      gender: e?.gender ?? null,
      guardian_name: e?.guardian_name ?? '',
      phone: e?.phone ?? '',
      email: e?.email ?? null,
      source: e?.source ?? 'walk_in',
      assigned_to: e?.assigned_to ?? null,
      next_follow_up: e?.next_follow_up ?? null,
      notes: e?.notes ?? null,
    };
  }

  protected set<K extends keyof EnquiryInput>(k: K, v: EnquiryInput[K]): void {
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
      this.ref.close(
        await this.data.save({
          ...m,
          email: m.email?.trim() || null,
          notes: m.notes?.trim() || null,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        problemMessage(p, { codes: ADM_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
