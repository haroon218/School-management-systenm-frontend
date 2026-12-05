import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import type { Attempt } from '../data-access/content.models';
import { AttemptReview } from './attempt-review';

export interface AttemptsData {
  name: string;
  load: () => Promise<Attempt[]>;
}

/** A student's attempts at a quiz, each marked question by question. */
@Component({
  selector: 'app-attempts-drawer',
  imports: [AttemptReview, DatePipe, UiButton, UiDrawerShell, UiEmptyState, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="data.name" description="Attempts, marked automatically.">
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn't load attempts" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (attempts() === null) {
        <ui-skeleton class="h-32" />
      } @else if (!attempts()!.length) {
        <ui-empty-state
          icon="clipboard"
          title="No attempts yet"
          description="Nothing has been taken."
        />
      } @else {
        @for (a of attempts(); track a.id) {
          <section class="mb-5">
            <h3 class="mb-2 text-sm font-medium text-fg">
              Attempt {{ a.attempt_no }} ·
              @if (a.submitted_at) {
                {{ a.score }}/{{ a.total_marks }} · {{ a.submitted_at | date: 'd MMM, h:mm a' }}
              } @else {
                in progress
              }
            </h3>
            @if (a.questions?.length) {
              <app-attempt-review [questions]="a.questions!" />
            }
          </section>
        }
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Close</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AttemptsDrawer {
  protected readonly data = inject<AttemptsData>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
  protected readonly attempts = signal<Attempt[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    this.attempts.set(null);
    try {
      this.attempts.set(await this.data.load());
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
