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
import type { AdmitVerification } from '../data-access/admit.models';
import { ExamsApi } from '../data-access/exams.api';

/** Public `/verify-admit/:school/:code`, what an admit card's QR code opens. No sign-in. */
@Component({
  selector: 'app-verify-admit-page',
  imports: [DatePipe, UiButton, UiCard, UiEmptyState, UiIcon, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-h-dvh bg-bg px-4 py-8 sm:py-12' },
  template: `
    <main class="mx-auto w-full max-w-lg">
      <ui-page-header title="Admit card check" [description]="'Code ' + code().toUpperCase()" />
      @if (notFound()) {
        <ui-card>
          <ui-empty-state
            icon="circle-alert"
            title="No admit card matches this code"
            description="Check the code printed under the QR code. Don't admit a student whose card isn't listed here."
          />
        </ui-card>
      } @else if (error(); as err) {
        <ui-card>
          <ui-empty-state icon="circle-alert" title="Couldn't check the card" [description]="err">
            <button uiButton variant="outline" (click)="load()">Try again</button>
          </ui-empty-state>
        </ui-card>
      } @else if (!v()) {
        <ui-card><ui-skeleton class="h-56 w-full" /></ui-card>
      } @else {
        @let r = v()!;
        <ui-card>
          <div class="mb-5 flex items-center gap-3">
            <span
              class="grid size-11 shrink-0 place-items-center rounded-full bg-success-soft text-success"
            >
              <ui-icon name="circle-check" [size]="22" />
            </span>
            <div>
              <h2 class="text-base font-semibold text-fg">Genuine admit card</h2>
              <p class="text-sm text-fg-muted">Issued by {{ r.school_name }}.</p>
            </div>
          </div>
          <dl
            class="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2.5 border-t border-border pt-4 text-sm"
          >
            <dt class="text-fg-muted">Student</dt>
            <dd class="font-medium text-fg">{{ r.student_name }}</dd>
            <dt class="text-fg-muted">Class</dt>
            <dd class="text-fg">{{ r.class_name }}{{ r.roll_no ? ' · Roll ' + r.roll_no : '' }}</dd>
            <dt class="text-fg-muted">Exam</dt>
            <dd class="text-fg">
              {{ r.exam_name }}
              @if (r.start_date) {
                <span class="block text-fg-muted"
                  >{{ r.start_date | date: 'MMM d' }} – {{ r.end_date | date: 'MMM d, y' }}</span
                >
              }
            </dd>
            <dt class="text-fg-muted">Seat</dt>
            <dd class="text-fg tabular-nums">
              {{ r.seat_no ? r.seat_no + ' · ' + r.seat_room : 'Not seated yet' }}
            </dd>
            <dt class="text-fg-muted">School</dt>
            <dd class="text-fg">{{ r.school_name }}, {{ r.branch_name }}</dd>
          </dl>
          <p class="mt-5 text-xs text-fg-subtle">
            The name and class on the paper card must match these details.
          </p>
        </ui-card>
      }
    </main>
  `,
})
export class VerifyAdmitPage {
  readonly school = input.required<string>();
  readonly code = input.required<string>();
  private readonly api = inject(ExamsApi);
  protected readonly v = signal<AdmitVerification | null>(null);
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
      this.v.set(await firstValueFrom(this.api.verifyAdmit(this.school(), this.code())));
    } catch (e) {
      const p = toProblem(e);
      if (p.status === 404) this.notFound.set(true);
      else this.error.set(p.detail ?? 'Something went wrong.');
    }
  }
}
