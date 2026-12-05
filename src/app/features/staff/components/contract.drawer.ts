import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, last, tap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { FileUploadService } from '../../../core/files/file-upload.service';
import { DOCUMENT_ACCEPT, DOCUMENT_MAX_BYTES } from '../../../core/files/document-types';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiFileUpload,
  type RejectedFile,
  type UploadItem,
} from '../../../shared/ui/file-upload/file-upload';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import {
  type Contract,
  type ContractInput,
  EMPLOYMENT_TYPES,
  type EmploymentType,
  HR_RECORD_ERRORS,
} from '../data-access/staff.models';

export interface ContractDrawerData {
  employee: string;
  contract: Contract | null;
  /** Earliest start (the joining date). */
  minStart: string;
  save: (input: ContractInput) => Promise<unknown>;
}

/** Add or edit a contract: type, dates, monthly salary reference, terms and the signed copy. */
@Component({
  selector: 'app-contract-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFileUpload,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.contract ? 'Edit contract' : 'Add contract'"
      [description]="data.employee"
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      @if (!data.contract) {
        <p class="mb-4 text-sm text-fg-muted">
          A running open-ended contract ends the day before this one starts.
        </p>
      }
      <div class="flex flex-col gap-4">
        <ui-form-field label="Type" for="ct-type" required>
          <select uiSelect id="ct-type" [(ngModel)]="type" [disabled]="saving()">
            @for (t of types; track t.value) {
              <option [value]="t.value">{{ t.label }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field
            label="Starts"
            for="ct-start"
            required
            [error]="tried() && !start() ? 'Choose the start date.' : null"
          >
            <ui-date-picker
              id="ct-start"
              [ngModel]="start()"
              (ngModelChange)="start.set($event)"
              [min]="data.minStart"
              [disabled]="saving()"
            />
          </ui-form-field>
          <ui-form-field label="Ends" for="ct-end" hint="Empty = open-ended" [error]="endError()">
            <ui-date-picker
              id="ct-end"
              [ngModel]="end()"
              (ngModelChange)="end.set($event)"
              [min]="start() || undefined"
              [disabled]="saving()"
            />
          </ui-form-field>
        </div>
        <ui-form-field
          label="Monthly salary"
          for="ct-salary"
          hint="Gross, for reference; payroll setup holds the pay structure"
          [error]="tried() && salaryBad() ? 'Enter an amount, e.g. 85000.' : null"
        >
          <input
            uiInput
            id="ct-salary"
            inputmode="decimal"
            [(ngModel)]="salary"
            [disabled]="saving()"
          />
        </ui-form-field>
        <ui-form-field label="Terms" for="ct-terms" hint="Notice period, probation conditions…">
          <textarea
            uiInput
            id="ct-terms"
            rows="3"
            maxlength="4000"
            [(ngModel)]="terms"
            [disabled]="saving()"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Signed copy">
          @if (existingFile(); as f) {
            <div class="flex items-center gap-2 text-sm text-fg">
              <ui-icon name="paperclip" [size]="14" class="text-fg-subtle" />
              <span class="min-w-0 flex-1 truncate">{{ f }}</span>
              <button uiButton variant="ghost" size="sm" type="button" (click)="dropFile()">
                Replace
              </button>
            </div>
          } @else {
            <ui-file-upload
              [accept]="accept"
              [maxBytes]="maxBytes"
              hint="PDF or image, up to 10 MB"
              [disabled]="saving()"
              [items]="items()"
              (selected)="pick($event)"
              (rejected)="reject($event)"
              (remove)="clear()"
            />
          }
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ContractDrawer {
  protected readonly data = inject<ContractDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly files = inject(FileUploadService);
  private readonly auth = inject(AuthService);
  protected readonly types = EMPLOYMENT_TYPES;
  protected readonly accept = DOCUMENT_ACCEPT;
  protected readonly maxBytes = DOCUMENT_MAX_BYTES;

  private readonly c = this.data.contract;
  protected type: EmploymentType = this.c?.type ?? 'permanent';
  protected readonly start = signal<string | null>(this.c?.start_date ?? null);
  protected readonly end = signal<string | null>(this.c?.end_date ?? null);
  protected salary = this.c?.salary_minor != null ? fromMinor(this.c.salary_minor) : '';
  protected terms = this.c?.terms ?? '';
  private fileId: string | null = this.c?.file_id ?? null;
  protected readonly existingFile = signal<string | null>(
    this.c?.file_id ? this.c.file_name || 'Attached file' : null,
  );
  private readonly file = signal<File | null>(null);
  protected readonly items = signal<UploadItem[]>([]);
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly endError = computed(() => {
    const s = this.start();
    const e = this.end();
    return s && e && e < s ? 'Ends before it starts.' : null;
  });

  protected salaryBad(): boolean {
    return this.salary.trim() !== '' && toMinor(this.salary) === null;
  }

  protected dropFile(): void {
    this.fileId = null;
    this.existingFile.set(null);
  }

  protected pick(files: File[]): void {
    const f = files[0];
    if (!f) return;
    this.file.set(f);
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
    if (this.saving() || !this.start() || this.endError() || this.salaryBad()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const f = this.file();
      if (f) {
        const item = (patch: Partial<UploadItem>) =>
          this.items.set([{ name: f.name, size: f.size, status: 'uploading', ...patch }]);
        this.fileId = `f-demo-${Date.now()}`;
        if (!this.auth.isDemo()) {
          const done = await firstValueFrom(
            this.files.upload(f, 'employee_document').pipe(
              tap((ev) => ev.kind === 'progress' && item({ progress: ev.percent })),
              last(),
            ),
          );
          if (done.kind === 'done') this.fileId = done.file.id;
        }
        item({ status: 'done' });
        this.file.set(null);
        this.existingFile.set(f.name);
      }
      const salary = this.salary.trim() ? toMinor(this.salary) : null;
      await this.data.save({
        type: this.type,
        start_date: this.start()!,
        end_date: this.end() || undefined,
        salary_minor: salary ?? undefined,
        terms: this.terms.trim() || undefined,
        file_id: this.fileId ?? undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(HR_RECORD_ERRORS[p.code] ?? p.detail ?? 'Couldn’t save. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
