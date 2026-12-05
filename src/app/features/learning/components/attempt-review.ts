import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { describeResponse, type AttemptQuestion } from '../data-access/content.models';

/** An attempt's questions with the answer given, the right answer and the marks awarded. */
@Component({
  selector: 'app-attempt-review',
  imports: [UiBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="flex flex-col gap-3">
      @for (q of questions(); track q.id; let i = $index) {
        <li class="rounded-md border border-border p-3 text-sm" [attr.data-testid]="'rq-' + i">
          <div class="flex items-start justify-between gap-2">
            <p class="font-medium text-fg">{{ i + 1 }}. {{ q.prompt }}</p>
            @if (q.correct) {
              <ui-badge tone="success">{{ q.awarded }}/{{ q.marks }}</ui-badge>
            } @else {
              <ui-badge tone="danger">0/{{ q.marks }}</ui-badge>
            }
          </div>
          <p class="mt-1 text-fg-muted">Answer given: {{ show(q, q.response) }}</p>
          @if (!q.correct) {
            <p class="text-fg-muted">Correct answer: {{ show(q, q.answer) }}</p>
          }
        </li>
      }
    </ol>
  `,
})
export class AttemptReview {
  readonly questions = input.required<AttemptQuestion[]>();
  protected show(q: AttemptQuestion, v: unknown): string {
    return describeResponse(q, v);
  }
}
