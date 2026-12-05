import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { FoToolbar } from '../components/fo-toolbar';
import { FrontOfficeNav } from '../components/front-office-nav';
import { GatePassDrawer, type GatePassFormData } from '../components/gate-pass.drawer';
import { FrontOfficeApi } from '../data-access/front-office.api';
import { foError, type GatePass } from '../data-access/front-office.models';
import { ISSUE } from '../data-access/front-office.perms';

/** `/front-office/gate-passes` — students who left early, who took them, and whether they came back. */
@Component({
  selector: 'app-gate-passes-page',
  imports: [
    DatePipe,
    FoToolbar,
    FrontOfficeNav,
    HasPermissionDirective,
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
      title="Gate passes"
      description="Students leaving early go only with someone on their pick-up list."
      [breadcrumbs]="[{ label: 'Front office', link: '/front-office' }, { label: 'Gate passes' }]"
    >
      <button uiButton icon="key" *hasPermission="issuePerm" (click)="issue()">Issue pass</button>
    </ui-page-header>
    <app-front-office-nav />

    <app-fo-toolbar
      searchLabel="Search gate passes"
      placeholder="Student, admission no., collector or pass no."
      [(date)]="day"
      [(q)]="q"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load gate passes" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="key"
          title="No gate passes"
          [description]="q() ? 'Nothing matches your search.' : 'Nobody left early on this day.'"
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Pass</th>
                <th class="px-4 py-2.5 font-medium">Student</th>
                <th class="px-4 py-2.5 font-medium">Collected by</th>
                <th class="px-4 py-2.5 font-medium">Reason</th>
                <th class="px-4 py-2.5 font-medium">Out</th>
                <th class="px-4 py-2.5 font-medium">Back</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (p of items(); track p.id) {
                <tr [attr.data-testid]="'pass-' + p.student_name">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg tabular-nums">{{ p.pass_no }}</div>
                    <div class="text-xs text-fg-muted">by {{ p.issued_by_name }}</div>
                  </td>
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">{{ p.student_name }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ p.admission_no }} · {{ p.class_name }}
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    <div>
                      {{ p.picked_by_name }}
                      <span class="text-xs text-fg-muted">{{ p.picked_by_relation }}</span>
                    </div>
                    @if (!p.authorised) {
                      <ui-badge tone="warning" [attr.title]="p.override_reason">Override</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-3">{{ p.reason }}</td>
                  <td class="px-4 py-3 tabular-nums">{{ p.out_at | date: 'h:mm a' }}</td>
                  <td class="px-4 py-3">
                    @if (p.returned_at) {
                      <span class="tabular-nums">{{ p.returned_at | date: 'h:mm a' }}</span>
                    } @else {
                      <div class="flex items-center gap-2">
                        <ui-badge tone="info">Out</ui-badge>
                        <button
                          uiButton
                          variant="outline"
                          size="sm"
                          *hasPermission="issuePerm"
                          (click)="returned(p)"
                        >
                          Mark back
                        </button>
                      </div>
                    }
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
export class GatePassesPage {
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly issuePerm = ISSUE;
  protected readonly day = signal<string | null>(todayIso());
  protected readonly q = signal('');
  protected readonly items = signal<GatePass[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.day();
      this.q();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.gatePasses({ date: this.day(), q: this.q() })));
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected issue(): void {
    this.drawer
      .open<GatePass, GatePassFormData>(GatePassDrawer, {
        save: (input) => firstValueFrom(this.api.issueGatePass(input)),
      })
      .closed.subscribe((p) => {
        if (!p) return;
        this.toast.success(`Gate pass ${p.pass_no}`, `${p.student_name} with ${p.picked_by_name}`);
        this.day.set(todayIso());
        void this.load();
      });
  }

  protected async returned(p: GatePass): Promise<void> {
    try {
      await firstValueFrom(this.api.returned(p.id));
      this.toast.success('Back in school', p.student_name);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t mark them back', foError(e));
    }
  }
}
