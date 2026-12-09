import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { PayrollApi } from '../data-access/payroll.api';
import {
  attendanceRulesProblem,
  type AttendanceRules,
  dockRuleText,
  OVERTIME_BASIS_LABEL,
  type OvertimeBasis,
  overtimePay,
  type SalaryComponent,
} from '../data-access/payroll.models';
import { SETUP } from '../data-access/payroll.perms';

/** The form as typed: numbers as text so a half-typed value doesn't jump. */
interface Form {
  late_count: string;
  late_halves: '1' | '2';
  early_count: string;
  early_halves: '1' | '2';
  overtime_basis: OvertimeBasis;
  overtime_component_id: string;
  overtime_hourly: string;
  multiplier: string;
  work_hours: string;
  overtime_taxable: boolean;
}

/** `/payroll/attendance-rules` — how late marks, early leaving and overtime reach pay (P2, D106). */
@Component({
  selector: 'app-attendance-rules-page',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Attendance rules"
      description="How late arrivals, early leaving and overtime from staff attendance change pay. Absences and half days are always docked at a day's gross pay."
      [breadcrumbs]="[{ label: 'Payroll', link: '/payroll' }, { label: 'Attendance rules' }]"
    />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the rules" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!form()) {
      <ui-card><ui-skeleton class="h-72 w-full" /></ui-card>
    } @else {
      @let f = form()!;
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-card>
          <h2 class="mb-1 text-sm font-semibold text-fg">Late arrivals</h2>
          <p class="mb-4 text-xs text-fg-muted" data-testid="late-rule">
            {{ dockText('Late arrivals', f.late_count, f.late_halves) }}
          </p>
          <div class="grid gap-3 sm:grid-cols-2">
            <ui-form-field
              label="Every … late marks"
              for="late-count"
              hint="0 turns this off"
              [error]="fieldError('late_count')"
            >
              <input
                uiInput
                id="late-count"
                inputmode="numeric"
                [readOnly]="!canEdit"
                [ngModel]="f.late_count"
                (ngModelChange)="patch({ late_count: $event })"
              />
            </ui-form-field>
            <ui-form-field label="Dock" for="late-halves">
              <select
                uiSelect
                id="late-halves"
                [disabled]="!canEdit"
                [ngModel]="f.late_halves"
                (ngModelChange)="patch({ late_halves: $event })"
              >
                <option value="1">Half a day</option>
                <option value="2">A full day</option>
              </select>
            </ui-form-field>
          </div>
        </ui-card>

        <ui-card>
          <h2 class="mb-1 text-sm font-semibold text-fg">Early leaving</h2>
          <p class="mb-4 text-xs text-fg-muted" data-testid="early-rule">
            {{ dockText('Early leavings', f.early_count, f.early_halves) }}
          </p>
          <div class="grid gap-3 sm:grid-cols-2">
            <ui-form-field
              label="Every … early leavings"
              for="early-count"
              hint="0 turns this off"
              [error]="fieldError('early_count')"
            >
              <input
                uiInput
                id="early-count"
                inputmode="numeric"
                [readOnly]="!canEdit"
                [ngModel]="f.early_count"
                (ngModelChange)="patch({ early_count: $event })"
              />
            </ui-form-field>
            <ui-form-field label="Dock" for="early-halves">
              <select
                uiSelect
                id="early-halves"
                [disabled]="!canEdit"
                [ngModel]="f.early_halves"
                (ngModelChange)="patch({ early_halves: $event })"
              >
                <option value="1">Half a day</option>
                <option value="2">A full day</option>
              </select>
            </ui-form-field>
          </div>
        </ui-card>

        <ui-card class="lg:col-span-2">
          <h2 class="mb-1 text-sm font-semibold text-fg">Overtime</h2>
          <p class="mb-4 text-xs text-fg-muted">
            Overtime is entered in hours on staff attendance and paid as an earning on the month's
            payslip.
          </p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <ui-form-field label="Pay overtime on" for="ot-basis">
              <select
                uiSelect
                id="ot-basis"
                [disabled]="!canEdit"
                [ngModel]="f.overtime_basis"
                (ngModelChange)="patch({ overtime_basis: $event })"
              >
                @for (b of bases; track b) {
                  <option [value]="b">{{ basisLabel[b] }}</option>
                }
              </select>
            </ui-form-field>
            @if (f.overtime_basis === 'component') {
              <ui-form-field
                label="Component"
                for="ot-component"
                [error]="fieldError('overtime_component_id')"
              >
                <select
                  uiSelect
                  id="ot-component"
                  [disabled]="!canEdit"
                  [ngModel]="f.overtime_component_id"
                  (ngModelChange)="patch({ overtime_component_id: $event })"
                >
                  <option value="">Choose…</option>
                  @for (c of earnings(); track c.id) {
                    <option [value]="c.id">{{ c.name }}</option>
                  }
                </select>
              </ui-form-field>
            }
            @if (f.overtime_basis === 'hourly') {
              <ui-form-field
                label="Hourly rate"
                for="ot-rate"
                [error]="fieldError('overtime_hourly_minor')"
              >
                <input
                  uiInput
                  id="ot-rate"
                  inputmode="decimal"
                  [readOnly]="!canEdit"
                  [ngModel]="f.overtime_hourly"
                  (ngModelChange)="patch({ overtime_hourly: $event })"
                />
              </ui-form-field>
            }
            @if (f.overtime_basis !== 'off') {
              <ui-form-field
                label="Multiplier"
                for="ot-mult"
                hint="1.5 = time and a half"
                [error]="fieldError('overtime_multiplier_bp')"
              >
                <input
                  uiInput
                  id="ot-mult"
                  inputmode="decimal"
                  [readOnly]="!canEdit"
                  [ngModel]="f.multiplier"
                  (ngModelChange)="patch({ multiplier: $event })"
                />
              </ui-form-field>
              @if (f.overtime_basis !== 'hourly') {
                <ui-form-field
                  label="Working day (hours)"
                  for="ot-hours"
                  hint="For the hourly rate"
                  [error]="fieldError('work_minutes')"
                >
                  <input
                    uiInput
                    id="ot-hours"
                    inputmode="decimal"
                    [readOnly]="!canEdit"
                    [ngModel]="f.work_hours"
                    (ngModelChange)="patch({ work_hours: $event })"
                  />
                </ui-form-field>
              }
            }
          </div>
          @if (f.overtime_basis !== 'off') {
            <label class="mt-3 flex items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                class="size-4 accent-primary-600"
                [disabled]="!canEdit"
                [ngModel]="f.overtime_taxable"
                (ngModelChange)="patch({ overtime_taxable: $event })"
              />
              Overtime is taxable
            </label>
            @if (example(); as ex) {
              <p class="mt-3 text-sm text-fg-muted" data-testid="ot-example">
                @if (f.overtime_basis === 'hourly') {
                  One hour of overtime pays
                  <span class="font-medium text-fg tabular-nums">{{ ex | money }}</span>.
                } @else {
                  On a monthly {{ f.overtime_basis === 'gross' ? 'gross' : 'amount' }} of
                  {{ sampleBasis | money }} in a 30-day month, one hour of overtime pays
                  <span class="font-medium text-fg tabular-nums">{{ ex | money }}</span>.
                }
              </p>
            }
          }
        </ui-card>
      </div>

      @if (canEdit) {
        <div class="mt-4 flex flex-wrap items-center justify-end gap-3">
          @if (problem(); as p) {
            @if (!p.field) {
              <p class="flex-1 text-sm text-danger" role="alert">{{ p.message }}</p>
            }
          }
          @if (dirty()) {
            <button uiButton variant="ghost" (click)="reset()">Discard</button>
          }
          <button
            uiButton
            icon="check"
            [disabled]="!dirty() || !!problem()"
            [loading]="saving()"
            (click)="save()"
          >
            Save rules
          </button>
        </div>
        <p class="mt-2 text-right text-xs text-fg-muted">
          Runs use the rules when they are next computed.
        </p>
      }
    }
  `,
})
export class AttendanceRulesPage {
  private readonly api = inject(PayrollApi);
  private readonly toast = inject(ToastService);
  protected readonly canEdit = inject(AuthService).canAny(SETUP);
  protected readonly bases: OvertimeBasis[] = ['off', 'gross', 'component', 'hourly'];
  protected readonly basisLabel = OVERTIME_BASIS_LABEL;
  protected readonly sampleBasis = 10_000_000;

  protected readonly form = signal<Form | null>(null);
  private readonly saved = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  private readonly serverError = signal<{ field: string; message: string } | null>(null);
  private readonly components = signal<SalaryComponent[]>([]);
  protected readonly earnings = computed(() =>
    this.components().filter((c) => c.kind === 'earning' && c.is_active),
  );

  /** The form as rules; null while a number doesn't parse. */
  protected readonly rules = computed<AttendanceRules | null>(() => {
    const f = this.form();
    if (!f) return null;
    const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
    const dec = (v: string) => (/^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN);
    const late = int(f.late_count);
    const early = int(f.early_count);
    const mult = dec(f.multiplier);
    const hours = dec(f.work_hours);
    if ([late, early, mult, hours].some(Number.isNaN)) return null;
    const hourly = f.overtime_basis === 'hourly' ? toMinor(f.overtime_hourly) : null;
    return {
      late_count: late,
      late_halves: f.late_halves === '2' ? 2 : 1,
      early_count: early,
      early_halves: f.early_halves === '2' ? 2 : 1,
      overtime_basis: f.overtime_basis,
      overtime_component_id:
        f.overtime_basis === 'component' ? f.overtime_component_id || null : null,
      overtime_hourly_minor: hourly,
      overtime_multiplier_bp: Math.round(mult * 10_000),
      work_minutes: Math.round(hours * 60),
      overtime_taxable: f.overtime_taxable,
    };
  });
  protected readonly problem = computed(() => {
    const r = this.rules();
    if (!this.form()) return null;
    if (!r) return { field: '', message: 'Enter counts as whole numbers and hours as numbers.' };
    return attendanceRulesProblem(r) ?? this.serverError();
  });
  protected readonly dirty = computed(() => JSON.stringify(this.form()) !== this.saved());
  protected readonly example = computed(() => {
    const r = this.rules();
    if (!r || attendanceRulesProblem(r)) return null;
    return overtimePay(r, this.sampleBasis, 30, 60);
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.form.set(null);
    try {
      const [rules, comps] = await Promise.all([
        firstValueFrom(this.api.attendanceRules()),
        firstValueFrom(this.api.components()),
      ]);
      this.components.set(comps);
      this.adopt(rules);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(r: AttendanceRules): void {
    const f: Form = {
      late_count: String(r.late_count),
      late_halves: r.late_halves === 2 ? '2' : '1',
      early_count: String(r.early_count),
      early_halves: r.early_halves === 2 ? '2' : '1',
      overtime_basis: r.overtime_basis,
      overtime_component_id: r.overtime_component_id ?? '',
      overtime_hourly: r.overtime_hourly_minor ? fromMinor(r.overtime_hourly_minor) : '',
      multiplier: String(r.overtime_multiplier_bp / 10_000),
      work_hours: String(r.work_minutes / 60),
      overtime_taxable: r.overtime_taxable,
    };
    this.form.set(f);
    this.saved.set(JSON.stringify(f));
    this.serverError.set(null);
  }

  protected patch(p: Partial<Form>): void {
    this.serverError.set(null);
    this.form.update((f) => (f ? { ...f, ...p } : f));
  }

  protected dockText(what: string, count: string, halves: string): string {
    const n = /^\d+$/.test(count.trim()) ? Number(count) : 0;
    return dockRuleText(what, n, Number(halves));
  }

  protected fieldError(field: string): string | null {
    const p = this.problem();
    return p && p.field === field ? p.message : null;
  }

  protected reset(): void {
    const s = this.saved();
    if (s) this.form.set(JSON.parse(s) as Form);
    this.serverError.set(null);
  }

  async save(): Promise<void> {
    const r = this.rules();
    if (!r || this.problem() || this.saving()) return;
    this.saving.set(true);
    try {
      this.adopt(await firstValueFrom(this.api.setAttendanceRules(r)));
      this.toast.success('Attendance rules saved');
    } catch (e) {
      const p = toProblem(e);
      const fe = p.errors?.[0];
      if (fe) this.serverError.set({ field: fe.field, message: fe.message });
      this.toast.error("Couldn't save the rules", fe?.message ?? p.detail);
    } finally {
      this.saving.set(false);
    }
  }
}
