import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  type RejectedFile,
  UiFileUpload,
  type UploadItem,
} from '../../../shared/ui/file-upload/file-upload';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { toMinor } from '../../../shared/utils/money';
import {
  CLAIM_CATEGORIES,
  CLAIM_ERRORS,
  claimProblem,
  type ClaimCategory,
  type ClaimFile,
  type ClaimInput,
} from '../data-access/payroll.models';

export interface NewClaimData {
  upload: (file: File) => Promise<ClaimFile>;
  submit: (input: ClaimInput) => Promise<unknown>;
}

const MAX_RECEIPTS = 5;

/** Claim back something you paid for the school, with photos or scans of the receipts. */
@Component({
  selector: 'app-new-claim-drawer',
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
      title="New expense claim"
      description="Approved claims are paid with your next salary or by Accounts."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field label="What was it for?" for="claim-title" required [error]="shown('title')">
          <input
            uiInput
            id="claim-title"
            name="title"
            maxlength="120"
            placeholder="e.g. Taxi to the board office"
            [ngModel]="title()"
            (ngModelChange)="title.set($event)"
          />
        </ui-form-field>
        <div class="grid gap-4 sm:grid-cols-2">
          <ui-form-field label="Category" for="claim-category" required>
            <select
              uiSelect
              id="claim-category"
              name="category"
              [ngModel]="category()"
              (ngModelChange)="category.set($event)"
            >
              @for (c of categories; track c.value) {
                <option [value]="c.value">{{ c.label }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Amount" for="claim-amount" required [error]="shown('amount_minor')">
            <input
              uiInput
              id="claim-amount"
              name="amount"
              inputmode="decimal"
              [ngModel]="amount()"
              (ngModelChange)="amount.set($event)"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Date spent" for="claim-date" required [error]="shown('expense_date')">
          <ui-date-picker
            id="claim-date"
            [ngModel]="date()"
            (ngModelChange)="date.set($event ?? '')"
          />
        </ui-form-field>
        <ui-form-field label="Note" for="claim-note" [error]="shown('note')">
          <textarea
            uiInput
            id="claim-note"
            name="note"
            rows="2"
            maxlength="500"
            [ngModel]="note()"
            (ngModelChange)="note.set($event)"
          ></textarea>
        </ui-form-field>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-sm font-medium text-fg">Receipts</legend>
          <ui-file-upload
            accept="application/pdf,image/jpeg,image/png,image/webp"
            [maxBytes]="10485760"
            hint="PDF or photo (JPG, PNG, WebP), up to 10 MB each, up to 5"
            multiple
            [disabled]="receipts().length >= max || uploading()"
            [items]="items()"
            (selected)="pick($event)"
            (rejected)="reject($event)"
            (remove)="drop($event)"
          />
          @if (uploadError(); as err) {
            <p role="alert" class="text-xs text-danger">{{ err }}</p>
          } @else if (!receipts().length) {
            <p class="text-xs text-fg-muted">Claims with receipts are approved faster.</p>
          }
        </fieldset>
        <button type="submit" hidden></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [loading]="saving()"
          [disabled]="uploading()"
          (click)="submit()"
        >
          Submit claim
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class NewClaimDrawer {
  protected readonly data = inject<NewClaimData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly categories = CLAIM_CATEGORIES;
  protected readonly max = MAX_RECEIPTS;
  protected readonly title = signal('');
  protected readonly category = signal<ClaimCategory>('travel');
  protected readonly amount = signal('');
  protected readonly date = signal(todayIso());
  protected readonly note = signal('');
  protected readonly receipts = signal<ClaimFile[]>([]);
  private readonly pending = signal<UploadItem[]>([]);
  protected readonly uploading = signal(false);
  protected readonly uploadError = signal<string | null>(null);
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly items = computed<UploadItem[]>(() => [
    ...this.receipts().map((f) => ({
      name: f.file_name,
      size: f.size_bytes,
      status: 'done' as const,
    })),
    ...this.pending(),
  ]);

  private readonly input = computed<ClaimInput>(() => ({
    category: this.category(),
    title: this.title(),
    expense_date: this.date(),
    amount_minor: toMinor(this.amount()) ?? 0,
    note: this.note().trim() || undefined,
    receipts: this.receipts().map((r) => r.id),
  }));
  private readonly problem = computed(() => claimProblem(this.input(), todayIso()));

  protected shown(field: keyof ClaimInput): string | null {
    const p = this.problem();
    return this.tried() && p?.field === field ? p.message : null;
  }

  protected async pick(files: File[]): Promise<void> {
    this.uploadError.set(null);
    const room = this.max - this.receipts().length;
    if (files.length > room) this.uploadError.set(`You can attach up to ${this.max} receipts.`);
    this.uploading.set(true);
    for (const f of files.slice(0, Math.max(0, room))) {
      this.pending.set([{ name: f.name, size: f.size, status: 'uploading' }]);
      try {
        const r = await this.data.upload(f);
        this.receipts.update((xs) => [...xs, r]);
        this.pending.set([]);
      } catch (e) {
        const p = toProblem(e);
        const msg = CLAIM_ERRORS[p.code] ?? p.detail ?? 'Upload failed. Try again.';
        this.pending.set([{ name: f.name, size: f.size, status: 'error', error: msg }]);
        this.uploadError.set(msg);
      }
    }
    this.uploading.set(false);
  }

  protected reject(r: RejectedFile[]): void {
    this.uploadError.set(r[0]?.reason ?? 'That file can’t be attached.');
  }

  protected drop(i: number): void {
    if (i < this.receipts().length) this.receipts.update((xs) => xs.filter((_, j) => j !== i));
    else this.pending.set([]);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (this.problem() || this.saving() || this.uploading()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.submit({ ...this.input(), title: this.title().trim() });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(CLAIM_ERRORS[p.code] ?? p.detail ?? 'Couldn’t submit. Try again.');
    } finally {
      this.saving.set(false);
    }
  }
}
