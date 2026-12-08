import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiSkeleton,
  UiTabs,
} from '../../../shared/ui';
import { saveBlob } from '../data-access/download';
import { ExamsApi } from '../data-access/exams.api';
import {
  answerLine,
  durationLabel,
  firstNumber,
  marksLabel,
  optionLetter,
  type QPaper,
  QUESTION_ERRORS,
} from '../data-access/questions.models';

/** `/exams/question-papers/:id/print` — the paper or its answer key, ready to print (E8). */
@Component({
  selector: 'app-paper-print-page',
  imports: [RouterLink, UiButton, UiCard, UiEmptyState, UiSkeleton, UiTabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-4 flex flex-wrap items-center gap-2 print:hidden">
      <a uiButton variant="ghost" icon="arrow-left" [routerLink]="['/exams/question-papers', id()]">
        Back to paper
      </a>
      <span class="flex-1"></span>
      <ui-tabs
        [tabs]="[
          { id: 'paper', label: 'Paper' },
          { id: 'key', label: 'Answer key' },
        ]"
        [active]="key() ? 'key' : 'paper'"
        (activeChange)="setKey($event === 'key')"
      />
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
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the paper" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!paper()) {
      <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
    } @else {
      @let p = paper()!;
      <article
        class="mx-auto max-w-3xl rounded-md border border-border bg-surface px-6 py-8 font-serif text-fg sm:px-10 print:max-w-none print:border-0 print:p-0"
        [attr.aria-label]="key() ? p.name + ' answer key' : p.name"
      >
        <header class="border-b-2 border-fg pb-2 text-center">
          <h1 class="text-xl font-bold">{{ p.name }}</h1>
          @if (key()) {
            <p class="mt-1 font-sans text-xs font-bold tracking-[0.14em] uppercase">Answer key</p>
          }
        </header>
        <div class="my-2 flex flex-wrap justify-between gap-2 font-sans text-sm">
          <span>
            Subject: <b>{{ p.subject_name }}</b>
            @if (p.class_level_name) {
              · Class: <b>{{ p.class_level_name }}</b>
            }
          </span>
          <span>
            @if (p.duration_minutes) {
              Time: <b>{{ duration(p.duration_minutes) }}</b> ·
            }
            Total marks: <b>{{ marks(p.total_marks) }}</b>
          </span>
        </div>
        @if (!key()) {
          <div class="mb-4 grid grid-cols-3 gap-4 font-sans text-sm">
            <span class="border-b border-border-strong pb-1">Name:</span>
            <span class="border-b border-border-strong pb-1">Roll no:</span>
            <span class="border-b border-border-strong pb-1">Section:</span>
          </div>
          @if (p.instructions) {
            <p class="mb-4 rounded border border-border px-3 py-2 text-sm whitespace-pre-line">
              {{ p.instructions }}
            </p>
          }
        }

        @for (s of p.sections; track $index; let si = $index) {
          <section class="mb-5">
            <h2
              class="mt-4 mb-1 flex justify-between border-b border-border pb-1 font-sans text-sm font-bold"
            >
              <span>{{ s.title }}</span><span>{{ marks(s.marks) }} marks</span>
            </h2>
            @if (s.instructions && !key()) {
              <p class="mb-2 text-sm italic">{{ s.instructions }}</p>
            }
            <ol class="flex flex-col">
              @for (q of s.questions; track q.id; let qi = $index) {
                <li class="grid grid-cols-[2rem_1fr_3rem] gap-1 py-1.5 break-inside-avoid">
                  <span class="font-bold">{{ start(si) + qi }}.</span>
                  <div>
                    <p class="whitespace-pre-line">{{ q.body }}</p>
                    @if (key()) {
                      <p class="mt-0.5 whitespace-pre-line">
                        <span class="mr-1 font-sans text-xs font-semibold text-fg-muted"
                          >Answer</span
                        >
                        {{ answer(q) }}
                      </p>
                      @if (q.type === 'mcq' && q.answer) {
                        <p class="mt-0.5 text-sm whitespace-pre-line text-fg-muted">
                          {{ q.answer }}
                        </p>
                      }
                    } @else if (q.type === 'mcq') {
                      <p class="mt-1 grid grid-cols-2 gap-x-6">
                        @for (o of q.options; track $index; let oi = $index) {
                          <span>({{ letter(oi) }}) {{ o.text }}</span>
                        }
                      </p>
                    } @else if (q.type === 'true_false') {
                      <p class="mt-1 font-sans text-sm">True / False</p>
                    } @else if (q.type === 'short' || q.type === 'long') {
                      @for (l of lines(q.type); track $index) {
                        <div class="h-7 border-b border-dotted border-border-strong"></div>
                      }
                    }
                  </div>
                  <span class="text-right font-sans text-sm text-fg-muted"
                    >[{{ marks(q.marks) }}]</span
                  >
                </li>
              }
            </ol>
          </section>
        }
        <p class="mt-6 text-center font-sans text-xs text-fg-muted">
          {{ key() ? 'End of answer key' : 'End of paper' }}
        </p>
      </article>
    }
  `,
})
export class PaperPrintPage {
  readonly id = input.required<string>();
  /** Query param: answers=true shows the answer key. */
  readonly answers = input<string>();

  private readonly api = inject(ExamsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly marks = marksLabel;
  protected readonly duration = durationLabel;
  protected readonly letter = optionLetter;
  protected readonly answer = answerLine;
  protected readonly paper = signal<QPaper | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloading = signal(false);
  protected readonly key = computed(() => this.answers() === 'true');

  constructor() {
    effect(() => {
      if (this.id()) void this.load();
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.paper.set(null);
    try {
      this.paper.set(await firstValueFrom(this.api.questionPaper(this.id())));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected start(si: number): number {
    return firstNumber(this.paper()?.sections ?? [], si);
  }

  protected lines(type: string): number[] {
    return Array.from({ length: type === 'long' ? 8 : 3 });
  }

  protected setKey(on: boolean): void {
    void this.router.navigate([], {
      queryParams: { answers: on ? 'true' : null },
      replaceUrl: true,
    });
  }

  protected print(): void {
    window.print();
  }

  protected async download(): Promise<void> {
    const p = this.paper();
    if (!p) return;
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.questionPaperPdf(p.id, this.key()));
      saveBlob(blob, `${p.name} - ${this.key() ? 'Answer key' : 'Question paper'}.pdf`);
    } catch (e) {
      const pr = toProblem(e);
      this.toast.error("Couldn't download the PDF", QUESTION_ERRORS[pr.code] ?? pr.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
