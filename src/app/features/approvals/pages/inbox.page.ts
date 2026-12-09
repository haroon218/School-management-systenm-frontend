import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  ApprovalsApi,
  approversText,
  stepText,
  waitedText,
  type ApprovalRequest,
  type Inbox,
} from '../../../shared/approvals';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  type TabItem,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
} from '../../../shared/ui';
import { DecideDrawer, type DecideData } from '../components/decide.drawer';
import { MANAGE } from '../approvals.perms';

/** `/approvals` — what waits for the signed-in user to decide, and their own requests in progress. */
@Component({
  selector: 'app-approvals-inbox-page',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Approvals"
      description="Leave, concessions, payroll, purchase orders, bills and vouchers that go through your school's approval steps."
    >
      <a uiButton variant="outline" icon="users" routerLink="/approvals/delegations">Delegate</a>
      <a
        *hasPermission="manage"
        uiButton
        variant="outline"
        icon="settings"
        routerLink="/approvals/workflows"
        >Workflows</a
      >
    </ui-page-header>

    <ui-tabs class="mb-4" [tabs]="tabs()" [(active)]="tab" />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load approvals" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!inbox()) {
      <div class="flex flex-col gap-3" aria-busy="true">
        @for (i of [1, 2, 3]; track i) {
          <ui-skeleton class="h-24 w-full rounded-lg" />
        }
      </div>
    } @else if (!list().length) {
      <ui-card>
        @if (tab() === 'waiting') {
          <ui-empty-state
            icon="circle-check"
            title="Nothing waiting for you"
            description="Requests appear here when a workflow step needs your approval, or a colleague delegated theirs to you."
          />
        } @else {
          <ui-empty-state
            icon="inbox"
            title="No requests in progress"
            description="When something you send goes through an approval workflow, you can follow it here."
          />
        }
      </ui-card>
    } @else {
      <ul
        class="flex flex-col gap-3"
        [attr.aria-label]="tab() === 'waiting' ? 'Waiting for you' : 'Your requests'"
      >
        @for (r of list(); track r.id) {
          <li>
            <ui-card>
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                    <ui-badge tone="neutral">{{ r.type_label }}</ui-badge>
                    <span>{{ stepText(r) }} · {{ r.steps[r.current_step]?.label }}</span>
                    @if (r.escalated) {
                      <ui-badge tone="warning" dot>Overdue</ui-badge>
                    }
                    @if (r.act_via === 'delegate') {
                      <ui-badge tone="info">Delegated to you</ui-badge>
                    }
                  </p>
                  <h2 class="mt-1.5 truncate text-sm font-semibold text-fg">{{ r.title }}</h2>
                  <p class="mt-0.5 text-sm text-fg-muted">
                    @if (r.amount_minor !== null) {
                      <span class="tabular-nums text-fg">{{ r.amount_minor | money }}</span> ·
                    }
                    @if (tab() === 'waiting') {
                      From {{ r.requester_name || 'the school' }}
                    } @else {
                      With {{ who(r.steps[r.current_step]?.approvers ?? []) }}
                    }
                    · {{ waited(r.waiting_since) }}
                  </p>
                </div>
                <div class="flex shrink-0 gap-1">
                  <button uiButton size="sm" variant="ghost" (click)="open(r, null)">
                    Details
                  </button>
                  @if (r.can_act) {
                    <button
                      uiButton
                      size="sm"
                      variant="ghost"
                      [attr.aria-label]="'Reject ' + r.title"
                      (click)="open(r, false)"
                    >
                      Reject
                    </button>
                    <button
                      uiButton
                      size="sm"
                      icon="check"
                      [attr.aria-label]="'Approve ' + r.title"
                      (click)="open(r, true)"
                    >
                      Approve
                    </button>
                  }
                </div>
              </div>
            </ui-card>
          </li>
        }
      </ul>
    }
    <p class="mt-6 text-sm text-fg-muted">
      Looking for something decided?
      <a
        routerLink="/approvals/requests"
        class="font-medium text-primary-700 hover:underline dark:text-primary-300"
        >See all requests</a
      >
    </p>
  `,
})
export class ApprovalsInboxPage {
  private readonly api = inject(ApprovalsApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);

  protected readonly manage = MANAGE;
  protected readonly stepText = stepText;
  protected readonly who = approversText;
  protected readonly inbox = signal<Inbox | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tab = signal<string>('waiting');
  protected readonly tabs = computed<TabItem[]>(() => [
    { id: 'waiting', label: 'Waiting for me', count: this.inbox()?.waiting.length },
    { id: 'mine', label: 'My requests', count: this.inbox()?.mine.length },
  ]);
  protected readonly list = computed(() => {
    const i = this.inbox();
    return i ? (this.tab() === 'waiting' ? i.waiting : i.mine) : [];
  });

  constructor() {
    void this.load();
  }

  protected waited(since: string): string {
    return waitedText(since);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.inbox.set(null);
    try {
      this.inbox.set(await firstValueFrom(this.api.inbox()));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected open(r: ApprovalRequest, approve: boolean | null): void {
    this.drawer
      .open<boolean, DecideData, DecideDrawer>(
        DecideDrawer,
        {
          request: r,
          approve,
          decide: async (note) => {
            const after = await firstValueFrom(this.api.act(r.id, !!approve, note));
            this.toastFor(after, !!approve);
          },
        },
        '32rem',
      )
      .closed.subscribe((done) => done && void this.load());
  }

  private toastFor(r: ApprovalRequest, approve: boolean): void {
    if (!approve)
      this.toast.success('Rejected', `${r.requester_name || 'The requester'} is told why.`);
    else if (r.status === 'approved') this.toast.success('Approved', r.title);
    else this.toast.success('Step approved', `Now with ${r.steps[r.current_step]?.label}.`);
  }
}
