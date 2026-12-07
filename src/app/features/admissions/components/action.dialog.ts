import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCheckbox,
  UiDatePicker,
  UiDialogShell,
  UiFormField,
  UiInput,
  UiSelect,
  todayIso,
} from '../../../shared/ui';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  type Application,
  applicantName,
  type DecisionInput,
  type SectionSeat,
} from '../data-access/admissions.models';
import { AdmProblems } from './problems';
import { problemMessage } from '../../../core/http/problem';

export type ActionKind = 'test' | 'score' | 'fee' | 'decision' | 'enrol' | 'withdraw';

export interface ActionDialogData {
  kind: ActionKind;
  application: Application;
  /** For 'decision': the decision button pressed. */
  decision?: DecisionInput['status'];
}

const TITLES: Record<ActionKind, string> = {
  test: 'Schedule entrance test',
  score: 'Record test result',
  fee: 'Application fee',
  decision: 'Decision',
  enrol: 'Enrol as a student',
  withdraw: 'Withdraw application',
};
const DECISION_TITLE = { accepted: 'Accept', waitlisted: 'Waitlist', rejected: 'Reject' } as const;

const SCORE = /^\d{1,5}(\.\d{1,2})?$/;

/** "HH:mm" of an instant in the browser's time zone. */
function localTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** One step of an application (test, score, fee, decision, enrolment, withdrawal) in a dialog. */
@Component({
  selector: 'app-action-dialog',
  imports: [
    FormsModule,
    AdmProblems,
    UiButton,
    UiCheckbox,
    UiDatePicker,
    UiDialogShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-dialog-shell [title]="title" [description]="name + ' · ' + data.application.application_no">
      <app-adm-problems [items]="tried() ? problems() : []" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        @switch (data.kind) {
          @case ('test') {
            <div class="grid gap-4 sm:grid-cols-2">
              <ui-form-field label="Date" for="ad-date" required>
                <ui-date-picker
                  id="ad-date"
                  name="date"
                  [min]="today"
                  [ngModel]="date()"
                  (ngModelChange)="date.set($event)"
                />
              </ui-form-field>
              <ui-form-field label="Time" for="ad-time" required>
                <input
                  uiInput
                  id="ad-time"
                  name="time"
                  type="time"
                  [ngModel]="time()"
                  (ngModelChange)="time.set($event)"
                />
              </ui-form-field>
            </div>
            <ui-form-field label="Venue" for="ad-venue">
              <input
                uiInput
                id="ad-venue"
                name="venue"
                maxlength="200"
                [ngModel]="text()"
                (ngModelChange)="text.set($event)"
              />
            </ui-form-field>
          }
          @case ('score') {
            <div class="grid grid-cols-2 gap-4">
              <ui-form-field label="Score" for="ad-score" required>
                <input
                  uiInput
                  id="ad-score"
                  name="score"
                  inputmode="decimal"
                  [ngModel]="score()"
                  (ngModelChange)="score.set($event)"
                />
              </ui-form-field>
              <ui-form-field label="Out of" for="ad-max" required>
                <input
                  uiInput
                  id="ad-max"
                  name="max"
                  inputmode="decimal"
                  [ngModel]="max()"
                  (ngModelChange)="max.set($event)"
                />
              </ui-form-field>
            </div>
            <ui-form-field label="Remarks" for="ad-remarks">
              <textarea
                uiInput
                id="ad-remarks"
                name="remarks"
                rows="2"
                maxlength="1000"
                [ngModel]="text()"
                (ngModelChange)="text.set($event)"
              ></textarea>
            </ui-form-field>
          }
          @case ('fee') {
            <label class="flex items-center gap-2 text-sm text-fg" for="ad-paid">
              <input
                type="checkbox"
                uiCheckbox
                id="ad-paid"
                name="paid"
                [ngModel]="flag()"
                (ngModelChange)="flag.set($event)"
              />
              The application fee has been paid
            </label>
            @if (flag()) {
              <ui-form-field label="Receipt or reference" for="ad-ref">
                <input
                  uiInput
                  id="ad-ref"
                  name="reference"
                  maxlength="100"
                  [ngModel]="text()"
                  (ngModelChange)="text.set($event)"
                />
              </ui-form-field>
            }
          }
          @case ('decision') {
            @if (decision === 'accepted') {
              <ui-form-field
                label="Offer valid until"
                for="ad-expires"
                hint="Optional: the family must enrol by this date."
              >
                <ui-date-picker
                  id="ad-expires"
                  name="expires"
                  [min]="today"
                  [ngModel]="date()"
                  (ngModelChange)="date.set($event)"
                />
              </ui-form-field>
            }
            <ui-form-field
              [label]="decision === 'rejected' ? 'Reason (kept on file)' : 'Note'"
              for="ad-note"
            >
              <textarea
                uiInput
                id="ad-note"
                name="note"
                rows="3"
                maxlength="2000"
                [ngModel]="text()"
                (ngModelChange)="text.set($event)"
              ></textarea>
            </ui-form-field>
            @if (full()) {
              <div class="rounded-md bg-warning-soft px-3 py-2.5 text-sm text-fg">
                <p class="mb-2">{{ data.application.class_name }} has no seats left.</p>
                <label class="flex items-center gap-2" for="ad-override">
                  <input
                    type="checkbox"
                    uiCheckbox
                    id="ad-override"
                    name="override"
                    [ngModel]="flag()"
                    (ngModelChange)="flag.set($event)"
                  />
                  Accept anyway (over capacity)
                </label>
              </div>
            }
          }
          @case ('enrol') {
            <p class="text-sm text-fg-muted">
              Creates {{ name }}'s student record in {{ data.application.class_name }} and links
              {{ data.application.guardian_name }} as the primary contact (an existing parent with
              the same phone number is reused).
            </p>
            <ui-form-field label="Section" for="ad-section">
              <select
                uiSelect
                id="ad-section"
                name="section"
                [disabled]="!sections()"
                [ngModel]="section()"
                (ngModelChange)="section.set($event)"
              >
                <option value="">Place later</option>
                @for (s of sections() ?? []; track s.id) {
                  <option
                    [value]="s.id"
                    [disabled]="s.capacity != null && s.enrolled >= s.capacity"
                  >
                    {{ s.name }} · {{ s.enrolled
                    }}{{ s.capacity != null ? ' / ' + s.capacity : '' }} students
                  </option>
                }
              </select>
            </ui-form-field>
            <div class="grid grid-cols-2 gap-4">
              <ui-form-field label="Roll no." for="ad-roll">
                <input
                  uiInput
                  id="ad-roll"
                  name="roll"
                  maxlength="20"
                  [ngModel]="text()"
                  (ngModelChange)="text.set($event)"
                />
              </ui-form-field>
              <ui-form-field label="Admission date" for="ad-admdate">
                <ui-date-picker
                  id="ad-admdate"
                  name="admdate"
                  [ngModel]="date()"
                  (ngModelChange)="date.set($event)"
                />
              </ui-form-field>
            </div>
          }
          @case ('withdraw') {
            <ui-form-field label="Reason" for="ad-reason">
              <textarea
                uiInput
                id="ad-reason"
                name="reason"
                rows="3"
                maxlength="2000"
                [ngModel]="text()"
                (ngModelChange)="text.set($event)"
              ></textarea>
            </ui-form-field>
          }
        }
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div dialog-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [variant]="data.kind === 'withdraw' || decision === 'rejected' ? 'danger' : 'primary'"
          [loading]="saving()"
          (click)="submit()"
        >
          {{ confirmText }}
        </button>
      </div>
    </ui-dialog-shell>
  `,
})
export class ActionDialog {
  private readonly api = inject(AdmissionsApi);
  protected readonly data = inject<ActionDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Application>>(DialogRef);
  private readonly a = this.data.application;
  protected readonly today = todayIso();
  protected readonly name = applicantName(this.a);
  protected readonly decision = this.data.decision ?? 'accepted';
  protected readonly title =
    this.data.kind === 'decision'
      ? `${DECISION_TITLE[this.decision]} application`
      : TITLES[this.data.kind];
  protected readonly confirmText = {
    test: 'Schedule',
    score: 'Save result',
    fee: 'Save',
    decision: DECISION_TITLE[this.decision],
    enrol: 'Enrol',
    withdraw: 'Withdraw',
  }[this.data.kind];

  protected readonly date = signal<string | null>(this.initialDate());
  protected readonly time = signal(this.a.test_at ? localTime(this.a.test_at) : '09:00');
  protected readonly text = signal(this.initialText());
  protected readonly score = signal(this.a.test_score != null ? String(this.a.test_score) : '');
  protected readonly max = signal(this.a.test_max != null ? String(this.a.test_max) : '100');
  protected readonly flag = signal(this.data.kind === 'fee' ? !!this.a.fee_paid_at : false);
  protected readonly section = signal('');
  protected readonly sections = signal<SectionSeat[] | null>(null);
  protected readonly full = signal(false);
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  private readonly serverError = signal<string | null>(null);

  protected readonly problems = computed(() => {
    const out: string[] = [];
    if (this.data.kind === 'test' && (!this.date() || !this.time()))
      out.push('Pick the date and time.');
    if (this.data.kind === 'score') {
      if (!SCORE.test(this.score()) || !SCORE.test(this.max()) || Number(this.max()) <= 0)
        out.push('Enter the score and the maximum as numbers with up to 2 decimals.');
      else if (Number(this.score()) > Number(this.max()))
        out.push("The score can't be more than the maximum.");
    }
    if (this.serverError()) out.push(this.serverError()!);
    return out;
  });

  constructor() {
    if (this.data.kind === 'enrol') {
      firstValueFrom(this.api.sections(this.a.id)).then(
        (s) => this.sections.set(s),
        () => this.sections.set([]),
      );
    }
  }

  private initialDate(): string | null {
    if (this.data.kind === 'test')
      return this.a.test_at ? todayIso(new Date(this.a.test_at)) : null;
    if (this.data.kind === 'enrol') return todayIso();
    return null;
  }

  private initialText(): string {
    switch (this.data.kind) {
      case 'test':
        return this.a.test_venue ?? '';
      case 'score':
        return this.a.test_remarks ?? '';
      case 'fee':
        return this.a.fee_reference ?? '';
      default:
        return '';
    }
  }

  private call(): Promise<Application> {
    const id = this.a.id;
    const t = this.text().trim() || null;
    switch (this.data.kind) {
      case 'test':
        return firstValueFrom(
          this.api.scheduleTest(id, new Date(`${this.date()}T${this.time()}`).toISOString(), t),
        );
      case 'score':
        return firstValueFrom(
          this.api.recordScore(id, Number(this.score()), Number(this.max()), t),
        );
      case 'fee':
        return firstValueFrom(this.api.recordFee(id, this.flag(), this.flag() ? t : null));
      case 'decision':
        return firstValueFrom(
          this.api.decide(id, {
            status: this.decision,
            note: t,
            offer_expires_on: this.decision === 'accepted' ? this.date() : null,
            override_capacity: this.full() && this.flag(),
          }),
        );
      case 'enrol':
        return firstValueFrom(
          this.api.enrol(id, {
            section_id: this.section() || null,
            roll_no: t,
            admission_date: this.date(),
          }),
        );
      case 'withdraw':
        return firstValueFrom(this.api.withdraw(id, t));
    }
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      this.ref.close(await this.call());
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'class_full') this.full.set(true);
      this.serverError.set(
        problemMessage(p, { codes: ADM_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
