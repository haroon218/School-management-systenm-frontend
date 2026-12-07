import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSwitch,
} from '../../../shared/ui';
import { PreferencesStore } from '../data-access/preferences.store';
import {
  checkBands,
  fromMinor,
  sequencePreview,
  toMinor,
  type GradeBand,
  type GradingScale,
  type LateFeePolicy,
  type NumberSequence,
} from '../data-access/setup.models';
import { problemMessage } from '../../../core/http/problem';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const KIND_LABEL: Record<string, string> = {
  admission: 'Admission number',
  invoice: 'Invoice',
  receipt: 'Receipt',
  employee: 'Employee code',
};

interface SeqDraft {
  prefix: string;
  padding: number;
  next_value: number;
}

/** /settings/preferences — school rules from the settings registry (school or per-branch) + number formats. */
@Component({
  selector: 'app-preferences-page',
  imports: [
    NgTemplateOutlet,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSwitch,
  ],
  providers: [PreferencesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Preferences & numbering"
      description="Rules that attendance, fees and report cards follow."
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Preferences' }]"
    >
      @if (ctx.branches().length) {
        <select
          uiSelect
          class="w-56!"
          aria-label="Apply to"
          (change)="changeScope($any($event.target).value || null)"
        >
          <option value="" [selected]="!store.scope()">Whole school</option>
          @for (b of ctx.branches(); track b.id) {
            <option [value]="b.id" [selected]="store.scope() === b.id">
              Override for {{ b.name }}
            </option>
          }
        </select>
      }
    </ui-page-header>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load preferences"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!store.settings().length) {
      <div class="grid gap-4 lg:grid-cols-2">
        <ui-skeleton class="h-56" /><ui-skeleton class="h-56" /><ui-skeleton class="h-56" />
      </div>
    } @else {
      @if (store.scope()) {
        <div class="mb-4 flex gap-2 rounded-md bg-info-soft px-3 py-2.5 text-sm text-info">
          <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
          Changes here apply to this branch only. School-wide settings are shown read-only.
        </div>
      }
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <!-- Attendance -->
        <ui-card>
          <ui-card-header title="Attendance" />
          <div class="flex flex-col gap-4">
            <ui-form-field label="How attendance is taken" [hint]="describe('attendance.mode')">
              <div class="flex gap-2" role="radiogroup" aria-label="Attendance mode">
                @for (m of ['daily', 'period']; track m) {
                  <button
                    type="button"
                    role="radio"
                    class="flex-1 rounded-md border px-3 py-2 text-sm font-medium transition disabled:opacity-50"
                    [class]="
                      val('attendance.mode') === m
                        ? 'border-primary-600 bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                        : 'border-border text-fg-muted hover:bg-surface-2'
                    "
                    [attr.aria-checked]="val('attendance.mode') === m"
                    [disabled]="!editable('attendance.mode')"
                    (click)="set('attendance.mode', m)"
                  >
                    {{ m === 'daily' ? 'Once a day' : 'Every period' }}
                  </button>
                }
              </div>
            </ui-form-field>
            <ui-form-field
              label="Late after (minutes)"
              for="pf-late"
              [hint]="describe('attendance.late_after_minutes')"
            >
              <input
                uiInput
                id="pf-late"
                type="number"
                min="0"
                max="240"
                class="w-32"
                [value]="val('attendance.late_after_minutes')"
                [disabled]="!editable('attendance.late_after_minutes')"
                (change)="
                  setInt('attendance.late_after_minutes', $any($event.target).value, 0, 240)
                "
              />
            </ui-form-field>
            <ng-container
              *ngTemplateOutlet="
                srcTpl;
                context: { $implicit: ['attendance.mode', 'attendance.late_after_minutes'] }
              "
            />
          </div>
        </ui-card>

        <!-- Fees -->
        <ui-card>
          <ui-card-header title="Fees" />
          <div class="flex flex-col gap-4">
            <ui-form-field
              label="Monthly due day"
              for="pf-due"
              [hint]="describe('fees.invoice_due_day')"
            >
              <input
                uiInput
                id="pf-due"
                type="number"
                min="1"
                max="28"
                class="w-32"
                [value]="val('fees.invoice_due_day')"
                [disabled]="!editable('fees.invoice_due_day')"
                (change)="setInt('fees.invoice_due_day', $any($event.target).value, 1, 28)"
              />
            </ui-form-field>

            <div class="rounded-lg border border-border p-3">
              <ui-switch
                [checked]="lateFee().enabled"
                [disabled]="!editable('fees.late_fee_policy')"
                (checkedChange)="setLate({ enabled: $event })"
                description="Added to overdue invoices by the late-fee run."
                >Late fee</ui-switch
              >
              @if (lateFee().enabled) {
                <div class="mt-3 grid gap-3 sm:grid-cols-2">
                  <ui-form-field label="Charge" for="pf-lf-type">
                    <select
                      uiSelect
                      id="pf-lf-type"
                      [disabled]="!editable('fees.late_fee_policy')"
                      (change)="setLateType($any($event.target).value)"
                    >
                      <option value="fixed" [selected]="lateFee().type === 'fixed'">
                        Fixed amount
                      </option>
                      <option value="per_day" [selected]="lateFee().type === 'per_day'">
                        Amount per day late
                      </option>
                      <option value="percentage" [selected]="lateFee().type === 'percentage'">
                        % of the balance
                      </option>
                    </select>
                  </ui-form-field>
                  @if (lateFee().type === 'percentage') {
                    <ui-form-field label="Percent" for="pf-lf-pct">
                      <input
                        uiInput
                        id="pf-lf-pct"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        [value]="lateFee().percent ?? 0"
                        [disabled]="!editable('fees.late_fee_policy')"
                        (change)="setLatePercent($any($event.target).value)"
                      />
                    </ui-form-field>
                  } @else {
                    <ui-form-field
                      [label]="'Amount (' + ctx.currency() + ')'"
                      for="pf-lf-amt"
                      [error]="amountError()"
                    >
                      <input
                        uiInput
                        id="pf-lf-amt"
                        inputmode="decimal"
                        [value]="money(lateFee().amount_minor)"
                        [disabled]="!editable('fees.late_fee_policy')"
                        (change)="setLateMoney('amount_minor', $any($event.target).value)"
                      />
                    </ui-form-field>
                  }
                  <ui-form-field
                    label="Grace days"
                    for="pf-lf-grace"
                    hint="Days after the due date before it applies."
                  >
                    <input
                      uiInput
                      id="pf-lf-grace"
                      type="number"
                      min="0"
                      max="365"
                      [value]="lateFee().grace_days"
                      [disabled]="!editable('fees.late_fee_policy')"
                      (change)="setLate({ grace_days: clamp($any($event.target).value, 0, 365) })"
                    />
                  </ui-form-field>
                  <ui-form-field
                    [label]="'Cap (' + ctx.currency() + ')'"
                    for="pf-lf-max"
                    hint="0 = no cap."
                  >
                    <input
                      uiInput
                      id="pf-lf-max"
                      inputmode="decimal"
                      [value]="money(lateFee().max_amount_minor ?? 0)"
                      [disabled]="!editable('fees.late_fee_policy')"
                      (change)="setLateMoney('max_amount_minor', $any($event.target).value)"
                    />
                  </ui-form-field>
                </div>
              }
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <ui-form-field label="Several discounts on a line" for="pf-stack">
                <select
                  uiSelect
                  id="pf-stack"
                  [disabled]="!editable('fees.discount_stacking')"
                  (change)="set('fees.discount_stacking', $any($event.target).value)"
                >
                  <option
                    value="stack_with_cap"
                    [selected]="val('fees.discount_stacking') === 'stack_with_cap'"
                  >
                    Add up (to the cap)
                  </option>
                  <option
                    value="best_only"
                    [selected]="val('fees.discount_stacking') === 'best_only'"
                  >
                    Best one only
                  </option>
                </select>
              </ui-form-field>
              <ui-form-field label="Discount cap (%)" for="pf-cap">
                <input
                  uiInput
                  id="pf-cap"
                  type="number"
                  min="0"
                  max="100"
                  [value]="val('fees.discount_cap_percent')"
                  [disabled]="!editable('fees.discount_cap_percent')"
                  (change)="setInt('fees.discount_cap_percent', $any($event.target).value, 0, 100)"
                />
              </ui-form-field>
            </div>
            <ng-container
              *ngTemplateOutlet="
                srcTpl;
                context: {
                  $implicit: [
                    'fees.invoice_due_day',
                    'fees.late_fee_policy',
                    'fees.discount_stacking',
                    'fees.discount_cap_percent',
                  ],
                }
              "
            />
          </div>
        </ui-card>

        <!-- Academics -->
        <ui-card>
          <ui-card-header title="Academics & students" />
          <div class="flex flex-col gap-4">
            <ui-form-field label="Roll numbers" for="pf-roll">
              <select
                uiSelect
                id="pf-roll"
                [disabled]="!editable('academics.roll_number_format')"
                (change)="set('academics.roll_number_format', $any($event.target).value)"
              >
                <option
                  value="sequential"
                  [selected]="val('academics.roll_number_format') === 'sequential'"
                >
                  In order of admission
                </option>
                <option
                  value="alphabetical"
                  [selected]="val('academics.roll_number_format') === 'alphabetical'"
                >
                  Alphabetical by name
                </option>
              </select>
            </ui-form-field>
            <ui-form-field
              label="Admission number format"
              for="pf-adm"
              [hint]="'Preview: ' + admissionPreview()"
            >
              <input
                uiInput
                id="pf-adm"
                maxlength="60"
                [value]="val('students.admission_number_format')"
                [disabled]="!editable('students.admission_number_format')"
                (change)="setText('students.admission_number_format', $any($event.target).value)"
              />
            </ui-form-field>
            <ui-form-field label="Week starts on" for="pf-week">
              <select
                uiSelect
                id="pf-week"
                class="capitalize"
                [disabled]="!editable('school.week_start')"
                (change)="set('school.week_start', $any($event.target).value)"
              >
                @for (d of days; track d) {
                  <option
                    [value]="d"
                    [selected]="val('school.week_start') === d"
                    class="capitalize"
                  >
                    {{ d }}
                  </option>
                }
              </select>
            </ui-form-field>
            <ng-container
              *ngTemplateOutlet="
                srcTpl;
                context: {
                  $implicit: [
                    'academics.roll_number_format',
                    'students.admission_number_format',
                    'school.week_start',
                  ],
                }
              "
            />
          </div>
        </ui-card>

        <!-- Grading -->
        <ui-card>
          <ui-card-header title="Grading scale" subtitle="Minimum percentage for each grade." />
          <ul class="flex flex-col gap-2">
            @for (b of bands(); track $index; let i = $index) {
              <li class="flex items-center gap-2">
                <input
                  uiInput
                  class="w-24"
                  maxlength="4"
                  [attr.aria-label]="'Grade ' + (i + 1)"
                  [value]="b.grade"
                  [disabled]="!editable('exams.grading_scale')"
                  (change)="setBand(i, { grade: $any($event.target).value })"
                />
                <span class="text-sm text-fg-muted">from</span>
                <input
                  uiInput
                  type="number"
                  min="0"
                  max="100"
                  class="w-24"
                  [attr.aria-label]="'Minimum % for grade ' + (i + 1)"
                  [value]="b.min"
                  [disabled]="!editable('exams.grading_scale')"
                  (change)="setBand(i, { min: clamp($any($event.target).value, 0, 100) })"
                />
                <span class="text-sm text-fg-muted">%</span>
                <button
                  uiButton
                  type="button"
                  variant="ghost"
                  size="icon"
                  icon="trash"
                  class="ml-auto"
                  [attr.aria-label]="'Remove grade ' + b.grade"
                  [disabled]="!editable('exams.grading_scale') || bands().length === 1"
                  (click)="removeBand(i)"
                ></button>
              </li>
            }
          </ul>
          @if (bandsError(); as e) {
            <p class="mt-2 text-xs text-danger">{{ e }}</p>
          }
          @if (editable('exams.grading_scale')) {
            <button
              uiButton
              type="button"
              variant="ghost"
              size="sm"
              icon="plus"
              class="mt-2"
              (click)="addBand()"
            >
              Add grade
            </button>
          }
          <ng-container
            *ngTemplateOutlet="srcTpl; context: { $implicit: ['exams.grading_scale'] }"
          />
        </ui-card>
      </div>

      <div
        class="sticky bottom-0 z-10 -mx-4 mt-4 flex items-center justify-end gap-2 border-t border-border bg-bg/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6"
        [class.hidden]="!dirtyKeys().length"
      >
        <span class="mr-auto text-sm text-fg-muted"
          >{{ dirtyKeys().length }} unsaved change{{ dirtyKeys().length === 1 ? '' : 's' }}</span
        >
        <button uiButton variant="ghost" (click)="discard()">Discard</button>
        <button uiButton icon="check" [loading]="saving()" (click)="save()">Save changes</button>
      </div>

      <!-- Number sequences -->
      @if (!store.scope()) {
        <ui-card flush class="mt-4">
          <div class="px-5 pt-5">
            <ui-card-header
              title="Number formats"
              subtitle="Prefix, digits and the next number for each document."
            />
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="bg-surface-2 text-xs text-fg-muted">
                <tr>
                  <th class="px-5 py-2 font-medium">Document</th>
                  <th class="px-3 py-2 font-medium">Prefix</th>
                  <th class="px-3 py-2 font-medium">Digits</th>
                  <th class="px-3 py-2 font-medium">Next number</th>
                  <th class="px-3 py-2 font-medium">Preview</th>
                  <th class="w-24 px-5 py-2"></th>
                </tr>
              </thead>
              <tbody>
                @for (s of store.sequences(); track s.id) {
                  @let d = seqDraft(s);
                  <tr class="border-t border-border">
                    <td class="px-5 py-2">
                      <p class="font-medium text-fg">{{ kindLabel(s.kind) }}</p>
                      @if (s.branch_id) {
                        <p class="text-xs text-fg-muted">{{ branchName(s.branch_id) }}</p>
                      }
                    </td>
                    <td class="px-3 py-2">
                      <input
                        uiInput
                        class="w-32"
                        maxlength="20"
                        [attr.aria-label]="kindLabel(s.kind) + ' prefix'"
                        [value]="d.prefix"
                        (input)="editSeq(s, { prefix: $any($event.target).value })"
                      />
                    </td>
                    <td class="px-3 py-2">
                      <input
                        uiInput
                        type="number"
                        min="1"
                        max="12"
                        class="w-20"
                        [attr.aria-label]="kindLabel(s.kind) + ' digits'"
                        [value]="d.padding"
                        (input)="editSeq(s, { padding: clamp($any($event.target).value, 1, 12) })"
                      />
                    </td>
                    <td class="px-3 py-2">
                      <input
                        uiInput
                        type="number"
                        min="1"
                        class="w-28"
                        [attr.aria-label]="kindLabel(s.kind) + ' next number'"
                        [value]="d.next_value"
                        (input)="
                          editSeq(s, {
                            next_value: clamp($any($event.target).value, 1, 999999999999),
                          })
                        "
                      />
                    </td>
                    <td class="px-3 py-2">
                      <code class="rounded bg-surface-2 px-2 py-1 text-xs whitespace-nowrap">{{
                        preview(d)
                      }}</code>
                    </td>
                    <td class="px-5 py-2 text-right">
                      @if (seqDirty(s)) {
                        <button
                          uiButton
                          size="sm"
                          [loading]="savingSeq() === s.id"
                          (click)="saveSeq(s)"
                        >
                          Save
                        </button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="px-5 py-6 text-center text-fg-muted">
                      No number sequences yet.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="px-5 py-3 text-xs text-fg-muted">
            The next number can only move forward: numbers below it may already be printed on
            documents.
          </p>
        </ui-card>
      }

      <ng-template #srcTpl let-keys>
        @let custom = customised(keys);
        @if (custom.length) {
          <div
            class="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-fg-muted"
          >
            <ui-badge [tone]="store.scope() ? 'info' : 'primary'">{{
              store.scope() ? 'Branch override' : 'Customised'
            }}</ui-badge>
            {{ custom.length }} of {{ keys.length }} changed from the
            {{ store.scope() ? 'school' : 'default' }} value.
            <button
              type="button"
              class="font-medium text-primary-600 hover:underline"
              (click)="resetKeys(custom)"
            >
              Reset
            </button>
          </div>
        }
      </ng-template>
    }
  `,
})
export class PreferencesPage {
  protected readonly store = inject(PreferencesStore);
  protected readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);

  protected readonly days = DAYS;
  protected readonly draft = signal<Record<string, unknown>>({});
  protected readonly saving = signal(false);
  protected readonly amountError = signal<string | null>(null);
  private readonly seqDrafts = signal<Record<string, SeqDraft>>({});
  protected readonly savingSeq = signal<string | null>(null);

  private readonly saved = computed(
    () =>
      Object.fromEntries(this.store.settings().map((s) => [s.key, s.value])) as Record<
        string,
        unknown
      >,
  );
  protected readonly dirtyKeys = computed(() =>
    Object.keys(this.draft()).filter(
      (k) => JSON.stringify(this.draft()[k]) !== JSON.stringify(this.saved()[k]),
    ),
  );
  protected readonly lateFee = computed(() => this.val('fees.late_fee_policy') as LateFeePolicy);
  protected readonly bands = computed(
    () => (this.val('exams.grading_scale') as GradingScale | undefined)?.bands ?? [],
  );
  protected readonly bandsError = computed(() => checkBands(this.bands()));
  protected readonly admissionPreview = computed(() => {
    const seq = this.store.sequences().find((s) => s.kind === 'admission');
    const tpl = String(this.val('students.admission_number_format') ?? '{seq}');
    return tpl.replace('{seq}', seq?.preview ?? '00042');
  });

  constructor() {
    // A reload (save or scope change) starts from the server's values.
    effect(() => {
      this.store.settings();
      untracked(() => this.draft.set({}));
    });
  }

  protected val(key: string): unknown {
    return key in this.draft() ? this.draft()[key] : this.saved()[key];
  }

  protected describe(key: string): string {
    return this.store.settings().find((s) => s.key === key)?.description ?? '';
  }

  protected editable(key: string): boolean {
    const s = this.store.settings().find((x) => x.key === key);
    return !!s && (!this.store.scope() || s.branch_level);
  }

  protected set(key: string, value: unknown): void {
    this.draft.update((d) => ({ ...d, [key]: value }));
  }

  protected clamp(v: string, lo: number, hi: number): number {
    const n = Math.trunc(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
  }

  protected setInt(key: string, v: string, lo: number, hi: number): void {
    this.set(key, this.clamp(v, lo, hi));
  }

  protected setText(key: string, v: string): void {
    if (v.trim()) this.set(key, v.trim());
  }

  protected money(minor: number): string {
    return fromMinor(minor ?? 0);
  }

  protected setLate(patch: Partial<LateFeePolicy>): void {
    this.set('fees.late_fee_policy', { ...this.lateFee(), ...patch });
  }

  protected setLateType(type: LateFeePolicy['type']): void {
    const { percent: _p, ...rest } = this.lateFee();
    this.set(
      'fees.late_fee_policy',
      type === 'percentage' ? { ...rest, type, percent: _p ?? 0 } : { ...rest, type },
    );
  }

  protected setLatePercent(v: string): void {
    const n = Math.round(Math.min(100, Math.max(0, Number(v) || 0)) * 100) / 100;
    this.setLate({ percent: n });
  }

  protected setLateMoney(field: 'amount_minor' | 'max_amount_minor', v: string): void {
    const minor = v.trim() === '' ? 0 : toMinor(v);
    if (minor === null) {
      this.amountError.set('Enter an amount like 500 or 499.50.');
      return;
    }
    this.amountError.set(null);
    this.setLate({ [field]: minor });
  }

  protected setBand(i: number, patch: Partial<GradeBand>): void {
    const bands = this.bands().map((b, j) => (j === i ? { ...b, ...patch } : b));
    this.set('exams.grading_scale', { type: 'percentage', bands });
  }

  protected addBand(): void {
    const used = new Set(this.bands().map((b) => b.min));
    let min = 0;
    while (used.has(min) && min < 100) min += 5;
    this.set('exams.grading_scale', {
      type: 'percentage',
      bands: [...this.bands(), { min, grade: '' }],
    });
  }

  protected removeBand(i: number): void {
    this.set('exams.grading_scale', {
      type: 'percentage',
      bands: this.bands().filter((_, j) => j !== i),
    });
  }

  protected customised(keys: string[]): string[] {
    const scope = this.store.scope();
    return keys.filter((k) => {
      const s = this.store.settings().find((x) => x.key === k);
      return s && (scope ? s.source === 'branch' : s.source === 'school');
    });
  }

  protected async resetKeys(keys: string[]): Promise<void> {
    try {
      for (const k of keys) await this.store.reset(k);
      this.toast.success(
        'Reset',
        `${keys.length} setting${keys.length === 1 ? '' : 's'} back to the ${this.store.scope() ? 'school' : 'default'} value.`,
      );
    } catch (e) {
      this.toast.error('Couldn’t reset', toProblem(e).detail);
    }
  }

  protected changeScope(scope: string | null): void {
    if (this.dirtyKeys().length) this.toast.info('Unsaved changes discarded');
    this.store.setScope(scope);
  }

  protected discard(): void {
    this.draft.set({});
    this.amountError.set(null);
  }

  protected async save(): Promise<void> {
    if (this.bandsError() && this.dirtyKeys().includes('exams.grading_scale')) {
      this.toast.error('Fix the grading scale', this.bandsError()!);
      return;
    }
    if (this.amountError()) return;
    const changes = Object.fromEntries(this.dirtyKeys().map((k) => [k, this.draft()[k]]));
    if ('exams.grading_scale' in changes) {
      const bands = [...(changes['exams.grading_scale'] as GradingScale).bands]
        .map((b) => ({ ...b, grade: b.grade.trim() }))
        .sort((a, b) => b.min - a.min);
      changes['exams.grading_scale'] = { type: 'percentage', bands };
    }
    this.saving.set(true);
    try {
      await this.store.save(changes);
      this.toast.success('Preferences saved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t save', problemMessage(p));
    } finally {
      this.saving.set(false);
    }
  }

  // ── Number sequences ────────────────────────────────────────────────────
  protected kindLabel(kind: string): string {
    return KIND_LABEL[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1).replace(/_/g, ' ');
  }

  protected branchName(id: string): string {
    return this.ctx.branches().find((b) => b.id === id)?.name ?? 'Branch';
  }

  protected seqDraft(s: NumberSequence): SeqDraft {
    return (
      this.seqDrafts()[s.id] ?? { prefix: s.prefix, padding: s.padding, next_value: s.next_value }
    );
  }

  protected seqDirty(s: NumberSequence): boolean {
    const d = this.seqDrafts()[s.id];
    return (
      !!d && (d.prefix !== s.prefix || d.padding !== s.padding || d.next_value !== s.next_value)
    );
  }

  protected preview(d: SeqDraft): string {
    return sequencePreview(d.prefix, d.next_value, d.padding);
  }

  protected editSeq(s: NumberSequence, patch: Partial<SeqDraft>): void {
    this.seqDrafts.update((all) => ({ ...all, [s.id]: { ...this.seqDraft(s), ...patch } }));
  }

  protected async saveSeq(s: NumberSequence): Promise<void> {
    const d = this.seqDraft(s);
    this.savingSeq.set(s.id);
    try {
      await this.store.updateSequence(s.id, d);
      this.seqDrafts.update(({ [s.id]: _, ...rest }) => rest);
      this.toast.success(`${this.kindLabel(s.kind)} format saved`, this.preview(d));
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t save', problemMessage(p));
    } finally {
      this.savingSeq.set(null);
    }
  }
}
