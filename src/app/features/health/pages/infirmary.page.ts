import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStatCard } from '../../../shared/ui/stat-card/stat-card';
import { ToastService } from '../../../shared/ui/toast/toast';
import { HealthNav } from '../components/health-nav';
import { VisitDrawer, type VisitFormData } from '../components/visit.drawer';
import { HealthApi } from '../data-access/health.api';
import {
  OUTCOMES,
  hError,
  isFever,
  outcomeLabel,
  outcomeTone,
  temperature,
  type Visit,
} from '../data-access/health.models';
import { RECORD, VIEW } from '../data-access/health.perms';

/** `/health/infirmary` — the day's sick-bay log. */
@Component({
  selector: 'app-infirmary-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    HealthNav,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiDatePicker,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Infirmary"
      description="Who came to the sick bay, what was done and where they went next."
      [breadcrumbs]="[{ label: 'Health', link: '/health' }, { label: 'Infirmary' }]"
    >
      <button uiButton icon="plus" *hasPermission="recordPerm" (click)="open()">
        Record visit
      </button>
    </ui-page-header>
    <app-health-nav />

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="sr-only" for="inf-date">Day</label>
      <ui-date-picker
        class="w-40"
        id="inf-date"
        [max]="today"
        [ngModel]="day()"
        (ngModelChange)="day.set($event)"
      />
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
          aria-label="Search visits"
          placeholder="Student or complaint"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="inf-outcome">Outcome</label>
      <select
        uiSelect
        id="inf-outcome"
        class="w-44"
        [ngModel]="outcome()"
        (ngModelChange)="outcome.set($event)"
      >
        <option value="">Any outcome</option>
        @for (o of outcomes; track o[0]) {
          <option [value]="o[0]">{{ o[1] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load visits" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        @for (i of [1, 2, 3, 4]; track i) {
          <ui-skeleton class="h-24" />
        }
      </div>
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else {
      <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ui-stat-card label="Visits" icon="heart-pulse" [value]="stats().total" />
        <ui-stat-card
          label="Back to class"
          icon="circle-check"
          tone="success"
          [value]="stats().back"
        />
        <ui-stat-card label="Sent home" icon="home" tone="warning" [value]="stats().home" />
        <ui-stat-card label="Fever (38 °C+)" icon="warning" tone="danger" [value]="stats().fever" />
      </div>
      @if (!items()!.length) {
        <ui-card>
          <ui-empty-state
            icon="heart-pulse"
            title="No visits"
            [description]="
              q() || outcome() ? 'Nothing matches your filters.' : 'Nobody came to the sick bay.'
            "
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th class="px-4 py-2.5 font-medium">Time</th>
                  <th class="px-4 py-2.5 font-medium">Student</th>
                  <th class="px-4 py-2.5 font-medium">Complaint</th>
                  <th class="px-4 py-2.5 font-medium">Temp.</th>
                  <th class="px-4 py-2.5 font-medium">Treatment</th>
                  <th class="px-4 py-2.5 font-medium">Outcome</th>
                  <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border">
                @for (v of items(); track v.id) {
                  <tr [attr.data-testid]="'visit-' + v.student_name">
                    <td class="px-4 py-3 whitespace-nowrap tabular-nums">
                      {{ v.visited_at | date: 'h:mm a' }}
                    </td>
                    <td class="px-4 py-3">
                      <div class="flex items-center gap-1.5 font-medium text-fg">
                        @if (canView) {
                          <a
                            class="hover:underline"
                            [routerLink]="['/health/students', v.student_id]"
                            >{{ v.student_name }}</a
                          >
                        } @else {
                          {{ v.student_name }}
                        }
                        @if (v.has_alert) {
                          <ui-icon
                            name="warning"
                            [size]="14"
                            class="text-danger"
                            aria-label="Has allergies or conditions"
                          />
                        }
                      </div>
                      <div class="text-xs text-fg-muted tabular-nums">{{ v.admission_no }}</div>
                    </td>
                    <td class="max-w-64 px-4 py-3">{{ v.complaint }}</td>
                    <td
                      class="px-4 py-3 whitespace-nowrap tabular-nums"
                      [class.text-danger]="fever(v.temperature_dc)"
                    >
                      {{ temp(v.temperature_dc) || '—' }}
                    </td>
                    <td class="max-w-64 px-4 py-3 text-fg-muted">
                      {{ v.treatment || '—' }}
                      @if (v.medication_given) {
                        <div class="text-xs">Medication: {{ v.medication_given }}</div>
                      }
                    </td>
                    <td class="px-4 py-3">
                      <ui-badge [tone]="tone(v.outcome)">{{ label(v.outcome) }}</ui-badge>
                      @if (v.guardian_informed) {
                        <div class="mt-1 text-xs text-fg-muted">Guardian informed</div>
                      }
                    </td>
                    <td class="px-4 py-3">
                      <div class="flex justify-end gap-1" *hasPermission="recordPerm">
                        <button
                          uiButton
                          variant="ghost"
                          size="sm"
                          icon="pencil"
                          [attr.aria-label]="'Edit visit by ' + v.student_name"
                          (click)="open(v)"
                        ></button>
                        <button
                          uiButton
                          variant="ghost"
                          size="sm"
                          icon="trash"
                          [attr.aria-label]="'Delete visit by ' + v.student_name"
                          (click)="remove(v)"
                        ></button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </ui-card>
      }
    }
  `,
})
export class InfirmaryPage implements OnDestroy {
  private readonly api = inject(HealthApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly recordPerm = RECORD;
  protected readonly canView = inject(AuthService).canAny(VIEW);
  protected readonly outcomes = OUTCOMES;
  protected readonly today = todayIso();
  protected readonly day = signal<string | null>(todayIso());
  protected readonly q = signal('');
  protected readonly outcome = signal('');
  protected readonly items = signal<Visit[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly label = outcomeLabel;
  protected readonly tone = outcomeTone;
  protected readonly temp = temperature;
  protected readonly fever = isFever;
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly stats = computed(() => {
    const list = this.items() ?? [];
    return {
      total: list.length,
      back: list.filter((v) => v.outcome === 'returned_to_class').length,
      home: list.filter((v) => v.outcome === 'sent_home').length,
      fever: list.filter((v) => isFever(v.temperature_dc)).length,
    };
  });

  constructor() {
    effect(() => {
      this.day();
      this.q();
      this.outcome();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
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
          this.api.visits({ date: this.day(), outcome: this.outcome(), q: this.q() }),
        ),
      );
    } catch (e) {
      this.error.set(hError(e));
    }
  }

  protected open(v?: Visit): void {
    this.drawer
      .open<Visit, VisitFormData>(VisitDrawer, {
        visit: v,
        save: (input) =>
          firstValueFrom(v ? this.api.updateVisit(v.id, input) : this.api.recordVisit(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(v ? 'Saved' : 'Visit recorded', saved.student_name);
        if (!v) this.day.set(todayIso());
        void this.load();
      });
  }

  protected async remove(v: Visit): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${v.student_name}'s visit?`,
      message: 'Use this for entries made by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteVisit(v.id));
      this.toast.success('Visit deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', hError(e));
    }
  }
}
