import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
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
import { ExamsApi } from '../data-access/exams.api';
import {
  durationLabel,
  marksLabel,
  type QPaperSummary,
  QUESTION_ERRORS,
} from '../data-access/questions.models';

/** `/exams/question-papers` — papers built from the question bank (E8). */
@Component({
  selector: 'app-papers-page',
  imports: [
    DatePipe,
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
    <ui-page-header
      title="Question papers"
      description="Papers drawn from the question bank by a blueprint, printed with an answer key."
      [breadcrumbs]="[
        { label: 'Exams', link: '/exams' },
        { label: 'Question bank', link: '/exams/questions' },
        { label: 'Question papers' },
      ]"
    >
      <a uiButton icon="plus" routerLink="/exams/question-papers/new">New paper</a>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the papers" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!papers()) {
      <ui-card><ui-skeleton class="h-48 w-full" /></ui-card>
    } @else if (!papers()!.length) {
      <ui-card>
        <ui-empty-state
          icon="file-text"
          title="No question papers yet"
          description="Set out the sections and how many questions of each type and difficulty you want; the paper is drawn from the bank."
        >
          <a uiButton variant="outline" icon="plus" routerLink="/exams/question-papers/new">
            Build a paper
          </a>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <table class="w-full text-sm">
          <caption class="sr-only">
            Question papers
          </caption>
          <thead>
            <tr class="border-b border-border text-left text-xs text-fg-muted">
              <th scope="col" class="px-4 py-2 font-medium sm:pl-5">Paper</th>
              <th scope="col" class="hidden px-2 py-2 text-right font-medium sm:table-cell">
                Questions
              </th>
              <th scope="col" class="px-2 py-2 text-right font-medium">Marks</th>
              <th scope="col" class="px-2 py-2 font-medium">Status</th>
              <th scope="col" class="hidden px-2 py-2 font-medium md:table-cell">Updated</th>
              <th scope="col" class="px-4 py-2 sm:pr-5"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (p of papers(); track p.id) {
              <tr class="border-b border-border last:border-0">
                <td class="px-4 py-2.5 sm:pl-5">
                  <a
                    class="font-medium text-fg hover:underline"
                    [routerLink]="['/exams/question-papers', p.id]"
                    >{{ p.name }}</a
                  >
                  <p class="text-xs text-fg-muted">
                    {{ p.subject_name }}
                    @if (p.class_level_name) {
                      · {{ p.class_level_name }}
                    }
                    @if (p.duration_minutes) {
                      · {{ duration(p.duration_minutes) }}
                    }
                  </p>
                </td>
                <td class="hidden px-2 py-2.5 text-right tabular-nums sm:table-cell">
                  {{ p.questions }}
                </td>
                <td class="px-2 py-2.5 text-right tabular-nums">{{ marks(p.total_marks) }}</td>
                <td class="px-2 py-2.5">
                  <ui-badge [tone]="p.status === 'final' ? 'success' : 'neutral'">
                    {{ p.status === 'final' ? 'Final' : 'Draft' }}
                  </ui-badge>
                </td>
                <td class="hidden px-2 py-2.5 text-fg-muted md:table-cell">
                  {{ p.updated_at | date: 'd MMM y' }}
                </td>
                <td class="px-4 py-2.5 text-right whitespace-nowrap sm:pr-5">
                  <a
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="printer"
                    [routerLink]="['/exams/question-papers', p.id, 'print']"
                    [attr.aria-label]="'Print ' + p.name"
                  ></a>
                  <button
                    uiButton
                    variant="ghost"
                    size="icon"
                    icon="trash"
                    [attr.aria-label]="'Delete ' + p.name"
                    (click)="remove(p)"
                  ></button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </ui-card>
    }
  `,
})
export class PapersPage {
  private readonly api = inject(ExamsApi);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly marks = marksLabel;
  protected readonly duration = durationLabel;
  protected readonly papers = signal<QPaperSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.papers.set(null);
    try {
      this.papers.set(await firstValueFrom(this.api.questionPapers()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async remove(p: QPaperSummary): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete ${p.name}?`,
      message: 'The questions stay in the bank.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteQuestionPaper(p.id));
      this.papers.update((x) => (x ?? []).filter((y) => y.id !== p.id));
      this.toast.success('Paper deleted');
    } catch (e) {
      const pr = toProblem(e);
      this.toast.error("Couldn't delete the paper", QUESTION_ERRORS[pr.code] ?? pr.detail);
    }
  }
}
