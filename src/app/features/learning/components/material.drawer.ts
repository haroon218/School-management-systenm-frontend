import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  CONTENT_ERRORS,
  classSubjects,
  type Material,
  type MaterialInput,
  type MaterialKind,
} from '../data-access/content.models';
import type { Attachment, Target } from '../data-access/homework.models';
import { AttachmentPicker } from './attachment-picker';
import { problemMessage } from '../../../core/http/problem';

export interface MaterialFormData {
  targets: Target[];
  material?: Material;
  upload: (file: File) => Promise<Attachment>;
  save: (input: MaterialInput) => Promise<Material>;
}

/** Add or edit a study material: a file, a web link or a note. */
@Component({
  selector: 'app-material-drawer',
  imports: [
    AttachmentPicker,
    FormsModule,
    UiButton,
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
      [title]="m ? 'Edit material' : 'Add study material'"
      description="Shared with every section of the class once it is published."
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
          <ui-form-field label="Class" for="mt-class" required>
            <select
              uiSelect
              id="mt-class"
              name="class"
              [disabled]="!!m"
              [ngModel]="classId()"
              (ngModelChange)="pickClass($event)"
            >
              <option value="" disabled>Choose a class</option>
              @for (c of classes; track c.id) {
                <option [value]="c.id">{{ c.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Subject" for="mt-subject" required>
            <select
              uiSelect
              id="mt-subject"
              name="subject"
              [disabled]="!!m || !classId()"
              [(ngModel)]="subjectId"
            >
              <option value="" disabled>Choose a subject</option>
              @for (j of subjects(); track j.id) {
                <option [value]="j.id">{{ j.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Title" for="mt-title" required>
          <input uiInput id="mt-title" name="title" maxlength="200" [(ngModel)]="title" />
        </ui-form-field>
        <ui-form-field label="Description" for="mt-desc">
          <input uiInput id="mt-desc" name="desc" maxlength="2000" [(ngModel)]="description" />
        </ui-form-field>
        <ui-form-field label="Type" for="mt-kind" required>
          <select
            uiSelect
            id="mt-kind"
            name="kind"
            [ngModel]="kind()"
            (ngModelChange)="kind.set($event)"
          >
            <option value="file">File (PDF or image)</option>
            <option value="link">Web link (video, article …)</option>
            <option value="note">Note</option>
          </select>
        </ui-form-field>
        @switch (kind()) {
          @case ('file') {
            <app-attachment-picker
              [upload]="data.upload"
              [max]="1"
              [(files)]="files"
              [(busy)]="uploading"
            />
          }
          @case ('link') {
            <ui-form-field label="Link" for="mt-url" required>
              <input
                uiInput
                id="mt-url"
                name="url"
                type="url"
                maxlength="2000"
                placeholder="https://"
                [(ngModel)]="url"
              />
            </ui-form-field>
          }
          @case ('note') {
            <ui-form-field label="Note" for="mt-body" required>
              <textarea
                uiInput
                id="mt-body"
                name="body"
                rows="8"
                maxlength="20000"
                [(ngModel)]="body"
              ></textarea>
            </ui-form-field>
          }
        }
        <ui-switch
          [(checked)]="published"
          description="Families of the class can see published materials."
          >Published</ui-switch
        >
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [loading]="saving()"
          [disabled]="uploading()"
          (click)="save()"
        >
          Save
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class MaterialDrawer {
  protected readonly data = inject<MaterialFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Material>>(DialogRef);
  protected readonly m = this.data.material;
  protected readonly classes = classSubjects(this.data.targets);
  protected readonly classId = signal(this.m?.class_id ?? '');
  protected readonly subjects = computed(
    () => this.classes.find((c) => c.id === this.classId())?.subjects ?? [],
  );
  protected subjectId = this.m?.subject_id ?? '';
  protected title = this.m?.title ?? '';
  protected description = this.m?.description ?? '';
  protected readonly kind = signal<MaterialKind>(this.m?.kind ?? 'file');
  protected url = this.m?.url ?? '';
  protected body = this.m?.body ?? '';
  protected published = this.m?.published ?? true;
  protected readonly files = signal<Attachment[]>(this.m?.file ? [this.m.file] : []);
  protected readonly uploading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    if (this.m && !this.classes.some((c) => c.id === this.m!.class_id))
      this.classes.unshift({
        id: this.m.class_id,
        name: this.m.class_name,
        subjects: [{ id: this.m.subject_id, name: this.m.subject_name }],
      });
  }

  protected pickClass(id: string): void {
    this.classId.set(id);
    if (!this.subjects().some((j) => j.id === this.subjectId)) this.subjectId = '';
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.classId() || !this.subjectId) return this.error.set('Choose a class and subject.');
    if (!this.title.trim()) return this.error.set('Enter a title.');
    const kind = this.kind();
    if (kind === 'file' && !this.files().length) return this.error.set('Attach a file.');
    if (kind === 'link' && !/^https?:\/\/\S+/.test(this.url.trim()))
      return this.error.set('Enter a web address starting with http:// or https://.');
    if (kind === 'note' && !this.body.trim()) return this.error.set('Write the note.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          class_id: this.classId(),
          subject_id: this.subjectId,
          title: this.title.trim(),
          description: this.description.trim() || undefined,
          kind,
          file_id: kind === 'file' ? this.files()[0].id : undefined,
          url: kind === 'link' ? this.url.trim() : undefined,
          body: kind === 'note' ? this.body.trim() : undefined,
          published: this.published,
        }),
      );
    } catch (e) {
      const p = toProblem(e);
      this.error.set(problemMessage(p, { codes: CONTENT_ERRORS, fallback: 'Couldn’t save.' }));
    } finally {
      this.saving.set(false);
    }
  }
}
