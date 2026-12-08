import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { type BankRemark, suggestRemarks } from '../data-access/cards.models';
import { UiBadge, UiButton, UiDrawerShell, UiFormField, UiInput } from '../../../shared/ui';
import {
  OUTCOME,
  ordinal,
  RESULT_ERRORS,
  type RemarksInput,
  type StudentResult,
} from '../data-access/results.models';

export interface ResultDrawerData {
  result: StudentResult;
  /** Class teachers (exams.results.remark) and result managers. */
  canTeacher: boolean;
  /** Principal remarks need exams.results.manage. */
  canPrincipal: boolean;
  locked: boolean;
  save: (input: RemarksInput) => Promise<StudentResult>;
  /** Opens the printable report card; the drawer closes first. */
  openCard: (id: string) => void;
  /** Ready-made remarks, suggested by the result's percentage (E7). */
  bank?: BankRemark[];
}

/** One student's result: subject marks, ranks, and the teacher's and principal's remarks. */
@Component({
  selector: 'app-result-drawer',
  imports: [DecimalPipe, FormsModule, UiBadge, UiButton, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = data.result;
    <ui-drawer-shell
      [title]="r.full_name"
      [description]="
        r.class_name + (r.section_name ? ' ' + r.section_name : '') + ' · Adm. ' + r.admission_no
      "
    >
      <dl class="mb-5 grid grid-cols-3 gap-3 text-center">
        <div class="rounded-md bg-surface-2 px-2 py-2.5">
          <dt class="text-xs text-fg-muted">Percentage</dt>
          <dd class="text-lg font-semibold text-fg tabular-nums">
            {{ r.percentage | number: '1.0-2' }}%
          </dd>
        </div>
        <div class="rounded-md bg-surface-2 px-2 py-2.5">
          <dt class="text-xs text-fg-muted">{{ r.gpa != null ? 'GPA' : 'Grade' }}</dt>
          <dd class="text-lg font-semibold text-fg">
            {{ r.gpa != null ? (r.gpa | number: '1.2-2') : r.grade || '—' }}
          </dd>
        </div>
        <div class="rounded-md bg-surface-2 px-2 py-2.5">
          <dt class="text-xs text-fg-muted">Position</dt>
          <dd class="text-lg font-semibold text-fg">{{ ordinal(r.section_rank) }}</dd>
        </div>
      </dl>
      <p class="mb-4 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <ui-badge [tone]="outcome[r.result].tone" dot>{{ outcome[r.result].label }}</ui-badge>
        @if (r.failed_subjects) {
          {{ r.failed_subjects }} {{ r.failed_subjects === 1 ? 'subject' : 'subjects' }} below pass
          ·
        }
        {{ ordinal(r.class_rank) }} in class
        @if (r.attendance_percent != null) {
          · {{ r.attendance_percent | number: '1.0-1' }}% attendance
        }
      </p>
      @if (r.outcome_note) {
        <p class="-mt-2 mb-4 text-sm text-fg-muted">{{ r.outcome_note }}</p>
      }

      <table class="mb-6 w-full text-sm">
        <caption class="sr-only">
          Subject results
        </caption>
        <thead>
          <tr class="border-b border-border text-left text-xs text-fg-muted">
            <th scope="col" class="py-1.5 font-medium">Subject</th>
            <th scope="col" class="py-1.5 text-right font-medium">Marks</th>
            <th scope="col" class="py-1.5 text-right font-medium">%</th>
            <th scope="col" class="py-1.5 pl-3 font-medium">Grade</th>
          </tr>
        </thead>
        <tbody>
          @for (s of r.subjects; track s.subject_id) {
            <tr class="border-b border-border last:border-0">
              <th scope="row" class="py-2 text-left font-medium text-fg">
                {{ s.subject_name }}
                @if (s.status !== 'sat') {
                  <span class="text-xs font-normal text-fg-muted"
                    >({{ statusLabel[s.status] }})</span
                  >
                }
              </th>
              <td class="py-2 text-right tabular-nums" [class.text-danger]="!s.is_pass">
                @if (s.mode === 'grade' || s.obtained == null) {
                  —
                } @else {
                  {{ s.obtained | number: '1.0-2' }}/{{ s.max | number: '1.0-2' }}
                  @if (s.grace) {
                    <span class="block text-xs text-fg-muted"
                      >incl. {{ s.grace | number: '1.0-2' }} grace</span
                    >
                  }
                }
              </td>
              <td class="py-2 text-right tabular-nums">
                {{ s.percentage == null ? '—' : (s.percentage | number: '1.0-2') }}
              </td>
              <td class="py-2 pl-3">{{ s.grade || '—' }}</td>
            </tr>
          }
        </tbody>
      </table>

      <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); save()">
        <ui-form-field
          label="Class teacher’s remarks"
          for="rs-teacher"
          [hint]="data.canTeacher ? '' : 'Only the section’s class teacher can write these.'"
        >
          <textarea
            uiInput
            id="rs-teacher"
            name="teacher"
            rows="3"
            maxlength="500"
            [disabled]="data.locked || !data.canTeacher"
            [ngModel]="teacher()"
            (ngModelChange)="teacher.set($event)"
          ></textarea>
        </ui-form-field>
        @if (!data.locked && data.canTeacher && suggest('teacher').length) {
          <p class="-mt-2 flex flex-wrap gap-1.5" [attr.aria-label]="'Suggested remarks'">
            @for (b of suggest('teacher'); track b.id) {
              <button
                type="button"
                class="max-w-full truncate rounded-full border border-border px-2.5 py-0.5 text-left text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
                [title]="b.body"
                (click)="teacher.set(b.body)"
              >
                {{ b.body }}
              </button>
            }
          </p>
        }

        <ui-form-field label="Principal’s remarks" for="rs-principal">
          <textarea
            uiInput
            id="rs-principal"
            name="principal"
            rows="3"
            maxlength="500"
            [disabled]="data.locked || !data.canPrincipal"
            [ngModel]="principal()"
            (ngModelChange)="principal.set($event)"
          ></textarea>
        </ui-form-field>
        @if (!data.locked && data.canPrincipal && suggest('principal').length) {
          <p class="-mt-2 flex flex-wrap gap-1.5" [attr.aria-label]="'Suggested remarks'">
            @for (b of suggest('principal'); track b.id) {
              <button
                type="button"
                class="max-w-full truncate rounded-full border border-border px-2.5 py-0.5 text-left text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
                [title]="b.body"
                (click)="principal.set(b.body)"
              >
                {{ b.body }}
              </button>
            }
          </p>
        }

        @if (error(); as e) {
          <p role="alert" class="text-sm text-danger">{{ e }}</p>
        }
      </form>

      <div drawer-footer>
        <button uiButton variant="outline" type="button" icon="file-text" (click)="card()">
          Report card
        </button>
        <span class="flex-1"></span>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        @if (!data.locked && (data.canTeacher || data.canPrincipal)) {
          <button uiButton type="button" [loading]="saving()" (click)="save()">Save remarks</button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class ResultDrawer {
  protected readonly data = inject<ResultDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly outcome = OUTCOME;
  protected readonly ordinal = ordinal;
  protected readonly statusLabel = {
    sat: '',
    absent: 'absent',
    exempt: 'exempt',
    missing: 'no mark',
  };
  protected readonly teacher = signal(this.data.result.teacher_remarks);
  protected readonly principal = signal(this.data.result.principal_remarks);
  protected readonly saving = signal(false);

  protected suggest(kind: 'teacher' | 'principal'): BankRemark[] {
    return suggestRemarks(this.data.bank ?? [], this.data.result.percentage, kind).slice(0, 3);
  }
  protected readonly error = signal<string | null>(null);

  protected card(): void {
    this.ref.close();
    this.data.openCard(this.data.result.id);
  }

  protected async save(): Promise<void> {
    const input: RemarksInput = {};
    if (this.data.canTeacher) input.teacher_remarks = this.teacher();
    if (this.data.canPrincipal) input.principal_remarks = this.principal();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(input);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(RESULT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
    } finally {
      this.saving.set(false);
    }
  }
}
