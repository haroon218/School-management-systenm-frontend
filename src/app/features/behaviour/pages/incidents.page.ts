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
import { AuthService } from '../../../core/auth/auth.service';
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
import { ToastService } from '../../../shared/ui/toast/toast';
import { BehaviourNav } from '../components/behaviour-nav';
import { IncidentDrawer, type IncidentFormData } from '../components/incident.drawer';
import { BehaviourApi } from '../data-access/behaviour.api';
import {
  CATEGORIES,
  SEVERITIES,
  bError,
  label,
  severityTone,
  type Incident,
} from '../data-access/behaviour.models';
import { MANAGE, REPORT, VIEW } from '../data-access/behaviour.perms';

/** `/behaviour/incidents` — the discipline register (reporters see their own reports). */
@Component({
  selector: 'app-incidents-page',
  imports: [
    BehaviourNav,
    DatePipe,
    FormsModule,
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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Incidents"
      [description]="
        canView
          ? 'Discipline incidents, what was done and whether the family knows.'
          : 'Incidents you have reported.'
      "
      [breadcrumbs]="[{ label: 'Behaviour', link: '/behaviour' }, { label: 'Incidents' }]"
    >
      <button uiButton icon="plus" *hasPermission="reportPerm" (click)="report()">
        Report incident
      </button>
    </ui-page-header>
    <app-behaviour-nav />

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
          aria-label="Search incidents"
          placeholder="Student or what happened"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="in-status">Status</label>
      <select
        uiSelect
        id="in-status"
        class="w-36"
        [ngModel]="status()"
        (ngModelChange)="status.set($event)"
      >
        <option value="">Any status</option>
        <option value="open">Open</option>
        <option value="resolved">Resolved</option>
      </select>
      <label class="sr-only" for="in-sev">Severity</label>
      <select
        uiSelect
        id="in-sev"
        class="w-36"
        [ngModel]="severity()"
        (ngModelChange)="severity.set($event)"
      >
        <option value="">Any severity</option>
        @for (s of severities; track s[0]) {
          <option [value]="s[0]">{{ s[1] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load incidents" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="scale"
          title="No incidents"
          [description]="
            q() || status() || severity()
              ? 'Nothing matches your filters.'
              : 'Incidents appear here once they are reported.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">When</th>
                <th class="px-4 py-2.5 font-medium">Student</th>
                <th class="px-4 py-2.5 font-medium">What happened</th>
                <th class="px-4 py-2.5 font-medium">Severity</th>
                <th class="px-4 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (i of items(); track i.id) {
                <tr [attr.data-testid]="'incident-' + i.student_name">
                  <td class="px-4 py-3 whitespace-nowrap tabular-nums">
                    {{ i.occurred_at | date: 'd MMM, h:mm a' }}
                  </td>
                  <td class="px-4 py-3">
                    <a
                      class="font-medium text-fg hover:underline"
                      [routerLink]="['/behaviour/incidents', i.id]"
                      >{{ i.student_name }}</a
                    >
                    <div class="text-xs text-fg-muted">{{ i.class_name }}</div>
                  </td>
                  <td class="max-w-80 px-4 py-3">
                    <div class="font-medium text-fg">{{ cat(i.category) }}</div>
                    <div class="truncate text-fg-muted">{{ i.description }}</div>
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="tone(i.severity)">{{ sev(i.severity) }}</ui-badge>
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="i.status === 'open' ? 'warning' : 'success'">
                      {{ i.status === 'open' ? 'Open' : 'Resolved' }}
                    </ui-badge>
                    @if (i.guardian_notified_at) {
                      <div class="mt-1 text-xs text-fg-muted">Family told</div>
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
export class IncidentsPage implements OnDestroy {
  private readonly api = inject(BehaviourApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly reportPerm = REPORT;
  protected readonly canView = this.auth.canAny(VIEW);
  protected readonly severities = SEVERITIES;
  protected readonly q = signal('');
  protected readonly status = signal('');
  protected readonly severity = signal('');
  protected readonly items = signal<Incident[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tone = severityTone;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.q();
      this.status();
      this.severity();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected cat(c: string): string {
    return label(CATEGORIES, c);
  }

  protected sev(s: string): string {
    return label(SEVERITIES, s);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(
        await firstValueFrom(
          this.api.incidents({ status: this.status(), severity: this.severity(), q: this.q() }),
        ),
      );
    } catch (e) {
      this.error.set(bError(e));
    }
  }

  protected report(): void {
    this.drawer
      .open<Incident, IncidentFormData>(IncidentDrawer, {
        canNotify: this.auth.canAny(MANAGE),
        save: (input) => firstValueFrom(this.api.report(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Incident reported', saved.student_name);
        void this.router.navigate(['/behaviour/incidents', saved.id]);
      });
  }
}
