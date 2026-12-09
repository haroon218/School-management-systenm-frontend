import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  APPROVAL_ERRORS,
  ApprovalsApi,
  REQUEST_TYPES,
  TYPE_ORDER,
  conditionText,
  type ApprovalSetup,
  type RequestType,
  type Workflow,
} from '../../../shared/approvals';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { WorkflowDrawer, type WorkflowData } from '../components/workflow.drawer';

/** `/approvals/workflows` — the school's approval chains per kind of request (H1). */
@Component({
  selector: 'app-approval-workflows-page',
  imports: [UiBadge, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  providers: [MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Approval workflows"
      description="Who approves what, in which order. The first workflow in use that matches a request decides it; with none, the module's usual single approval applies."
      [breadcrumbs]="[{ label: 'Approvals', link: '/approvals' }, { label: 'Workflows' }]"
    >
      <button uiButton icon="plus" [disabled]="!setup()" (click)="edit(null)">Add workflow</button>
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load workflows" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!items()) {
      <div class="flex flex-col gap-3" aria-busy="true">
        @for (i of [1, 2]; track i) {
          <ui-skeleton class="h-28 w-full rounded-lg" />
        }
      </div>
    } @else {
      <div class="flex flex-col gap-6">
        @for (g of groups(); track g.type) {
          <section [attr.aria-labelledby]="'wf-' + g.type">
            <div class="mb-2 flex items-center justify-between">
              <h2 [id]="'wf-' + g.type" class="text-sm font-semibold text-fg">
                {{ typeLabel[g.type] }}
              </h2>
              <button
                uiButton
                size="sm"
                variant="ghost"
                icon="plus"
                [disabled]="!setup()"
                (click)="edit(null, g.type)"
              >
                Add
              </button>
            </div>
            @if (!g.items.length) {
              <p
                class="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-fg-muted"
              >
                No workflow: approved in one step by whoever has the module's approve permission.
              </p>
            } @else {
              <ul class="flex flex-col gap-2">
                @for (w of g.items; track w.id; let i = $index) {
                  <li>
                    <ui-card>
                      <div class="flex flex-wrap items-start justify-between gap-3">
                        <div class="min-w-0">
                          <p class="flex flex-wrap items-center gap-2">
                            <span class="text-sm font-semibold text-fg"
                              >{{ i + 1 }}. {{ w.name }}</span
                            >
                            @if (!w.is_active) {
                              <ui-badge tone="neutral">Not in use</ui-badge>
                            }
                          </p>
                          <p class="mt-0.5 text-sm text-fg-muted">{{ when(w) }}</p>
                          <p class="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-fg">
                            @for (s of w.steps; track $index; let last = $last) {
                              <span class="rounded-md bg-surface-3 px-2 py-0.5">{{ s.label }}</span>
                              @if (!last) {
                                <span class="text-fg-subtle" aria-hidden="true">→</span>
                              }
                            }
                          </p>
                          @if (w.escalate_after_days) {
                            <p class="mt-1.5 text-xs text-fg-muted">
                              After {{ w.escalate_after_days }} day{{
                                w.escalate_after_days === 1 ? '' : 's'
                              }}
                              waiting, {{ w.escalate_role_name }} can decide too.
                            </p>
                          }
                        </div>
                        <span class="flex gap-1">
                          <button
                            uiButton
                            size="sm"
                            variant="ghost"
                            icon="pencil"
                            [attr.aria-label]="'Edit ' + w.name"
                            (click)="edit(w)"
                          ></button>
                          <button
                            uiButton
                            size="sm"
                            variant="ghost"
                            icon="trash"
                            [attr.aria-label]="'Delete ' + w.name"
                            (click)="remove(w)"
                          ></button>
                        </span>
                      </div>
                    </ui-card>
                  </li>
                }
              </ul>
            }
          </section>
        }
      </div>
    }
  `,
})
export class ApprovalWorkflowsPage {
  private readonly api = inject(ApprovalsApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly money = inject(MoneyPipe);
  private readonly tenant = inject(TenantContext);

  protected readonly typeLabel = REQUEST_TYPES;
  protected readonly items = signal<Workflow[] | null>(null);
  protected readonly setup = signal<ApprovalSetup | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly groups = computed(() =>
    TYPE_ORDER.map((type) => ({
      type,
      items: (this.items() ?? [])
        .filter((w) => w.request_type === type)
        .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)),
    })),
  );

  constructor() {
    void this.load();
  }

  protected when(w: Workflow): string {
    const branches = Object.fromEntries(this.tenant.branches().map((b) => [b.id, b.name]));
    return conditionText(w, (m) => this.money.transform(m), { branches });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      const [items, setup] = await Promise.all([
        firstValueFrom(this.api.workflows()),
        firstValueFrom(this.api.setup()),
      ]);
      this.items.set(items);
      this.setup.set(setup);
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected edit(w: Workflow | null, type?: RequestType): void {
    this.drawer
      .open<boolean, WorkflowData, WorkflowDrawer>(
        WorkflowDrawer,
        {
          workflow: w,
          type,
          setup: this.setup()!,
          save: (input) => firstValueFrom(this.api.saveWorkflow(w?.id ?? null, input)),
        },
        '36rem',
      )
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success(w ? 'Workflow saved' : 'Workflow added');
        void this.load();
      });
  }

  protected async remove(w: Workflow): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete "${w.name}"?`,
      message: 'New requests stop using it. Requests already under way finish with their steps.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteWorkflow(w.id));
      this.items.update((l) => (l ?? []).filter((x) => x.id !== w.id));
      this.toast.success('Workflow deleted');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', APPROVAL_ERRORS[p.code] ?? p.detail);
    }
  }
}
