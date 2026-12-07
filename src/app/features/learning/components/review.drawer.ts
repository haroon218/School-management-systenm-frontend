import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import {
  HOMEWORK_ERRORS,
  WORK_STATUS,
  checkMarks,
  type Attachment,
  type ReviewInput,
  type RosterEntry,
} from '../data-access/homework.models';
import { problemMessage } from '../../../core/http/problem';

export interface ReviewData {
  entry: RosterEntry;
  maxMarks: number | null;
  open: (file: Attachment) => void;
  review: (input: ReviewInput) => Promise<RosterEntry>;
}

/** Look at one student's work: record a paper copy, grade it, or hand it back. */
@Component({
  selector: 'app-review-drawer',
  imports: [DatePipe, FormsModule, UiBadge, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="e.full_name ?? 'Student'"
      [description]="e.roll_no ? 'Roll ' + e.roll_no : (e.admission_no ?? '')"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <ui-badge [tone]="status.tone">{{ status.label }}</ui-badge>
          @if (e.submitted_at) {
            <span class="text-fg-muted"
              >Handed in {{ e.submitted_at | date: 'd MMM, h:mm a' }}</span
            >
          }
        </div>
        @if (e.content) {
          <div>
            <p class="mb-1 text-sm font-medium text-fg">Answer</p>
            <p class="rounded-md bg-surface-2 px-3 py-2 text-sm whitespace-pre-line text-fg">
              {{ e.content }}
            </p>
          </div>
        }
        @if (e.attachments.length) {
          <ul class="flex flex-col gap-1">
            @for (f of e.attachments; track f.id) {
              <li>
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="paperclip"
                  type="button"
                  (click)="data.open(f)"
                >
                  {{ f.file_name }}
                </button>
              </li>
            }
          </ul>
        }
        @if (e.status === 'graded') {
          <p class="text-sm text-fg">
            @if (e.marks !== null) {
              <span class="font-medium">{{ e.marks }} / {{ data.maxMarks }}</span> ·
            }
            {{ e.feedback || 'No feedback' }}
          </p>
        } @else if (e.status === 'pending' || e.status === 'missing' || e.status === 'returned') {
          <p class="text-sm text-fg-muted">
            @if (e.status === 'returned') {
              Returned for another try: {{ e.feedback }}
            } @else {
              Nothing has been handed in online.
            }
            If the work came in on paper, record it so it can be graded.
          </p>
        } @else {
          @if (data.maxMarks !== null) {
            <ui-form-field label="Marks (out of {{ data.maxMarks }})" for="rv-marks" required>
              <input uiInput id="rv-marks" inputmode="numeric" maxlength="4" [(ngModel)]="marks" />
            </ui-form-field>
          }
          <ui-form-field
            label="Feedback"
            for="rv-feedback"
            hint="Families see this. Needed when returning work."
          >
            <textarea
              uiInput
              id="rv-feedback"
              rows="3"
              maxlength="2000"
              [(ngModel)]="feedback"
            ></textarea>
          </ui-form-field>
        }
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        @if (e.status === 'pending' || e.status === 'missing' || e.status === 'returned') {
          <button uiButton type="button" [loading]="busy() === 'receive'" (click)="act('receive')">
            Record paper copy
          </button>
        } @else if (e.status === 'submitted' || e.status === 'late') {
          <button
            uiButton
            variant="outline"
            type="button"
            [loading]="busy() === 'return'"
            [disabled]="!!busy()"
            (click)="act('return')"
          >
            Return
          </button>
          <button
            uiButton
            type="button"
            [loading]="busy() === 'grade'"
            [disabled]="!!busy()"
            (click)="act('grade')"
          >
            Save grade
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class ReviewDrawer {
  protected readonly data = inject<ReviewData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<RosterEntry>>(DialogRef);
  protected readonly e = this.data.entry;
  protected readonly status = WORK_STATUS[this.e.status];
  protected marks = this.e.marks?.toString() ?? '';
  protected feedback = this.e.feedback ?? '';
  protected readonly busy = signal<ReviewInput['action'] | null>(null);
  protected readonly error = signal<string | null>(null);

  protected async act(action: ReviewInput['action']): Promise<void> {
    this.error.set(null);
    const input: ReviewInput = { action };
    if (action === 'grade') {
      const m = checkMarks(this.marks, this.data.maxMarks);
      if (m.error) return this.error.set(m.error);
      input.marks = m.value;
      input.feedback = this.feedback.trim() || undefined;
    }
    if (action === 'return') {
      if (!this.feedback.trim()) return this.error.set('Say what needs another try.');
      input.feedback = this.feedback.trim();
    }
    if (this.busy()) return;
    this.busy.set(action);
    try {
      this.ref.close(await this.data.review(input));
    } catch (err) {
      const p = toProblem(err);
      this.error.set(problemMessage(p, { codes: HOMEWORK_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.busy.set(null);
    }
  }
}
