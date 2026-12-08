import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge, UiButton, UiDrawerShell, UiFormField, UiInput } from '../../../shared/ui';
import {
  changeText,
  isLive,
  markText,
  RECHECK_ERRORS,
  RECHECK_OUTCOMES,
  RECHECK_STATUS,
  type Recheck,
  type RecheckOutcome,
  type RecheckResolveInput,
  resolveErrors,
} from '../data-access/recheck.models';

export interface RecheckDrawerData {
  recheck: Recheck;
  review: () => Promise<Recheck>;
  resolve: (input: RecheckResolveInput) => Promise<Recheck>;
}

/** One recheck request: the reason, the mark at the time, and the decision (E9). */
@Component({
  selector: 'app-recheck-drawer',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiFormField,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = rc();
    <ui-drawer-shell
      [title]="r.subject_name + ' recheck'"
      [description]="
        r.full_name + ' · ' + r.class_name + ' ' + r.section_name + ' · ' + r.exam_name
      "
    >
      <dl class="mb-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt class="text-xs text-fg-muted">Status</dt>
          <dd class="mt-0.5">
            <ui-badge [tone]="status[r.status].tone">{{ status[r.status].label }}</ui-badge>
          </dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">
            {{ r.status === 'changed' ? 'Marks' : 'Marks at request' }}
          </dt>
          <dd class="mt-0.5 tabular-nums text-fg">{{ change(r) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Asked</dt>
          <dd class="mt-0.5 text-fg">
            {{ r.created_at | date: 'MMM d, y' }}
            @if (r.requested_by_name) {
              <span class="text-fg-muted">· {{ r.requested_by_name }}</span>
            }
          </dd>
        </div>
        <div>
          <dt class="text-xs text-fg-muted">Fee</dt>
          <dd class="mt-0.5 text-fg">
            @if (r.fee_minor) {
              {{ r.fee_minor | money }}
              @if (r.invoice_no) {
                <span class="text-fg-muted">· {{ r.invoice_no }}</span>
              }
            } @else {
              None
            }
          </dd>
        </div>
        <div class="col-span-2">
          <dt class="text-xs text-fg-muted">Reason</dt>
          <dd class="mt-0.5 whitespace-pre-line text-fg">{{ r.reason }}</dd>
        </div>
        @if (!live(r.status) && r.status !== 'cancelled') {
          <div class="col-span-2">
            <dt class="text-xs text-fg-muted">Decision</dt>
            <dd class="mt-0.5 text-fg">
              {{ r.outcome_note || 'No note.' }}
              <span class="block text-xs text-fg-muted">
                {{ r.reviewed_by_name }} · {{ r.reviewed_at | date: 'MMM d, y, h:mm a' }}
              </span>
            </dd>
          </div>
        }
      </dl>

      @if (r.can_decide) {
        <fieldset class="mb-4">
          <legend class="mb-2 text-sm font-medium text-fg">Outcome</legend>
          <div class="grid gap-2">
            @for (o of outcomes; track o.value) {
              <label
                class="flex cursor-pointer items-start gap-3 rounded-md border border-border px-3 py-2.5 text-sm has-[:checked]:border-primary-600"
              >
                <input
                  type="radio"
                  name="rc-outcome"
                  class="mt-0.5"
                  [value]="o.value"
                  [checked]="f().outcome === o.value"
                  (change)="patch({ outcome: o.value })"
                />
                <span>
                  <span class="block font-medium text-fg">{{ o.label }}</span>
                  <span class="block text-xs text-fg-muted">{{ o.hint }}</span>
                </span>
              </label>
            }
          </div>
        </fieldset>

        @if (f().outcome === 'changed') {
          @if (r.assessment_mode === 'grade') {
            <ui-form-field
              class="mb-4 block"
              label="New grade"
              for="rc-grade"
              [error]="err('mark')"
              required
            >
              <input
                uiInput
                id="rc-grade"
                class="w-32"
                maxlength="4"
                [ngModel]="f().grade ?? ''"
                (ngModelChange)="patch({ grade: $event })"
              />
            </ui-form-field>
          } @else {
            <ui-form-field
              class="mb-4 block"
              [label]="'New marks (out of ' + r.max_marks + ')'"
              for="rc-marks"
              [hint]="'Was ' + mark(r.marks_before, r.grade_before, r.max_marks) + '.'"
              [error]="err('mark')"
              required
            >
              <input
                uiInput
                id="rc-marks"
                type="number"
                inputmode="decimal"
                step="0.5"
                min="0"
                [max]="r.max_marks"
                class="w-32"
                [ngModel]="f().marks_obtained ?? ''"
                (ngModelChange)="
                  patch({ marks_obtained: $event === '' || $event === null ? null : +$event })
                "
              />
            </ui-form-field>
          }
        }

        <ui-form-field
          label="Note for the family"
          for="rc-note"
          [hint]="f().outcome === 'rejected' ? 'Required.' : 'Optional; sent with the outcome.'"
          [error]="err('note')"
          [required]="f().outcome === 'rejected'"
        >
          <textarea
            uiInput
            id="rc-note"
            rows="3"
            maxlength="500"
            [ngModel]="f().note"
            (ngModelChange)="patch({ note: $event })"
          ></textarea>
        </ui-form-field>

        @if (serverError(); as e) {
          <p role="alert" class="mt-3 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
            {{ e }}
          </p>
        }
      } @else if (live(r.status)) {
        <p class="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">
          The subject teacher or an approver decides this recheck.
        </p>
      }

      <div drawer-footer>
        <button uiButton variant="ghost" (click)="ref.close(changed())">Close</button>
        @if (r.can_decide && r.status === 'pending') {
          <button
            uiButton
            variant="outline"
            [loading]="busy() === 'review'"
            [disabled]="!!busy()"
            (click)="review()"
          >
            Start review
          </button>
        }
        @if (r.can_decide) {
          <button
            uiButton
            icon="check"
            [loading]="busy() === 'resolve'"
            [disabled]="!!busy()"
            (click)="submit()"
          >
            Save decision
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class RecheckDrawer {
  protected readonly data = inject<RecheckDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly status = RECHECK_STATUS;
  protected readonly outcomes = RECHECK_OUTCOMES;
  protected readonly live = isLive;
  protected readonly change = changeText;
  protected readonly mark = markText;

  protected readonly rc = signal<Recheck>(this.data.recheck);
  protected readonly f = signal<RecheckResolveInput>({
    outcome: 'unchanged' as RecheckOutcome,
    marks_obtained: this.data.recheck.marks_before,
    grade: this.data.recheck.grade_before,
    note: '',
  });
  protected readonly busy = signal<'' | 'review' | 'resolve'>('');
  protected readonly tried = signal(false);
  protected readonly changed = signal(false);
  protected readonly serverError = signal<string | null>(null);
  private readonly fieldErrors = signal<Record<string, string>>({});
  private readonly errors = computed(() => ({
    ...resolveErrors(this.f(), this.rc()),
    ...this.fieldErrors(),
  }));

  protected err(k: string): string | null {
    return this.tried() ? (this.errors()[k] ?? null) : null;
  }

  protected patch(x: Partial<RecheckResolveInput>): void {
    this.fieldErrors.set({});
    this.serverError.set(null);
    this.f.update((f) => ({ ...f, ...x }));
  }

  protected async review(): Promise<void> {
    this.busy.set('review');
    this.serverError.set(null);
    try {
      this.rc.set(await this.data.review());
      this.changed.set(true);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(RECHECK_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.busy.set('');
    }
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (Object.keys(this.errors()).length) return;
    this.busy.set('resolve');
    this.serverError.set(null);
    try {
      await this.data.resolve(this.f());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const fields: Record<string, string> = {};
      for (const fe of p.errors ?? []) {
        fields[fe.field.startsWith('mark') ? 'mark' : fe.field] = fe.message;
      }
      this.fieldErrors.set(fields);
      this.serverError.set(
        p.errors?.length ? null : (RECHECK_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.'),
      );
    } finally {
      this.busy.set('');
    }
  }
}
