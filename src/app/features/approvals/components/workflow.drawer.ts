import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  APPROVAL_ERRORS,
  APPROVER_KINDS,
  REQUEST_TYPES,
  TYPE_ORDER,
  hasAmount,
  hasDays,
  workflowErrors,
  type ApprovalSetup,
  type RequestType,
  type Step,
  type Workflow,
  type WorkflowInput,
} from '../../../shared/approvals';
import {
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
} from '../../../shared/ui';

export interface WorkflowData {
  workflow: Workflow | null;
  /** Pre-selected type for a new workflow. */
  type?: RequestType;
  setup: ApprovalSetup;
  save: (input: WorkflowInput) => Promise<unknown>;
}

/** Amounts are typed in whole currency units and sent as minor units. */
const toMinor = (v: number | null) => (v === null || Number.isNaN(v) ? null : Math.round(v * 100));
const fromMinor = (v: number | null | undefined) => (v == null ? null : v / 100);
const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));

/** Add or edit an approval workflow: what it covers, when it applies, its steps and escalation. */
@Component({
  selector: 'app-workflow-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiInput, UiSelect, UiSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.workflow ? 'Edit workflow' : 'Add workflow'"
      description="Requests already under way keep the steps they started with."
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-5">
        <div class="grid gap-3 sm:grid-cols-2">
          <ui-form-field label="Approves" for="wf-type" required>
            <select uiSelect id="wf-type" [ngModel]="type()" (ngModelChange)="type.set($event)">
              @for (t of types; track t) {
                <option [value]="t">{{ typeLabel[t] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Name" for="wf-name" required [error]="err('name')">
            <input
              uiInput
              id="wf-name"
              maxlength="80"
              placeholder="e.g. Bills over Rs 50,000"
              [(ngModel)]="name"
            />
          </ui-form-field>
        </div>

        <fieldset>
          <legend class="mb-1 text-sm font-semibold text-fg">Applies when</legend>
          <p class="mb-3 text-xs text-fg-muted">Leave blank to cover every request of this kind.</p>
          @if (amount()) {
            <ui-form-field label="Amount between" for="wf-min" [error]="err('amount')">
              <div class="grid grid-cols-2 gap-2">
                <input
                  uiInput
                  id="wf-min"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="From"
                  aria-label="Lowest amount"
                  [(ngModel)]="minAmount"
                />
                <input
                  uiInput
                  type="number"
                  min="0"
                  step="1"
                  placeholder="To"
                  aria-label="Highest amount"
                  [(ngModel)]="maxAmount"
                />
              </div>
            </ui-form-field>
          }
          @if (days()) {
            <ui-form-field
              label="Days between"
              for="wf-dmin"
              hint="Whole or half days"
              [error]="err('days')"
            >
              <div class="grid grid-cols-2 gap-2">
                <input
                  uiInput
                  id="wf-dmin"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="From"
                  aria-label="Fewest days"
                  [(ngModel)]="minDays"
                />
                <input
                  uiInput
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="To"
                  aria-label="Most days"
                  [(ngModel)]="maxDays"
                />
              </div>
            </ui-form-field>
          }
          @if (branches().length > 1) {
            <div class="mt-3">
              <p class="mb-1.5 text-sm text-fg">Branches</p>
              <div class="flex flex-wrap gap-x-4 gap-y-1.5">
                @for (b of branches(); track b.id) {
                  <label class="flex items-center gap-2 text-sm text-fg">
                    <input
                      type="checkbox"
                      class="size-4 accent-primary-600"
                      [checked]="branchIds().includes(b.id)"
                      (change)="toggleBranch(b.id)"
                    />
                    {{ b.name }}
                  </label>
                }
              </div>
              <p class="mt-1 text-xs text-fg-muted">None ticked = every branch.</p>
            </div>
          }
          @if (departmentCount) {
            <p class="mt-3 text-xs text-fg-muted">
              Also limited to {{ departmentCount }} department(s), kept as set through the API.
            </p>
          }
        </fieldset>

        <fieldset>
          <legend class="mb-3 text-sm font-semibold text-fg">Steps, in order</legend>
          @if (err('steps'); as e) {
            <p class="mb-2 text-sm text-danger">{{ e }}</p>
          }
          <ol class="flex flex-col gap-3">
            @for (s of steps(); track $index; let i = $index) {
              <li class="rounded-md border border-border p-3">
                <div class="mb-2 flex items-center justify-between">
                  <span class="text-sm font-medium text-fg">Step {{ i + 1 }}</span>
                  <span class="flex gap-1">
                    <button
                      uiButton
                      size="sm"
                      variant="ghost"
                      icon="arrow-up"
                      [disabled]="i === 0"
                      [attr.aria-label]="'Move step ' + (i + 1) + ' up'"
                      (click)="move(i, -1)"
                    ></button>
                    <button
                      uiButton
                      size="sm"
                      variant="ghost"
                      icon="arrow-down"
                      [disabled]="i === steps().length - 1"
                      [attr.aria-label]="'Move step ' + (i + 1) + ' down'"
                      (click)="move(i, 1)"
                    ></button>
                    <button
                      uiButton
                      size="sm"
                      variant="ghost"
                      icon="trash"
                      [disabled]="steps().length === 1"
                      [attr.aria-label]="'Remove step ' + (i + 1)"
                      (click)="remove(i)"
                    ></button>
                  </span>
                </div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <select
                    uiSelect
                    [attr.aria-label]="'Step ' + (i + 1) + ' approver'"
                    [ngModel]="s.approver"
                    (ngModelChange)="patch(i, { approver: $event })"
                  >
                    @for (k of kinds; track k.value) {
                      <option [value]="k.value">{{ k.label }}</option>
                    }
                  </select>
                  @if (s.approver === 'role') {
                    <select
                      uiSelect
                      [attr.aria-label]="'Step ' + (i + 1) + ' role'"
                      [ngModel]="s.role_id ?? ''"
                      (ngModelChange)="patch(i, { role_id: $event || null })"
                    >
                      <option value="">Pick a role</option>
                      @for (r of data.setup.roles; track r.id) {
                        <option [value]="r.id">{{ r.name }}</option>
                      }
                    </select>
                  } @else if (s.approver === 'person') {
                    <select
                      uiSelect
                      [attr.aria-label]="'Step ' + (i + 1) + ' person'"
                      [ngModel]="s.user_id ?? ''"
                      (ngModelChange)="patch(i, { user_id: $event || null })"
                    >
                      <option value="">Pick a person</option>
                      @for (p of data.setup.staff; track p.id) {
                        <option [value]="p.id">{{ p.name }}</option>
                      }
                    </select>
                  }
                </div>
                <p
                  class="mt-1.5 text-xs"
                  [class]="err('steps.' + i) ? 'text-danger' : 'text-fg-muted'"
                >
                  {{ err('steps.' + i) || hint(s) }}
                </p>
              </li>
            }
          </ol>
          @if (steps().length < 5) {
            <button uiButton class="mt-3" size="sm" variant="outline" icon="plus" (click)="add()">
              Add step
            </button>
          }
          <p class="mt-2 text-xs text-fg-muted">
            Nobody approves their own request. When a step has no one (no manager set, the person
            left), it goes to whoever can approve it in the module, then to the owner.
          </p>
        </fieldset>

        <fieldset>
          <legend class="mb-3 text-sm font-semibold text-fg">Escalation</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <ui-form-field
              label="If a step waits longer than"
              for="wf-esc"
              hint="Days; blank = never"
              [error]="err('escalate_after_days')"
            >
              <input
                uiInput
                id="wf-esc"
                type="number"
                min="1"
                max="60"
                step="1"
                [(ngModel)]="escDays"
              />
            </ui-form-field>
            <ui-form-field label="Also let decide" for="wf-esc-role">
              <select
                uiSelect
                id="wf-esc-role"
                [(ngModel)]="escRole"
                [disabled]="escDays === null || $any(escDays) === ''"
              >
                <option value="">Owner</option>
                @for (r of data.setup.roles; track r.id) {
                  <option [value]="r.id">{{ r.name }}</option>
                }
              </select>
            </ui-form-field>
          </div>
        </fieldset>

        <ui-switch [(checked)]="active" description="Inactive workflows don't pick up new requests."
          >In use</ui-switch
        >
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class WorkflowDrawer {
  protected readonly data = inject<WorkflowData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly tenant = inject(TenantContext);
  private readonly w = this.data.workflow;

  protected readonly types = TYPE_ORDER;
  protected readonly typeLabel = REQUEST_TYPES;
  protected readonly kinds = APPROVER_KINDS;
  protected readonly type = signal<RequestType>(this.w?.request_type ?? this.data.type ?? 'leave');
  protected readonly amount = computed(() => hasAmount(this.type()));
  protected readonly days = computed(() => hasDays(this.type()));
  protected readonly branches = computed(() => this.tenant.branches());
  protected name = this.w?.name ?? '';
  protected minAmount: number | null = fromMinor(this.w?.conditions.min_amount_minor);
  protected maxAmount: number | null = fromMinor(this.w?.conditions.max_amount_minor);
  protected minDays: number | null = this.w?.conditions.min_days ?? null;
  protected maxDays: number | null = this.w?.conditions.max_days ?? null;
  protected readonly branchIds = signal<string[]>(this.w?.conditions.branch_ids ?? []);
  protected readonly departmentCount = this.w?.conditions.department_ids?.length ?? 0;
  protected readonly steps = signal<Step[]>(
    this.w?.steps.map(({ approver, role_id, user_id }) => ({ approver, role_id, user_id })) ?? [
      { approver: 'manager' },
    ],
  );
  protected escDays: number | null = this.w?.escalate_after_days ?? null;
  protected escRole = this.w?.escalate_role_id ?? '';
  protected active = this.w?.is_active ?? true;
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected err(key: string): string {
    return this.errors()[key] ?? '';
  }

  protected hint(s: Step): string {
    return APPROVER_KINDS.find((k) => k.value === s.approver)?.hint ?? '';
  }

  protected patch(i: number, p: Partial<Step>): void {
    this.steps.update((list) => list.map((s, j) => (j === i ? { ...s, ...p } : s)));
  }

  protected add(): void {
    this.steps.update((l) => [...l, { approver: 'role' }]);
  }

  protected remove(i: number): void {
    this.steps.update((l) => l.filter((_, j) => j !== i));
  }

  protected move(i: number, by: number): void {
    this.steps.update((l) => {
      const out = [...l];
      [out[i], out[i + by]] = [out[i + by], out[i]];
      return out;
    });
  }

  protected toggleBranch(id: string): void {
    this.branchIds.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  private value(): WorkflowInput {
    const esc = num(this.escDays);
    return {
      request_type: this.type(),
      name: this.name.trim(),
      position: this.w?.position,
      is_active: this.active,
      conditions: {
        min_amount_minor: this.amount() ? toMinor(num(this.minAmount)) : null,
        max_amount_minor: this.amount() ? toMinor(num(this.maxAmount)) : null,
        min_days: this.days() ? num(this.minDays) : null,
        max_days: this.days() ? num(this.maxDays) : null,
        branch_ids: this.branchIds(),
        department_ids: this.w?.conditions.department_ids ?? [],
      },
      steps: this.steps().map((s) => ({
        approver: s.approver,
        role_id: s.approver === 'role' ? s.role_id : null,
        user_id: s.approver === 'person' ? s.user_id : null,
      })),
      escalate_after_days: esc,
      escalate_role_id: esc !== null && this.escRole ? this.escRole : null,
    };
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    const v = this.value();
    const errs = workflowErrors(v);
    this.errors.set(errs);
    if (Object.keys(errs).length) return;
    // Empty conditions are left out, so "every request" stays an empty object.
    const c = Object.fromEntries(
      Object.entries(v.conditions).filter(
        ([, x]) => x !== null && !(Array.isArray(x) && !x.length),
      ),
    );
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({ ...v, conditions: c });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        APPROVAL_ERRORS[p.code] ??
          p.errors?.[0]?.message ??
          p.detail ??
          'Couldn’t save. Try again.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
