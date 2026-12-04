import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiChart,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { AdmissionsNav } from '../components/admissions-nav';
import { AdmissionsApi } from '../data-access/admissions.api';
import { funnel, type Seat, type Summary } from '../data-access/admissions.models';

/** `/admissions/seats` — the admissions funnel and seats left per class for the year. */
@Component({
  selector: 'app-seats-page',
  imports: [
    AdmissionsNav,
    UiBadge,
    UiButton,
    UiCard,
    UiChart,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Admissions"
      description="How enquiries convert and where seats are left."
    />
    <app-admissions-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load seats" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!seats() || !summary()) {
      <div class="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <ui-card><ui-skeleton class="h-60 w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-60 w-full" /></ui-card>
      </div>
    } @else {
      <div class="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <ui-card>
          <h2 class="text-sm font-semibold text-fg">Funnel</h2>
          <p class="mb-2 text-xs text-fg-muted">This year's enquiries through to enrolment.</p>
          @if (stages()[0].value === 0 && stages()[1].value === 0) {
            <ui-empty-state
              icon="chart"
              title="Nothing yet"
              description="Enquiries and applications show up here."
            />
          } @else {
            <ui-chart [option]="chart()" [height]="200" />
            <table class="mt-2 w-full text-sm">
              <caption class="sr-only">
                Admissions funnel
              </caption>
              <tbody>
                @for (s of stages(); track s.label; let i = $index) {
                  <tr class="border-t border-border">
                    <th scope="row" class="py-1.5 text-left font-normal text-fg-muted">
                      {{ s.label }}
                    </th>
                    <td class="py-1.5 text-right font-medium text-fg tabular-nums">
                      {{ s.value }}
                    </td>
                    <td class="w-16 py-1.5 text-right text-xs text-fg-subtle tabular-nums">
                      {{ i ? rate(s.value, stages()[i - 1].value) : '' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </ui-card>

        <ui-card flush>
          <div class="px-5 pt-4 pb-2">
            <h2 class="text-sm font-semibold text-fg">Seats by class</h2>
            <p class="text-xs text-fg-muted">
              Capacity is the sum of section capacities; accepted applicants hold a seat until they
              enrol.
            </p>
          </div>
          @if (!seats()!.length) {
            <ui-empty-state
              icon="school"
              title="No classes"
              description="Add classes and sections in Academics first."
            />
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="text-left text-xs text-fg-muted">
                  <tr class="border-b border-border">
                    <th scope="col" class="px-5 py-2 font-medium">Class</th>
                    <th scope="col" class="px-3 py-2 font-medium">Filled</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">Enrolled</th>
                    <th scope="col" class="px-3 py-2 text-right font-medium">Offers</th>
                    <th scope="col" class="hidden px-3 py-2 text-right font-medium sm:table-cell">
                      In progress
                    </th>
                    <th scope="col" class="px-5 py-2 text-right font-medium">Seats left</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of seats(); track s.class_id) {
                    @let pct = filled(s);
                    <tr class="border-b border-border last:border-0">
                      <th scope="row" class="px-5 py-2.5 text-left font-medium text-fg">
                        {{ s.class_name }}
                      </th>
                      <td class="w-40 px-3 py-2.5">
                        @if (s.capacity != null) {
                          <div
                            class="h-1.5 overflow-hidden rounded-full bg-surface-3"
                            role="progressbar"
                            [attr.aria-valuenow]="pct"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            [attr.aria-label]="s.class_name + ' ' + pct + '% filled'"
                          >
                            <div
                              class="h-full rounded-full"
                              [class]="
                                pct >= 100
                                  ? 'bg-danger'
                                  : pct >= 90
                                    ? 'bg-warning'
                                    : 'bg-primary-600'
                              "
                              [style.width.%]="pct"
                            ></div>
                          </div>
                          <span class="mt-1 block text-[11px] text-fg-subtle tabular-nums"
                            >{{ pct }}% of {{ s.capacity }}</span
                          >
                        } @else {
                          <span class="text-xs text-fg-subtle">No limit set</span>
                        }
                      </td>
                      <td class="px-3 py-2.5 text-right tabular-nums">{{ s.enrolled }}</td>
                      <td class="px-3 py-2.5 text-right tabular-nums">{{ s.accepted }}</td>
                      <td class="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">
                        {{ s.pending }}
                      </td>
                      <td class="px-5 py-2.5 text-right">
                        @if (s.available == null) {
                          <span class="text-fg-muted">Unlimited</span>
                        } @else if (s.available === 0) {
                          <ui-badge tone="danger">Full</ui-badge>
                        } @else {
                          <span class="font-medium text-fg tabular-nums">{{ s.available }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </ui-card>
      </div>
    }
  `,
})
export class SeatsPage {
  private readonly api = inject(AdmissionsApi);
  private readonly ctx = inject(TenantContext);
  protected readonly seats = signal<Seat[] | null>(null);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly stages = computed(() => (this.summary() ? funnel(this.summary()!) : []));
  protected readonly chart = computed(() => {
    const st = this.stages();
    return {
      tooltip: { trigger: 'item' },
      grid: { left: 8, right: 32, top: 4, bottom: 4, containLabel: true },
      xAxis: { type: 'value', show: false },
      yAxis: {
        type: 'category',
        inverse: true,
        data: st.map((s) => s.label),
        axisTick: { show: false },
      },
      series: [
        {
          name: 'People',
          type: 'bar',
          barMaxWidth: 22,
          itemStyle: { borderRadius: [0, 4, 4, 0] },
          label: { show: true, position: 'right' },
          data: st.map((s) => s.value),
        },
      ],
    };
  });

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  protected filled(s: Seat): number {
    if (!s.capacity) return 0;
    return Math.min(100, Math.round(((s.enrolled + s.accepted) / s.capacity) * 100));
  }

  protected rate(n: number, of: number): string {
    return of ? `${Math.round((n / of) * 100)}%` : '';
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    if (!branch) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.seats.set(null);
    try {
      const [seats, summary] = await Promise.all([
        firstValueFrom(this.api.seats(branch)),
        firstValueFrom(this.api.summary(branch)),
      ]);
      if (mine !== this.seq) return;
      this.seats.set(seats);
      this.summary.set(summary);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }
}
