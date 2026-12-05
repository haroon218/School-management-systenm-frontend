import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ComplaintTrail } from '../components/complaint-trail';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  COMPLAINT_STATUSES,
  foError,
  label,
  statusTone,
  type Complaint,
} from '../data-access/front-office.models';

/** `/front-office/my/:id` — a family follows their complaint and replies (a reply reopens a resolved one). */
@Component({
  selector: 'app-my-complaint-page',
  imports: [
    ComplaintTrail,
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header
        title="Complaint"
        [breadcrumbs]="[{ label: 'Complaints', link: '/front-office/my' }, { label: 'Complaint' }]"
      />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the complaint" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (c(); as c) {
      <ui-page-header
        [title]="c.subject"
        [description]="c.complaint_no + ' · sent ' + (c.created_at | date: 'd MMM y')"
        [breadcrumbs]="[
          { label: 'Complaints', link: '/front-office/my' },
          { label: c.complaint_no },
        ]"
      />
      <ui-card class="mb-4">
        <div class="mb-3 flex items-center gap-2">
          <ui-badge [tone]="tone(c.status)" data-testid="my-status">{{ stat(c.status) }}</ui-badge>
          @if (c.student_name) {
            <span class="text-sm text-fg-muted">About {{ c.student_name }}</span>
          }
        </div>
        <p class="text-sm whitespace-pre-line text-fg">{{ c.description }}</p>
      </ui-card>
      <ui-card>
        <h2 class="mb-3 text-sm font-semibold text-fg">Replies</h2>
        <app-complaint-trail [updates]="c.updates ?? []" />
        @if (c.status === 'closed') {
          <p class="mt-5 border-t border-border pt-4 text-sm text-fg-muted">
            This complaint is closed. Raise a new one if something else comes up.
          </p>
        } @else {
          <form
            class="mt-5 flex flex-col gap-2 border-t border-border pt-4"
            (submit)="$event.preventDefault(); reply(c)"
          >
            <label class="text-sm font-medium text-fg" for="my-reply">Your reply</label>
            <textarea
              uiInput
              id="my-reply"
              name="reply"
              rows="3"
              maxlength="5000"
              [(ngModel)]="text"
            ></textarea>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs text-fg-muted">
                {{ c.status === 'resolved' ? 'Replying reopens this complaint.' : '' }}
              </span>
              <button uiButton type="submit" size="sm" [loading]="posting()">Send reply</button>
            </div>
          </form>
        }
      </ui-card>
    } @else {
      <ui-page-header
        title="Complaint"
        [breadcrumbs]="[{ label: 'Complaints', link: '/front-office/my' }, { label: '…' }]"
      />
      <ui-card><ui-skeleton class="h-48" /></ui-card>
    }
  `,
})
export class MyComplaintPage {
  readonly id = input.required<string>();
  private readonly api = inject(FrontOfficeApi);
  private readonly toast = inject(ToastService);
  protected readonly c = signal<Complaint | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly posting = signal(false);
  protected readonly tone = statusTone;
  protected text = '';

  constructor() {
    effect(() => {
      if (this.id()) void this.load();
    });
  }

  protected stat(v: string): string {
    return label(COMPLAINT_STATUSES, v);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.c.set(null);
    try {
      this.c.set(await firstValueFrom(this.api.myComplaint(this.id())));
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected async reply(c: Complaint): Promise<void> {
    if (!this.text.trim() || this.posting()) return;
    this.posting.set(true);
    try {
      this.c.set(await firstValueFrom(this.api.replyToComplaint(c.id, this.text.trim())));
      this.text = '';
      this.toast.success('Reply sent');
    } catch (e) {
      this.toast.error('Couldn’t send the reply', foError(e));
    } finally {
      this.posting.set(false);
    }
  }
}
