import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { toProblem } from '../../../core/http/api.models';
import {
  type RejectedFile,
  UiFileUpload,
  type UploadItem,
} from '../../../shared/ui/file-upload/file-upload';
import type { Attachment } from '../data-access/homework.models';

/** Picks files, uploads each at once through `upload`, and keeps the finished ones in `files`. */
@Component({
  selector: 'app-attachment-picker',
  imports: [UiFileUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-file-upload
      accept="application/pdf,image/jpeg,image/png,image/webp"
      [maxBytes]="10485760"
      hint="PDF or image (JPG, PNG, WebP), up to 10 MB each"
      multiple
      [disabled]="disabled() || full()"
      [items]="items()"
      (selected)="pick($event)"
      (rejected)="reject($event)"
      (remove)="drop($event)"
    />
    @if (error(); as err) {
      <p role="alert" class="mt-1.5 text-xs text-danger">{{ err }}</p>
    }
  `,
})
export class AttachmentPicker {
  readonly upload = input.required<(file: File) => Promise<Attachment>>();
  readonly max = input(10);
  readonly disabled = input(false);
  readonly files = model<Attachment[]>([]);
  /** True while an upload is running. */
  readonly busy = model(false);
  private readonly pending = signal<UploadItem[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly full = computed(() => this.files().length >= this.max());
  protected readonly items = computed<UploadItem[]>(() => [
    ...this.files().map((f) => ({
      name: f.file_name,
      size: f.size_bytes,
      status: 'done' as const,
    })),
    ...this.pending(),
  ]);

  protected async pick(files: File[]): Promise<void> {
    this.error.set(null);
    const room = this.max() - this.files().length;
    if (files.length > room) this.error.set(`You can attach up to ${this.max()} files.`);
    this.busy.set(true);
    for (const f of files.slice(0, Math.max(0, room))) {
      this.pending.set([{ name: f.name, size: f.size, status: 'uploading' }]);
      try {
        const a = await this.upload()(f);
        this.files.update((xs) => [...xs, a]);
        this.pending.set([]);
      } catch (e) {
        const msg = toProblem(e).detail ?? 'Upload failed. Try again.';
        this.pending.set([{ name: f.name, size: f.size, status: 'error', error: msg }]);
        this.error.set(msg);
      }
    }
    this.busy.set(false);
  }

  protected reject(r: RejectedFile[]): void {
    this.error.set(r[0]?.reason ?? 'That file can’t be attached.');
  }

  protected drop(i: number): void {
    const done = this.files().length;
    if (i < done) this.files.update((xs) => xs.filter((_, j) => j !== i));
    else this.pending.set([]);
  }
}
