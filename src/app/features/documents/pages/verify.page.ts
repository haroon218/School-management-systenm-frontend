import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { DocumentsApi } from '../data-access/documents.api';
import { TYPE_LABEL, type Verification } from '../data-access/documents.models';

/** Public `/verify/:school/:code` — what a certificate's QR code opens. No sign-in. */
@Component({
  selector: 'app-verify-page',
  imports: [DatePipe, UiButton, UiCard, UiEmptyState, UiIcon, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-h-dvh bg-bg px-4 py-8 sm:py-12' },
  template: `
    <main class="mx-auto w-full max-w-lg">
      <ui-page-header
        title="Certificate verification"
        [description]="'Code ' + code().toUpperCase()"
      />
      @if (notFound()) {
        <ui-card>
          <ui-empty-state
            icon="circle-alert"
            title="No certificate matches this code"
            description="Check the code printed under the QR code. A certificate that isn't listed here wasn't issued through this system."
          />
        </ui-card>
      } @else if (error(); as err) {
        <ui-card>
          <ui-empty-state
            icon="circle-alert"
            title="Couldn't check the certificate"
            [description]="err"
          >
            <button uiButton variant="outline" (click)="load()">Try again</button>
          </ui-empty-state>
        </ui-card>
      } @else if (!v()) {
        <ui-card><ui-skeleton class="h-56 w-full" /></ui-card>
      } @else {
        @let r = v()!;
        <ui-card>
          <div class="mb-5 flex items-center gap-3">
            @if (r.status === 'valid') {
              <span
                class="grid size-11 shrink-0 place-items-center rounded-full bg-success-soft text-success"
              >
                <ui-icon name="circle-check" [size]="22" />
              </span>
              <div>
                <h2 class="text-base font-semibold text-fg">Genuine certificate</h2>
                <p class="text-sm text-fg-muted">Issued by {{ r.school_name }} and still valid.</p>
              </div>
            } @else {
              <span
                class="grid size-11 shrink-0 place-items-center rounded-full bg-danger-soft text-danger"
              >
                <ui-icon name="warning" [size]="22" />
              </span>
              <div>
                <h2 class="text-base font-semibold text-fg">This certificate was revoked</h2>
                <p class="text-sm text-fg-muted">
                  {{ r.school_name }} withdrew it on {{ r.revoked_at | date: 'MMMM d, y' }}. Don't
                  accept it.
                </p>
              </div>
            }
          </div>
          <dl
            class="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2.5 border-t border-border pt-4 text-sm"
          >
            <dt class="text-fg-muted">Certificate</dt>
            <dd class="text-fg">
              {{ r.title }} <span class="text-fg-muted">({{ typeLabel[r.type] }})</span>
            </dd>
            <dt class="text-fg-muted">Issued to</dt>
            <dd class="font-medium text-fg">{{ r.student_name }}</dd>
            <dt class="text-fg-muted">Serial number</dt>
            <dd class="text-fg tabular-nums">{{ r.serial_no }}</dd>
            <dt class="text-fg-muted">Issued on</dt>
            <dd class="text-fg">{{ r.issued_at | date: 'MMMM d, y' }}</dd>
            <dt class="text-fg-muted">School</dt>
            <dd class="text-fg">{{ r.school_name }}, {{ r.branch_name }}</dd>
          </dl>
          <p class="mt-5 text-xs text-fg-subtle">
            Compare these details with the paper certificate; they must match exactly.
          </p>
        </ui-card>
      }
    </main>
  `,
})
export class VerifyPage {
  readonly school = input.required<string>();
  readonly code = input.required<string>();
  private readonly api = inject(DocumentsApi);
  protected readonly typeLabel: Record<string, string> = TYPE_LABEL;
  protected readonly v = signal<Verification | null>(null);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.school();
      this.code();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.v.set(null);
    this.error.set(null);
    this.notFound.set(false);
    try {
      this.v.set(await firstValueFrom(this.api.verify(this.school(), this.code())));
    } catch (e) {
      const p = toProblem(e);
      if (p.status === 404) this.notFound.set(true);
      else this.error.set(p.detail ?? 'Something went wrong.');
    }
  }
}
