import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { CertFrame } from '../components/cert-frame';
import { DocumentsNav, REVOKE } from '../components/documents-nav';
import { RevokeDialog } from '../components/revoke.dialog';
import { DocumentsApi } from '../data-access/documents.api';
import {
  DOC_ERRORS,
  type Issued,
  type IssuedDetail,
  type Orientation,
  type PageSize,
  printHtml,
  TYPE_LABEL,
  TYPE_TONE,
} from '../data-access/documents.models';
import { saveBlob } from '../data-access/save-blob';

/** `/documents/issued/:id` — one certificate: the printed page, verification details, print/PDF/revoke. */
@Component({
  selector: 'app-certificate-page',
  imports: [
    CertFrame,
    DatePipe,
    DocumentsNav,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Certificate" />
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the certificate"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
          <a uiButton variant="ghost" routerLink="/documents/issued">Back to the register</a>
        </ui-empty-state>
      </ui-card>
    } @else if (!doc()) {
      <ui-page-header title="Certificate" />
      <div class="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <ui-card><ui-skeleton class="h-[32rem] w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-60 w-full" /></ui-card>
      </div>
    } @else {
      @let d = doc()!;
      <ui-page-header [title]="d.student_name" [description]="d.title + ' · ' + d.serial_no">
        <button uiButton variant="outline" icon="printer" (click)="print()">Print</button>
        <button
          uiButton
          variant="outline"
          icon="download"
          [loading]="downloading()"
          (click)="download()"
        >
          Download PDF
        </button>
        @if (!d.revoked_at) {
          <button *hasPermission="revokePerm" uiButton variant="danger" (click)="revoke()">
            Revoke
          </button>
        }
      </ui-page-header>
      <app-documents-nav />
      <div class="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <app-cert-frame
          [html]="d.html"
          [pageSize]="size()[0]"
          [orientation]="size()[1]"
          [label]="d.title + ' for ' + d.student_name"
        />
        <ui-card>
          <div class="mb-3 flex items-center gap-2">
            @if (d.revoked_at) {
              <ui-badge tone="danger" dot>Revoked</ui-badge>
            } @else {
              <ui-badge tone="success" dot>Valid</ui-badge>
            }
            <ui-badge [tone]="tone[d.type]">{{ typeLabel[d.type] }}</ui-badge>
          </div>
          <dl class="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
            <dt class="text-fg-muted">Serial</dt>
            <dd class="font-medium text-fg tabular-nums">{{ d.serial_no }}</dd>
            <dt class="text-fg-muted">Student</dt>
            <dd class="text-fg">{{ d.student_name }} · {{ d.admission_no }}</dd>
            <dt class="text-fg-muted">Issued</dt>
            <dd class="text-fg">
              {{ d.issued_at | date: 'MMM d, y, h:mm a' }} by {{ d.issued_by_name || '—' }}
            </dd>
            <dt class="text-fg-muted">Verification</dt>
            <dd class="font-mono text-fg">{{ d.verification_code }}</dd>
            @if (d.revoked_at) {
              <dt class="text-fg-muted">Revoked</dt>
              <dd class="text-fg">{{ d.revoked_at | date: 'MMM d, y' }} — {{ d.revoke_reason }}</dd>
            }
          </dl>
          <div class="mt-4 border-t border-border pt-4">
            <p class="mb-2 text-xs text-fg-muted">
              The QR code on the certificate opens this public page:
            </p>
            <div class="flex items-center gap-2">
              <a
                class="min-w-0 flex-1 truncate text-sm text-primary-600 hover:underline"
                [href]="d.verify_url"
                target="_blank"
                rel="noopener"
                >{{ d.verify_url }}</a
              >
              <button
                uiButton
                variant="ghost"
                size="sm"
                icon="copy"
                aria-label="Copy verification link"
                (click)="copy(d.verify_url)"
              ></button>
            </div>
          </div>
        </ui-card>
      </div>
    }
  `,
})
export class CertificatePage {
  readonly id = input.required<string>();
  private readonly api = inject(DocumentsApi);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  protected readonly revokePerm = REVOKE;
  protected readonly typeLabel: Record<string, string> = TYPE_LABEL;
  protected readonly tone: Record<string, (typeof TYPE_TONE)['custom']> = TYPE_TONE;
  protected readonly doc = signal<IssuedDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  private seq = 0;

  /** Page size and orientation, read from the stored page's CSS `page:` name. */
  protected readonly size = computed<[PageSize, Orientation]>(() => {
    const m = /page:(A4|A5|Letter)-(portrait|landscape)/.exec(this.doc()?.html ?? '');
    return m ? [m[1] as PageSize, m[2] as Orientation] : ['A4', 'portrait'];
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.doc.set(null);
    try {
      const d = await firstValueFrom(this.api.get(this.id()));
      if (mine === this.seq) this.doc.set(d);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected print(): void {
    printHtml(this.doc()!.html);
  }

  protected async download(): Promise<void> {
    const d = this.doc()!;
    this.downloading.set(true);
    try {
      saveBlob(
        await firstValueFrom(this.api.pdf([d.id])),
        `${d.serial_no} - ${d.student_name}.pdf`,
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download", DOC_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }

  protected async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('Link copied');
    } catch {
      this.toast.error("Couldn't copy", url);
    }
  }

  protected async revoke(): Promise<void> {
    const ref = this.dialogs.open<Issued, Issued, RevokeDialog>(RevokeDialog, this.doc()!);
    const done = await firstValueFrom(ref.closed);
    if (!done) return;
    this.toast.success(`Certificate ${done.serial_no} revoked`);
    void this.load();
  }
}
