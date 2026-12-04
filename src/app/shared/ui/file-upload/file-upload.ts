import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { UiButton } from '../button/button';
import { UiIcon } from '../icon/icon';

/** A file being (or done being) uploaded, for the list under the drop zone. */
export interface UploadItem {
  name: string;
  size: number;
  /** 0–100 while uploading. */
  progress?: number;
  status: 'queued' | 'uploading' | 'done' | 'error';
  error?: string;
}

export interface RejectedFile {
  file: File;
  reason: string;
}

/**
 * Drag-and-drop / browse picker. It only selects and validates files; the page uploads them (see
 * `FileUploadService`) and passes progress back through `items`.
 *   <ui-file-upload accept="application/pdf,image/*" [maxBytes]="10_485_760" multiple
 *       [items]="uploads()" (selected)="upload($event)" (rejected)="warn($event)" (remove)="drop($event)" />
 * Keyboard: the drop zone is a button (Enter/Space opens the file chooser).
 */
@Component({
  selector: 'ui-file-upload',
  imports: [UiButton, UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-3' },
  template: `
    <button
      type="button"
      class="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors duration-150 outline-none focus-visible:border-primary-500 focus-visible:ring-3 focus-visible:ring-primary-500/20 disabled:cursor-not-allowed disabled:opacity-60"
      [class]="
        dragging()
          ? 'border-primary-500 bg-primary-50'
          : 'border-border-strong bg-surface-2/40 hover:border-fg-subtle'
      "
      [disabled]="disabled()"
      [attr.aria-describedby]="hintId"
      (click)="picker.click()"
      (dragover)="over($event)"
      (dragleave)="dragging.set(false)"
      (drop)="dropped($event)"
    >
      <span
        class="flex size-10 items-center justify-center rounded-full bg-surface text-primary-600 shadow-xs"
      >
        <ui-icon name="upload" [size]="18" />
      </span>
      <span class="text-sm text-fg"
        ><span class="font-medium text-primary-600">Click to upload</span> or drag and drop</span
      >
      <span class="text-xs text-fg-subtle" [id]="hintId">{{ hint() || defaultHint() }}</span>
    </button>
    <input
      #picker
      type="file"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      [accept]="accept()"
      [multiple]="multiple()"
      (change)="picked(picker)"
    />
    @if (items().length) {
      <ul class="flex flex-col gap-2" aria-label="Files">
        @for (it of items(); track it.name + $index; let i = $index) {
          <li class="flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2">
            <ui-icon name="file-text" [size]="18" class="shrink-0 text-fg-muted" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="truncate text-sm text-fg">{{ it.name }}</span>
                <span class="shrink-0 text-xs text-fg-subtle">{{ size(it.size) }}</span>
              </div>
              @if (it.status === 'uploading') {
                <div
                  class="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-2"
                  role="progressbar"
                  [attr.aria-valuenow]="it.progress ?? 0"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  [attr.aria-label]="'Uploading ' + it.name"
                >
                  <div
                    class="h-full bg-primary-600 transition-[width] duration-150"
                    [style.width.%]="it.progress ?? 0"
                  ></div>
                </div>
              } @else if (it.status === 'error') {
                <p class="mt-0.5 text-xs text-danger" role="alert">
                  {{ it.error || 'Upload failed' }}
                </p>
              }
            </div>
            @if (it.status === 'done') {
              <ui-icon
                name="circle-check"
                [size]="16"
                class="shrink-0 text-success"
                aria-label="Uploaded"
              />
            }
            <button
              uiButton
              variant="ghost"
              size="icon"
              icon="x"
              [attr.aria-label]="'Remove ' + it.name"
              (click)="remove.emit(i)"
            ></button>
          </li>
        }
      </ul>
    }
  `,
})
export class UiFileUpload {
  readonly accept = input('');
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly maxBytes = input(10 * 1024 * 1024);
  readonly hint = input<string>();
  readonly items = input<readonly UploadItem[]>([]);
  readonly selected = output<File[]>();
  readonly rejected = output<RejectedFile[]>();
  readonly remove = output<number>();
  protected readonly dragging = signal(false);
  protected readonly hintId = `ui-file-hint-${Math.random().toString(36).slice(2, 8)}`;
  protected readonly defaultHint = computed(() => {
    const types = this.accept()
      ? this.accept()
          .split(',')
          .map((t) =>
            t.trim().replace('application/', '').replace('image/*', 'images').toUpperCase(),
          )
          .join(', ')
      : 'Any file';
    return `${types} · up to ${this.size(this.maxBytes())}`;
  });

  protected over(e: DragEvent) {
    e.preventDefault();
    if (!this.disabled()) this.dragging.set(true);
  }

  protected dropped(e: DragEvent) {
    e.preventDefault();
    this.dragging.set(false);
    if (!this.disabled()) this.take(Array.from(e.dataTransfer?.files ?? []));
  }

  protected picked(el: HTMLInputElement) {
    this.take(Array.from(el.files ?? []));
    el.value = ''; // allow picking the same file again
  }

  /** Validates type and size, then emits the good and bad files separately. */
  take(files: File[]) {
    if (!this.multiple()) files = files.slice(0, 1);
    const ok: File[] = [];
    const bad: RejectedFile[] = [];
    for (const f of files) {
      if (!this.accepts(f)) bad.push({ file: f, reason: 'This file type isn’t allowed.' });
      else if (f.size > this.maxBytes())
        bad.push({ file: f, reason: `Larger than ${this.size(this.maxBytes())}.` });
      else ok.push(f);
    }
    if (ok.length) this.selected.emit(ok);
    if (bad.length) this.rejected.emit(bad);
  }

  private accepts(f: File): boolean {
    const rules = this.accept()
      .split(',')
      .map((r) => r.trim().toLowerCase())
      .filter(Boolean);
    if (!rules.length) return true;
    const type = f.type.toLowerCase();
    const name = f.name.toLowerCase();
    return rules.some((r) =>
      r.startsWith('.')
        ? name.endsWith(r)
        : r.endsWith('/*')
          ? type.startsWith(r.slice(0, -1))
          : type === r,
    );
  }

  protected size(n: number): string {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0).replace(/\.0$/, '')} MB`;
  }
}
