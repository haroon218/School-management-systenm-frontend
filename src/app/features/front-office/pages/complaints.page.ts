import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStatCard } from '../../../shared/ui/stat-card/stat-card';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ComplaintDrawer, type ComplaintFormData } from '../components/complaint.drawer';
import { FrontOfficeNav } from '../components/front-office-nav';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  PRIORITIES,
  foError,
  label,
  priorityTone,
  statusTone,
  type Complaint,
  type ComplaintSummary,
} from '../data-access/front-office.models';
import { LOG_COMPLAINT } from '../data-access/front-office.perms';

/** `/front-office/complaints` — the complaint register: open work first, then by priority. */
@Component({
  selector: 'app-complaints-page',
  imports: [
    DatePipe,
    FormsModule,
    FrontOfficeNav,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStatCard,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Complaints"
      description="Grievances from parents, students and visitors, and where each one stands."
      [breadcrumbs]="[{ label: 'Front office', link: '/front-office' }, { label: 'Complaints' }]"
    >
      <button uiButton icon="plus" *hasPermission="logPerm" (click)="log()">Log complaint</button>
    </ui-page-header>
    <app-front-office-nav />

    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <ui-stat-card
        label="Open"
        icon="inbox"
        tone="warning"
        [loading]="!summary()"
        [value]="summary()?.open ?? '—'"
      />
      <ui-stat-card
        label="In progress"
        icon="clock"
        tone="info"
        [loading]="!summary()"
        [value]="summary()?.in_progress ?? '—'"
      />
      <ui-stat-card
        label="High or urgent"
        icon="warning"
        tone="danger"
        [loading]="!summary()"
        [value]="summary()?.high_priority ?? '—'"
        [hint]="summary() ? summary()!.unassigned + ' not assigned' : undefined"
      />
      <ui-stat-card
        label="Resolved in 30 days"
        icon="circle-check"
        tone="success"
        [loading]="!summary()"
        [value]="summary()?.resolved_last_30_days ?? '—'"
      />
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div class="relative min-w-56 flex-1">
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
        />
        <input
          uiInput
          class="pl-9!"
          type="search"
          aria-label="Search complaints"
          placeholder="Subject, number, who raised it or student"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="cm-filter-status">Status</label>
      <select
        uiSelect
        id="cm-filter-status"
        class="w-40"
        [ngModel]="status()"
        (ngModelChange)="status.set($event)"
      >
        <option value="active">Open and in progress</option>
        <option value="">All</option>
        @for (s of statuses; track s[0]) {
          <option [value]="s[0]">{{ s[1] }}</option>
        }
      </select>
      <label class="sr-only" for="cm-filter-cat">Category</label>
      <select
        uiSelect
        id="cm-filter-cat"
        class="w-40"
        [ngModel]="category()"
        (ngModelChange)="category.set($event)"
      >
        <option value="">Any category</option>
        @for (c of categories; track c[0]) {
          <option [value]="c[0]">{{ c[1] }}</option>
        }
      </select>
      <ui-switch [checked]="mine()" (checkedChange)="mine.set($event)">Assigned to me</ui-switch>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load complaints" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="circle-check"
          [title]="status() === 'active' && !q() ? 'Nothing open' : 'No complaints'"
          [description]="q() ? 'Nothing matches your search.' : 'Complaints you log show up here.'"
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Complaint</th>
                <th class="px-4 py-2.5 font-medium">Raised by</th>
                <th class="px-4 py-2.5 font-medium">Category</th>
                <th class="px-4 py-2.5 font-medium">Priority</th>
                <th class="px-4 py-2.5 font-medium">Status</th>
                <th class="px-4 py-2.5 font-medium">Assigned</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (c of items(); track c.id) {
                <tr [attr.data-testid]="'complaint-' + c.complaint_no">
                  <td class="px-4 py-3">
                    <a
                      class="font-medium text-fg hover:text-primary-700"
                      [routerLink]="['/front-office/complaints', c.id]"
                      >{{ c.subject }}</a
                    >
                    <div class="text-xs text-fg-muted tabular-nums">
                      {{ c.complaint_no }} · {{ c.created_at | date: 'd MMM' }}
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    <div>{{ c.raised_by_name }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ c.from_portal ? 'Parent portal' : ''
                      }}{{ c.from_portal && c.student_name ? ' · ' : '' }}{{ c.student_name }}
                    </div>
                  </td>
                  <td class="px-4 py-3">{{ cat(c.category) }}</td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="pTone(c.priority)">{{ pri(c.priority) }}</ui-badge>
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="sTone(c.status)">{{ stat(c.status) }}</ui-badge>
                  </td>
                  <td class="px-4 py-3">
                    {{ c.assigned_name || '—' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class ComplaintsPage implements OnDestroy {
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly logPerm = LOG_COMPLAINT;
  protected readonly statuses = COMPLAINT_STATUSES;
  protected readonly categories = COMPLAINT_CATEGORIES;
  protected readonly status = signal('active');
  protected readonly category = signal('');
  protected readonly q = signal('');
  protected readonly mine = signal(false);
  protected readonly items = signal<Complaint[] | null>(null);
  protected readonly summary = signal<ComplaintSummary | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sTone = statusTone;
  protected readonly pTone = priorityTone;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.status();
      this.category();
      this.q();
      this.mine();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected cat(v: string): string {
    return label(COMPLAINT_CATEGORIES, v);
  }
  protected pri(v: string): string {
    return label(PRIORITIES, v);
  }
  protected stat(v: string): string {
    return label(COMPLAINT_STATUSES, v);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    void firstValueFrom(this.api.complaintSummary())
      .then((s) => this.summary.set(s))
      .catch(() => undefined);
    try {
      this.items.set(
        await firstValueFrom(
          this.api.complaints({
            status: this.status(),
            category: this.category(),
            q: this.q(),
            mine: this.mine(),
          }),
        ),
      );
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected log(): void {
    this.drawer
      .open<Complaint, ComplaintFormData>(ComplaintDrawer, {
        save: (input) => firstValueFrom(this.api.logComplaint(input)),
      })
      .closed.subscribe((c) => {
        if (!c) return;
        this.toast.success(`Complaint ${c.complaint_no} logged`, c.subject);
        void this.router.navigate(['/front-office/complaints', c.id]);
      });
  }
}
