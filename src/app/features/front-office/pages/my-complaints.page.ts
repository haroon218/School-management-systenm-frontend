import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { RaiseDrawer, type RaiseData } from '../components/raise.drawer';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  foError,
  label,
  statusTone,
  type Child,
  type Complaint,
} from '../data-access/front-office.models';

/** `/front-office/my` — a family's own complaints, and raising a new one. */
@Component({
  selector: 'app-my-complaints-page',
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
      title="Complaints"
      description="Raise a concern with the school and follow the reply."
    >
      @if (children()?.length) {
        <button uiButton icon="plus" (click)="raise()">Raise a complaint</button>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load your complaints"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null || children() === null) {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    } @else if (!children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school to link your account to your child’s record."
        />
      </ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="message-square"
          title="No complaints"
          description="If something concerns your child, raise it here and the school will reply."
        >
          <button uiButton icon="plus" (click)="raise()">Raise a complaint</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (c of items(); track c.id) {
            <li>
              <a
                class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                [routerLink]="['/front-office/my', c.id]"
                [attr.data-testid]="'my-' + c.subject"
              >
                <div class="min-w-0">
                  <p class="font-medium text-fg">{{ c.subject }}</p>
                  <p class="text-xs text-fg-muted">
                    {{ c.complaint_no }} · {{ cat(c.category)
                    }}{{ c.student_name ? ' · ' + c.student_name : '' }} ·
                    {{ c.created_at | date: 'd MMM y' }}
                  </p>
                </div>
                <ui-badge [tone]="tone(c.status)">{{ stat(c.status) }}</ui-badge>
              </a>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class MyComplaintsPage {
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly items = signal<Complaint[] | null>(null);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tone = statusTone;

  constructor() {
    void this.load();
  }

  protected cat(v: string): string {
    return label(COMPLAINT_CATEGORIES, v);
  }
  protected stat(v: string): string {
    return label(COMPLAINT_STATUSES, v);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      const [children, items] = await Promise.all([
        firstValueFrom(this.api.myChildren()),
        firstValueFrom(this.api.myComplaints()),
      ]);
      this.children.set(children);
      this.items.set(items);
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected raise(): void {
    this.drawer
      .open<Complaint, RaiseData>(RaiseDrawer, {
        children: this.children() ?? [],
        save: (input) => firstValueFrom(this.api.raiseComplaint(input)),
      })
      .closed.subscribe((c) => {
        if (!c) return;
        this.toast.success('Complaint sent', `Your reference is ${c.complaint_no}`);
        void this.router.navigate(['/front-office/my', c.id]);
      });
  }
}
