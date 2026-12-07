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
  type Attachment,
  type MyHomework,
  type SubmitInput,
} from '../data-access/homework.models';
import { AttachmentPicker } from './attachment-picker';
import { problemMessage } from '../../../core/http/problem';

export interface MyHomeworkData {
  homework: MyHomework;
  open: (file: Attachment) => void;
  upload: (file: File) => Promise<Attachment>;
  submit: (input: Omit<SubmitInput, 'student_id'>) => Promise<MyHomework>;
}

/** A child's homework for families: the task, handouts, the grade, and handing work in. */
@Component({
  selector: 'app-my-homework-drawer',
  imports: [
    AttachmentPicker,
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="h.title"
      [description]="h.subject_name + ' · ' + h.class_name + ' ' + h.section_name"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4 text-sm">
        <div class="flex flex-wrap items-center gap-2">
          <ui-badge [tone]="status.tone">{{ status.label }}</ui-badge>
          <span class="text-fg-muted">Due {{ h.due_at | date: 'EEE d MMM, h:mm a' }}</span>
        </div>
        @if (h.description) {
          <p class="whitespace-pre-line text-fg">{{ h.description }}</p>
        }
        @if (h.attachments.length) {
          <div class="flex flex-col items-start">
            @for (f of h.attachments; track f.id) {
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
            }
          </div>
        }
        @if (s.status === 'graded') {
          <div class="rounded-md bg-surface-2 px-3 py-2" data-testid="my-grade">
            @if (s.marks !== null) {
              <p class="font-medium text-fg">{{ s.marks }} / {{ h.max_marks }}</p>
            }
            <p class="text-fg">{{ s.feedback || 'Graded' }}</p>
          </div>
        } @else if (s.status === 'returned') {
          <p class="rounded-md bg-warning-soft px-3 py-2 text-fg">
            The teacher returned this for another try: {{ s.feedback }}
          </p>
        }
        @if (s.submitted_at && s.status !== 'returned') {
          <div>
            <p class="mb-1 font-medium text-fg">
              Handed in {{ s.submitted_at | date: 'd MMM, h:mm a' }}
            </p>
            @if (s.content) {
              <p class="whitespace-pre-line text-fg-muted">{{ s.content }}</p>
            }
            @for (f of s.attachments; track f.id) {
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
            }
          </div>
        }
        @if (h.can_submit) {
          <form class="flex flex-col gap-3" novalidate (submit)="$event.preventDefault()">
            <ui-form-field label="Answer" for="my-content">
              <textarea
                uiInput
                id="my-content"
                name="content"
                rows="4"
                maxlength="5000"
                [(ngModel)]="content"
              ></textarea>
            </ui-form-field>
            <app-attachment-picker
              [upload]="data.upload"
              [max]="5"
              [(files)]="files"
              [(busy)]="uploading"
            />
          </form>
        } @else if (!s.submitted_at) {
          <p class="text-fg-muted">
            The due time has passed; this homework no longer takes work online.
          </p>
        }
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
        @if (h.can_submit) {
          <button
            uiButton
            type="button"
            icon="upload"
            [loading]="saving()"
            [disabled]="uploading()"
            (click)="hand()"
          >
            {{ s.submitted_at && s.status !== 'returned' ? 'Hand in again' : 'Hand in' }}
          </button>
        }
      </div>
    </ui-drawer-shell>
  `,
})
export class MyHomeworkDrawer {
  protected readonly data = inject<MyHomeworkData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<MyHomework>>(DialogRef);
  protected readonly h = this.data.homework;
  protected readonly s = this.h.submission;
  protected readonly status = WORK_STATUS[this.s.status];
  protected content = this.s.status === 'returned' ? '' : (this.s.content ?? '');
  protected readonly files = signal<Attachment[]>([]);
  protected readonly uploading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async hand(): Promise<void> {
    this.error.set(null);
    if (!this.content.trim() && !this.files().length)
      return this.error.set('Write an answer or attach a file.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.submit({
          content: this.content.trim() || undefined,
          attachments: this.files().map((f) => f.id),
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: HOMEWORK_ERRORS, fallback: 'Couldn’t hand in.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
