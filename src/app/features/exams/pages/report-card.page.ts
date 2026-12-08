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
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { ReportCardView } from '../components/report-card.view';
import { saveBlob } from '../data-access/download';
import { ExamsApi } from '../data-access/exams.api';
import { type ReportCard, RESULT_ERRORS } from '../data-access/results.models';

/** `/exams/report-cards/:resultId` — a student's report card, ready to print or download. */
@Component({
  selector: 'app-report-card-page',
  imports: [
    DatePipe,
    ReportCardView,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = card();
    <ui-page-header
      class="print:hidden"
      title="Report card"
      [description]="c ? c.result.full_name + ' · ' + c.title : ''"
      [breadcrumbs]="[{ label: 'Exams', link: '/exams' }, { label: c?.result?.full_name ?? '…' }]"
    >
      @if (c) {
        <span class="flex gap-2">
          <button
            uiButton
            variant="outline"
            icon="download"
            [loading]="downloading()"
            (click)="download()"
          >
            PDF
          </button>
          <button uiButton icon="printer" (click)="print()">Print</button>
        </span>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the report card"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!c) {
      <ui-card><ui-skeleton class="h-[32rem] w-full" /></ui-card>
    } @else {
      @if (c.published) {
        <p
          class="mx-auto mb-3 flex max-w-4xl items-start gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm print:hidden"
        >
          <ui-icon
            [name]="c.result.acknowledged_at ? 'circle-check' : 'clock'"
            [size]="16"
            class="mt-0.5 shrink-0"
            [class]="c.result.acknowledged_at ? 'text-success' : 'text-fg-muted'"
          />
          @if (c.result.acknowledged_at) {
            <span>
              A guardian acknowledged this report card on
              {{ c.result.acknowledged_at | date: 'MMM d, y, h:mm a' }}.
              @if (c.result.ack_comment) {
                <span class="block text-fg-muted">“{{ c.result.ack_comment }}”</span>
              }
            </span>
          } @else {
            <span class="text-fg-muted">Not yet acknowledged by a guardian in the parent app.</span>
          }
        </p>
      }
      <app-report-card-view [card]="c" />
    }
  `,
})
export class ReportCardPage {
  readonly resultId = input.required<string>();

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  protected readonly card = signal<ReportCard | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  private seq = 0;

  constructor() {
    effect(() => {
      this.resultId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.card.set(null);
    try {
      const c = await firstValueFrom(this.api.reportCard(this.resultId()));
      if (mine !== this.seq) return;
      this.card.set(c);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected print(): void {
    window.print();
  }

  protected async download(): Promise<void> {
    const c = this.card()!;
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.reportCardPdf({ result: this.resultId() }));
      saveBlob(blob, `${c.result.full_name} - ${c.title}.pdf`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download the PDF", RESULT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
