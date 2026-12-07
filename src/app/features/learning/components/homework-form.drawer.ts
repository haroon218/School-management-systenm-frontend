import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  HOMEWORK_ERRORS,
  fromDueAt,
  sectionsOf,
  toDueAt,
  type Attachment,
  type Homework,
  type HomeworkInput,
  type Target,
} from '../data-access/homework.models';
import { AttachmentPicker } from './attachment-picker';
import { problemMessage } from '../../../core/http/problem';

export interface HomeworkFormData {
  targets: Target[];
  homework?: Homework;
  upload: (file: File) => Promise<Attachment>;
  save: (input: HomeworkInput) => Promise<Homework>;
}

/** Set or edit homework for a section subject, with handouts. */
@Component({
  selector: 'app-homework-form-drawer',
  imports: [
    AttachmentPicker,
    FormsModule,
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
      [title]="hw ? 'Edit homework' : 'Set homework'"
      description="Families see it in the parent portal once it is published."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault()">
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Section" for="hw-section" required>
            <select
              uiSelect
              id="hw-section"
              name="section"
              [disabled]="locked"
              [ngModel]="sectionId()"
              (ngModelChange)="pickSection($event)"
            >
              <option value="" disabled>Choose a section</option>
              @for (s of sections; track s.id) {
                <option [value]="s.id">{{ s.label }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Subject" for="hw-subject" required>
            <select
              uiSelect
              id="hw-subject"
              name="subject"
              [disabled]="locked || !sectionId()"
              [(ngModel)]="subjectId"
            >
              <option value="" disabled>Choose a subject</option>
              @for (j of subjects(); track j.id) {
                <option [value]="j.id">{{ j.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Title" for="hw-title" required>
          <input uiInput id="hw-title" name="title" maxlength="200" [(ngModel)]="title" />
        </ui-form-field>
        <ui-form-field label="Instructions" for="hw-desc">
          <textarea
            uiInput
            id="hw-desc"
            name="desc"
            rows="4"
            maxlength="5000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-3">
          <ui-form-field label="Due date" for="hw-due" required>
            <ui-date-picker id="hw-due" name="due" [(ngModel)]="dueDate" />
          </ui-form-field>
          <ui-form-field label="Due time" for="hw-time">
            <input uiInput id="hw-time" name="time" type="time" [(ngModel)]="dueTime" />
          </ui-form-field>
          <ui-form-field label="Out of" for="hw-marks" hint="Leave empty if not marked">
            <input
              uiInput
              id="hw-marks"
              name="marks"
              inputmode="numeric"
              maxlength="4"
              [(ngModel)]="maxMarks"
            />
          </ui-form-field>
        </div>
        <ui-switch
          [(checked)]="allowLate"
          description="Families can still hand work in after the due time; it is marked late."
          >Accept late work</ui-switch
        >
        <fieldset>
          <legend class="mb-2 text-sm font-medium text-fg">Handouts</legend>
          <app-attachment-picker [upload]="data.upload" [(files)]="files" [(busy)]="uploading" />
        </fieldset>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        @if (!hw || hw.status === 'draft') {
          <button
            uiButton
            variant="outline"
            type="button"
            [loading]="saving() === 'draft'"
            [disabled]="!!saving() || uploading()"
            (click)="save(false)"
          >
            Save draft
          </button>
        }
        <button
          uiButton
          type="button"
          [loading]="saving() === 'publish'"
          [disabled]="!!saving() || uploading()"
          (click)="save(true)"
        >
          {{ hw?.status === 'published' ? 'Save' : 'Publish' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class HomeworkFormDrawer {
  protected readonly data = inject<HomeworkFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Homework>>(DialogRef);
  protected readonly hw = this.data.homework;
  /** Published homework keeps its section and subject. */
  protected readonly locked = this.hw?.status === 'published';
  protected readonly sections = sectionsOf(this.data.targets);
  protected readonly sectionId = signal(this.hw?.section_id ?? '');
  protected readonly subjects = computed(
    () => this.sections.find((s) => s.id === this.sectionId())?.subjects ?? [],
  );
  private readonly due = this.hw ? fromDueAt(this.hw.due_at) : null;
  protected subjectId = this.hw?.subject_id ?? '';
  protected title = this.hw?.title ?? '';
  protected description = this.hw?.description ?? '';
  protected dueDate: string | null = this.due?.date ?? null;
  protected dueTime = this.due?.time ?? '08:00';
  protected maxMarks = this.hw?.max_marks?.toString() ?? '';
  protected allowLate = this.hw?.allow_late ?? false;
  protected readonly files = signal<Attachment[]>(this.hw?.attachments ?? []);
  protected readonly uploading = signal(false);
  protected readonly saving = signal<'draft' | 'publish' | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Editing homework for a section this user no longer sees: keep it selectable.
    if (this.hw && !this.sections.some((s) => s.id === this.hw!.section_id))
      this.sections.unshift({
        id: this.hw.section_id,
        label: `${this.hw.class_name} ${this.hw.section_name}`,
        subjects: [{ id: this.hw.subject_id, name: this.hw.subject_name }],
      });
  }

  protected pickSection(id: string): void {
    this.sectionId.set(id);
    if (!this.subjects().some((j) => j.id === this.subjectId)) this.subjectId = '';
  }

  protected async save(publish: boolean): Promise<void> {
    this.error.set(null);
    if (!this.sectionId() || !this.subjectId)
      return this.error.set('Choose a section and subject.');
    if (!this.title.trim()) return this.error.set('Enter a title.');
    if (!this.dueDate) return this.error.set('Choose the due date.');
    const marks = this.maxMarks.trim();
    if (marks && !/^\d{1,4}$/.test(marks))
      return this.error.set('“Out of” must be a whole number.');
    if (marks && (Number(marks) < 1 || Number(marks) > 1000))
      return this.error.set('“Out of” must be between 1 and 1000.');
    if (this.saving()) return;
    this.saving.set(publish ? 'publish' : 'draft');
    try {
      this.ref.close(
        await this.data.save({
          section_id: this.sectionId(),
          subject_id: this.subjectId,
          title: this.title.trim(),
          description: this.description.trim() || undefined,
          due_at: toDueAt(this.dueDate, this.dueTime),
          max_marks: marks ? Number(marks) : undefined,
          allow_late: this.allowLate,
          attachments: this.files().map((f) => f.id),
          publish,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: HOMEWORK_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(null);
    }
  }
}
