import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox, UiInput } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ComplaintTrail } from '../components/complaint-trail';
import { StatusDrawer, type StatusData } from '../components/status.drawer';
import { TriageDrawer, type TriageData } from '../components/triage.drawer';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  PRIORITIES,
  SOURCES,
  foError,
  label,
  nextStatuses,
  priorityTone,
  statusTone,
  type Complaint,
  type ComplaintStatus,
} from '../data-access/front-office.models';
import { WORK_COMPLAINT } from '../data-access/front-office.perms';

const ACTION: Record<ComplaintStatus, string> = {
  open: '',
  in_progress: 'Start work',
  resolved: 'Resolve',
  closed: 'Close',
};

/** `/front-office/complaints/:id` — one complaint, its trail, and the actions to move it along. */
@Component({
  selector: 'app-complaint-page',
  imports: [
    ComplaintTrail,
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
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
        [breadcrumbs]="[
          { label: 'Complaints', link: '/front-office/complaints' },
          { label: 'Complaint' },
        ]"
      />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the complaint" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (c(); as c) {
      <ui-page-header
        [title]="c.subject"
        [description]="c.complaint_no + ' · raised ' + (c.created_at | date: 'd MMM y, h:mm a')"
        [breadcrumbs]="[
          { label: 'Complaints', link: '/front-office/complaints' },
          { label: c.complaint_no },
        ]"
      >
        <div class="flex flex-wrap gap-2" *hasPermission="workPerm">
          @if (c.status !== 'closed') {
            <button uiButton variant="outline" icon="user-check" (click)="triage(c)">Assign</button>
          }
          @for (to of next(c); track to) {
            <button
              uiButton
              [variant]="to === 'resolved' ? 'primary' : 'outline'"
              (click)="move(c, to)"
            >
              {{ c.status === 'resolved' && to === 'in_progress' ? 'Reopen' : action[to] }}
            </button>
          }
        </div>
      </ui-page-header>

      <div class="grid gap-4 lg:grid-cols-3">
        <div class="flex flex-col gap-4 lg:col-span-2">
          <ui-card>
            <p class="text-sm whitespace-pre-line text-fg">{{ c.description }}</p>
            @if (c.resolution) {
              <div class="mt-4 rounded-md bg-success-soft px-3 py-2.5 text-sm text-success">
                <span class="font-medium">Resolution:</span> {{ c.resolution }}
              </div>
            }
          </ui-card>
          <ui-card>
            <h2 class="mb-3 text-sm font-semibold text-fg">History</h2>
            <app-complaint-trail [updates]="c.updates ?? []" />
            @if (c.status !== 'closed') {
              <form
                *hasPermission="workPerm"
                class="mt-5 flex flex-col gap-2 border-t border-border pt-4"
                (submit)="$event.preventDefault(); comment(c)"
              >
                <label class="text-sm font-medium text-fg" for="cm-note">Add a note</label>
                <textarea
                  uiInput
                  id="cm-note"
                  name="note"
                  rows="3"
                  maxlength="5000"
                  [(ngModel)]="note"
                ></textarea>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label class="flex items-center gap-2 text-sm text-fg">
                    <input type="checkbox" uiCheckbox name="internal" [(ngModel)]="internal" />
                    Internal (staff only)
                  </label>
                  <button uiButton type="submit" size="sm" [loading]="posting()">Add note</button>
                </div>
              </form>
            }
          </ui-card>
        </div>
        <ui-card>
          <dl class="flex flex-col gap-3 text-sm">
            <div>
              <dt class="text-xs text-fg-muted">Status</dt>
              <dd>
                <ui-badge [tone]="sTone(c.status)" data-testid="complaint-status">{{
                  lbl(statuses, c.status)
                }}</ui-badge>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-fg-muted">Priority</dt>
              <dd>
                <ui-badge [tone]="pTone(c.priority)">{{ lbl(priorities, c.priority) }}</ui-badge>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-fg-muted">Assigned to</dt>
              <dd data-testid="complaint-assignee">{{ c.assigned_name || 'Nobody yet' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-fg-muted">Category</dt>
              <dd>{{ lbl(categories, c.category) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-fg-muted">Raised by</dt>
              <dd>
                {{ c.raised_by_name }}
                <span class="text-fg-muted">· {{ lbl(sources, c.source) }}</span>
              </dd>
              @if (c.raised_by_phone) {
                <dd class="text-fg-muted tabular-nums">{{ c.raised_by_phone }}</dd>
              }
            </div>
            @if (c.student_name) {
              <div>
                <dt class="text-xs text-fg-muted">Student</dt>
                <dd>
                  {{ c.student_name }} <span class="text-fg-muted">{{ c.admission_no }}</span>
                </dd>
              </div>
            }
          </dl>
        </ui-card>
      </div>
    } @else {
      <ui-page-header
        title="Complaint"
        [breadcrumbs]="[{ label: 'Complaints', link: '/front-office/complaints' }, { label: '…' }]"
      />
      <ui-card><ui-skeleton class="h-48" /></ui-card>
    }
  `,
})
export class ComplaintPage {
  readonly id = input.required<string>();
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly workPerm = WORK_COMPLAINT;
  protected readonly action = ACTION;
  protected readonly statuses = COMPLAINT_STATUSES;
  protected readonly priorities = PRIORITIES;
  protected readonly categories = COMPLAINT_CATEGORIES;
  protected readonly sources = SOURCES;
  protected readonly sTone = statusTone;
  protected readonly pTone = priorityTone;
  protected readonly lbl = label;
  protected readonly c = signal<Complaint | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly posting = signal(false);
  protected note = '';
  protected internal = false;

  constructor() {
    effect(() => {
      if (this.id()) void this.load();
    });
  }

  protected next(c: Complaint): ComplaintStatus[] {
    return nextStatuses(c.status);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.c.set(null);
    try {
      this.c.set(await firstValueFrom(this.api.complaint(this.id())));
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected triage(c: Complaint): void {
    this.drawer
      .open<Complaint, TriageData>(TriageDrawer, {
        complaint: c,
        save: (input) => firstValueFrom(this.api.triage(c.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.c.set(saved);
        this.toast.success(
          'Saved',
          saved.assigned_name ? `Assigned to ${saved.assigned_name}` : '',
        );
      });
  }

  protected move(c: Complaint, to: ComplaintStatus): void {
    this.drawer
      .open<Complaint, StatusData>(StatusDrawer, {
        complaint: c,
        to,
        save: (note) => firstValueFrom(this.api.setStatus(c.id, to, note)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.c.set(saved);
        this.toast.success(label(COMPLAINT_STATUSES, saved.status), saved.complaint_no);
      });
  }

  protected async comment(c: Complaint): Promise<void> {
    if (!this.note.trim() || this.posting()) return;
    this.posting.set(true);
    try {
      this.c.set(await firstValueFrom(this.api.comment(c.id, this.note.trim(), this.internal)));
      this.note = '';
      this.internal = false;
      this.toast.success('Note added');
    } catch (e) {
      this.toast.error('Couldn’t add the note', foError(e));
    } finally {
      this.posting.set(false);
    }
  }
}
