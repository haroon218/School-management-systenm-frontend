import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { PayrollNav, SETUP } from '../components/payroll-nav';
import { StructureDrawer, type StructureDrawerData } from '../components/structure.drawer';
import { PayrollApi } from '../data-access/payroll.api';
import {
  percentLabel,
  type SalaryComponent,
  type SalaryStructure,
} from '../data-access/payroll.models';

/** `/payroll/structures` — salary templates: which components a salary has and their defaults. */
@Component({
  selector: 'app-payroll-structures-page',
  imports: [
    HasPermissionDirective,
    MoneyPipe,
    PayrollNav,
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
      title="Salary structures"
      description="Templates for staff salaries. Basic is entered per person; the rest follows."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Structures' }]"
    >
      <button
        *hasPermission="setup"
        uiButton
        icon="plus"
        [disabled]="!components()"
        (click)="edit(null)"
      >
        Add structure
      </button>
    </ui-page-header>
    <app-payroll-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load structures" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!structures()) {
      <div class="grid gap-4 md:grid-cols-2">
        @for (i of [1, 2]; track i) {
          <ui-card><ui-skeleton class="h-40" /></ui-card>
        }
      </div>
    } @else if (structures()!.length === 0) {
      <ui-card>
        <ui-empty-state
          icon="wallet"
          title="No salary structures"
          description="Add a structure to start giving staff salaries."
        />
      </ui-card>
    } @else {
      <div class="grid gap-4 md:grid-cols-2">
        @for (s of structures(); track s.id) {
          <ui-card>
            <div class="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 class="flex items-center gap-2 text-base font-semibold text-fg">
                  {{ s.name }}
                  @if (!s.is_active) {
                    <ui-badge tone="warning">Inactive</ui-badge>
                  }
                </h2>
                @if (s.description) {
                  <p class="mt-0.5 text-sm text-fg-muted">{{ s.description }}</p>
                }
                <p class="mt-1 text-xs text-fg-subtle">
                  {{ s.employees }} staff {{ s.employees === 1 ? 'member' : 'members' }} today
                </p>
              </div>
              <button
                *hasPermission="setup"
                uiButton
                variant="ghost"
                size="sm"
                icon="pencil"
                [attr.aria-label]="'Edit ' + s.name"
                (click)="edit(s)"
              >
                Edit
              </button>
            </div>
            <ul class="divide-y divide-border text-sm">
              @for (l of s.lines; track l.component_id) {
                @let c = comp(l.component_id);
                <li class="flex items-center justify-between gap-3 py-1.5">
                  <span class="text-fg">
                    {{ c?.name ?? 'Component' }}
                    @if (c?.kind === 'deduction') {
                      <span class="ml-1 text-xs text-fg-muted">deduction</span>
                    }
                  </span>
                  <span class="text-fg-muted tabular-nums">
                    @if (c?.calc === 'percent_of_basic') {
                      {{ percentLabel(l.rate_bp ?? c?.rate_bp ?? 0) }} of basic
                    } @else if (l.amount_minor !== null) {
                      {{ l.amount_minor | money }}
                    } @else {
                      Per person
                    }
                  </span>
                </li>
              }
            </ul>
          </ui-card>
        }
      </div>
    }
  `,
})
export class StructuresPage {
  private readonly api = inject(PayrollApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly setup = SETUP;
  protected readonly percentLabel = percentLabel;
  protected readonly structures = signal<SalaryStructure[] | null>(null);
  protected readonly components = signal<SalaryComponent[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.structures.set(null);
    try {
      const [c, s] = await Promise.all([
        firstValueFrom(this.api.components()),
        firstValueFrom(this.api.structures()),
      ]);
      this.components.set(c);
      this.structures.set(s);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected comp(id: string): SalaryComponent | undefined {
    return this.components()?.find((c) => c.id === id);
  }

  protected edit(s: SalaryStructure | null): void {
    this.drawer
      .open<boolean, StructureDrawerData, StructureDrawer>(StructureDrawer, {
        structure: s,
        components: this.components() ?? [],
        save: async (input) => {
          const saved = await firstValueFrom(this.api.saveStructure(s?.id ?? null, input));
          this.structures.update((l) => {
            const list = l ?? [];
            return list.some((x) => x.id === saved.id)
              ? list.map((x) => (x.id === saved.id ? { ...saved, employees: x.employees } : x))
              : [...list, saved];
          });
        },
      })
      .closed.subscribe(
        (ok) => ok && this.toast.success(s ? 'Structure saved' : 'Structure added'),
      );
  }
}
