import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, last, tap } from 'rxjs';
import { UiButton } from '../../shared/ui/button/button';
import { UiDrawerShell } from '../../shared/ui/drawer/drawer';
import {
  UiFileUpload,
  type RejectedFile,
  type UploadItem,
} from '../../shared/ui/file-upload/file-upload';
import { UiFormField, UiSelect } from '../../shared/ui/form-field/form-field';
import { UiIcon } from '../../shared/ui/icon/icon';
import { AuthService } from '../auth/auth.service';
import { toProblem } from '../http/api.models';
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPE_LABEL,
  DOCUMENT_TYPES,
} from './document-types';
import { FileUploadService, type FileOwnerType } from './file-upload.service';

export interface DocumentUploadData {
  /** e.g. "Ali Raza" — shown under the title. */
  subject: string;
  ownerType: Extract<
    FileOwnerType,
    'student_document' | 'application_document' | 'employee_document'
  >;
  /** Document types to offer; defaults to the student/applicant list (D045). */
  types?: readonly { value: string; label: string }[];
  /** Links the finished upload to the record; rejects with the HTTP error. */
  attach(
    type: string,
    fileId: string,
    file: { name: string; size: number; type: string },
  ): Promise<unknown>;
  /** Friendly messages by problem code. */
  errors?: Record<string, string>;
}

/**
 * Upload one typed document (birth certificate, CNIC, degree, …) for a student, an applicant or a staff member:
 * pick the type and file, upload straight to storage, then attach it. Closes with true once attached.
 */
@Component({
  selector: 'app-document-upload-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFileUpload, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Upload document" [description]="data.subject">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        <ui-form-field label="Document type" for="doc-type" required>
          <select uiSelect id="doc-type" [(ngModel)]="type" [disabled]="saving()">
            @for (t of types; track t.value) {
              <option [value]="t.value">{{ t.label }}</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field
          label="File"
          required
          [error]="tried() && !file() ? 'Choose a file to upload.' : null"
        >
          <ui-file-upload
            [accept]="accept"
            [maxBytes]="maxBytes"
            hint="PDF or image (JPG, PNG, WebP), up to 10 MB"
            [disabled]="saving()"
            [items]="items()"
            (selected)="pick($event)"
            (rejected)="reject($event)"
            (remove)="clear()"
          />
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" icon="upload" [loading]="saving()" (click)="submit()">
          Upload
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class DocumentUploadDrawer {
  protected readonly data = inject<DocumentUploadData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly files = inject(FileUploadService);
  private readonly auth = inject(AuthService);

  protected readonly types =
    this.data.types ?? DOCUMENT_TYPES.map((t) => ({ value: t, label: DOCUMENT_TYPE_LABEL[t] }));
  protected readonly accept = DOCUMENT_ACCEPT;
  protected readonly maxBytes = DOCUMENT_MAX_BYTES;

  protected type: string = this.types[0]?.value ?? 'other';
  protected readonly file = signal<File | null>(null);
  protected readonly items = signal<UploadItem[]>([]);
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected pick(files: File[]): void {
    const f = files[0];
    if (!f) return;
    this.file.set(f);
    this.error.set(null);
    this.items.set([{ name: f.name, size: f.size, status: 'queued' }]);
  }

  protected reject(r: RejectedFile[]): void {
    this.error.set(r[0]?.reason ?? 'That file can’t be uploaded.');
  }

  protected clear(): void {
    this.file.set(null);
    this.items.set([]);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    const f = this.file();
    if (!f || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const meta = { name: f.name, size: f.size, type: f.type };
    const item = (patch: Partial<UploadItem>) =>
      this.items.set([{ name: f.name, size: f.size, status: 'uploading', ...patch }]);
    try {
      let fileId = `f-demo-${Date.now()}`;
      if (!this.auth.isDemo()) {
        item({ progress: 0 });
        const done = await firstValueFrom(
          this.files.upload(f, this.data.ownerType).pipe(
            tap((ev) => ev.kind === 'progress' && item({ progress: ev.percent })),
            last(),
          ),
        );
        if (done.kind === 'done') fileId = done.file.id;
      }
      item({ status: 'done' });
      await this.data.attach(this.type, fileId, meta);
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      const msg = this.data.errors?.[p.code] ?? p.detail ?? 'Upload failed. Try again.';
      item({ status: 'error', error: msg });
      this.error.set(msg);
    } finally {
      this.saving.set(false);
    }
  }
}
