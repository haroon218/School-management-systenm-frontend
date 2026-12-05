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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { HealthNav } from '../components/health-nav';
import { HealthApi } from '../data-access/health.api';
import { hError, type AlertRow, type ClassOption } from '../data-access/health.models';
import { VIEW } from '../data-access/health.perms';

/** `/health/alerts` — every student with an allergy or condition, for trips, canteen and sport. */
@Component({
  selector: 'app-alerts-page',
  imports: [
    FormsModule,
    HealthNav,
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
      title="Allergies & conditions"
      description="Students staff must know about before trips, meals and sport."
      [breadcrumbs]="[{ label: 'Health', link: '/health' }, { label: 'Allergies & conditions' }]"
    >
      <button uiButton variant="outline" icon="printer" (click)="print()">Print</button>
    </ui-page-header>
    <app-health-nav />

    <div class="mb-4 flex flex-wrap items-center gap-2 print:hidden">
      <label class="sr-only" for="al-class">Class</label>
      <select
        uiSelect
        id="al-class"
        class="w-44"
        [ngModel]="classId()"
        (ngModelChange)="classId.set($event)"
      >
        <option value="">All classes</option>
        @for (c of classes(); track c.id) {
          <option [value]="c.id">{{ c.name }}</option>
        }
      </select>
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
          aria-label="Search students or allergies"
          placeholder="Student, allergy or condition"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the list" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (rows() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!rows()!.length) {
      <ui-card>
        <ui-empty-state
          icon="shield"
          title="No alerts"
          [description]="
            q() || classId()
              ? 'Nothing matches your filters.'
              : 'No student has an allergy or condition on record.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Student</th>
                <th class="px-4 py-2.5 font-medium">Class</th>
                <th class="px-4 py-2.5 font-medium">Allergies</th>
                <th class="px-4 py-2.5 font-medium">Conditions</th>
                <th class="px-4 py-2.5 font-medium">Medication</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (r of rows(); track r.student_id) {
                <tr [attr.data-testid]="'alert-' + r.name">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">
                      @if (canView) {
                        <a
                          class="hover:underline"
                          [routerLink]="['/health/students', r.student_id]"
                          >{{ r.name }}</a
                        >
                      } @else {
                        {{ r.name }}
                      }
                    </div>
                    <div class="text-xs text-fg-muted tabular-nums">{{ r.admission_no }}</div>
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap">
                    {{ r.class_name }} {{ r.section_name }}
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex flex-wrap gap-1">
                      @for (a of r.allergies; track a) {
                        <ui-badge tone="danger">{{ a }}</ui-badge>
                      } @empty {
                        <span class="text-fg-muted">—</span>
                      }
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex flex-wrap gap-1">
                      @for (c of r.conditions; track c) {
                        <ui-badge tone="warning">{{ c }}</ui-badge>
                      } @empty {
                        <span class="text-fg-muted">—</span>
                      }
                    </div>
                  </td>
                  <td class="max-w-64 px-4 py-3 text-fg-muted">{{ r.medications || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class AlertsPage implements OnDestroy {
  private readonly api = inject(HealthApi);
  protected readonly canView = inject(AuthService).canAny(VIEW);
  protected readonly classes = signal<ClassOption[]>([]);
  protected readonly classId = signal('');
  protected readonly q = signal('');
  protected readonly rows = signal<AlertRow[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.api.classes().subscribe({ next: (c) => this.classes.set(c ?? []), error: () => {} });
    effect(() => {
      this.classId();
      this.q();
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

  protected print(): void {
    window.print();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.rows.set(null);
    try {
      this.rows.set(await firstValueFrom(this.api.alerts(this.classId(), this.q())));
    } catch (e) {
      this.error.set(hError(e));
    }
  }
}
