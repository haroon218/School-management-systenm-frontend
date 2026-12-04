import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiCheckbox,
  UiDatePicker,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSpinner,
  UiStatCard,
  UiStepper,
  statusTone,
} from '../../../shared/ui';
import { FeesNav } from '../components/fees-nav';
import { GenerateStore } from '../data-access/generate.store';
import {
  INVOICE_ERRORS,
  type InvoicePeriod,
  type PeriodKind,
  SKIP_REASON,
  defaultMonth,
  periodText,
  todayIso,
} from '../data-access/invoices.models';

/** /fees/generate — issue a period's invoices for the whole branch or some classes. */
@Component({
  selector: 'app-generate-page',
  imports: [
    DatePipe,
    FeesNav,
    FormsModule,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiDatePicker,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSpinner,
    UiStatCard,
    UiStepper,
  ],
  providers: [GenerateStore, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Generate invoices"
      description="Issue a month's or an installment's invoices. Students already invoiced for the period are skipped, so running it twice is safe."
      [breadcrumbs]="[
        { label: 'Fees', link: '/fees' },
        { label: 'Invoices', link: '/fees/invoices' },
        { label: 'Generate' },
      ]"
    />
    <app-fees-nav />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load classes"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (store.readOnly()) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="This academic year is closed"
          description="Switch to the active year to issue invoices."
        />
      </ui-card>
    } @else if (store.loading() && !store.classes().length) {
      <ui-card><ui-skeleton class="h-64" /></ui-card>
    } @else {
      <ui-stepper class="mb-5" [steps]="steps" [active]="step()" label="Invoice generation steps" />

      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }

      @switch (step()) {
        @case (0) {
          <ui-card>
            <div class="flex max-w-xl flex-col gap-5">
              <div
                role="radiogroup"
                aria-label="Bill by"
                class="inline-flex self-start rounded-lg border border-border p-0.5"
              >
                @for (k of kinds; track k.value) {
                  <button
                    type="button"
                    role="radio"
                    [attr.aria-checked]="kind() === k.value"
                    class="rounded-md px-3 py-1.5 text-sm font-medium transition"
                    [class]="
                      kind() === k.value
                        ? 'bg-primary-600 text-white'
                        : 'text-fg-muted hover:text-fg'
                    "
                    (click)="kind.set(k.value)"
                  >
                    {{ k.label }}
                  </button>
                }
              </div>
              @if (kind() === 'monthly') {
                <div class="grid gap-4 sm:grid-cols-2">
                  <ui-form-field label="Month" for="gen-month" required>
                    <select
                      uiSelect
                      id="gen-month"
                      [ngModel]="month()"
                      (ngModelChange)="month.set($event)"
                    >
                      @for (m of store.months(); track m) {
                        <option [value]="m" [selected]="m === month()">{{ text(m) }}</option>
                      }
                    </select>
                  </ui-form-field>
                  <ui-form-field
                    label="Due date"
                    for="gen-due"
                    hint="Blank = the school's monthly due day"
                  >
                    <ui-date-picker id="gen-due" [(ngModel)]="due" />
                  </ui-form-field>
                </div>
                <p class="text-sm text-fg-muted">
                  For classes billed monthly. Classes with a default installment plan are billed by
                  installment instead.
                </p>
              } @else {
                <ui-form-field
                  label="Installment"
                  for="gen-seq"
                  required
                  hint="The number in each class's default plan (Q1 = 1 for quarterly plans)"
                >
                  <select
                    uiSelect
                    id="gen-seq"
                    [ngModel]="seq()"
                    (ngModelChange)="seq.set(+$event)"
                  >
                    @for (n of seqs; track n) {
                      <option [value]="n" [selected]="n === seq()">Installment {{ n }}</option>
                    }
                  </select>
                </ui-form-field>
                <p class="text-sm text-fg-muted">Due dates come from each class's plan.</p>
              }
              <ui-form-field label="Issue date" for="gen-issue" hint="Printed on the challan">
                <ui-date-picker id="gen-issue" [(ngModel)]="issue" />
              </ui-form-field>
            </div>
          </ui-card>
          <div class="mt-5 flex justify-end">
            <button
              uiButton
              iconRight="arrow-right"
              [disabled]="kind() === 'monthly' && !month()"
              (click)="step.set(1)"
            >
              Choose classes
            </button>
          </div>

          @if (store.batches().length) {
            <section class="mt-8" aria-labelledby="recent-h">
              <h2 id="recent-h" class="mb-3 text-base font-semibold text-fg">Recent runs</h2>
              <ui-card flush>
                <ul class="divide-y divide-border">
                  @for (b of store.batches().slice(0, 8); track b.id) {
                    <li class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm">
                      <span class="min-w-32 font-medium text-fg">{{ text(b.period_label) }}</span>
                      <span class="text-fg-muted">{{ b.created_at | date: 'MMM d, h:mm a' }}</span>
                      <span class="tabular-nums text-fg-muted">
                        {{ b.total_invoices }}
                        {{ b.total_invoices === 1 ? 'invoice' : 'invoices' }} ·
                        {{ b.total_net_minor | money }}
                      </span>
                      <ui-badge [tone]="tone(b.status)" class="ml-auto">{{ b.status }}</ui-badge>
                      <a
                        uiButton
                        variant="link"
                        size="sm"
                        routerLink="/fees/invoices"
                        [queryParams]="{ batch: b.id }"
                      >
                        View
                      </a>
                    </li>
                  }
                </ul>
              </ui-card>
            </section>
          }
        }

        @case (1) {
          <ui-card>
            <label
              class="flex items-center gap-2 border-b border-border pb-3 text-sm font-medium text-fg"
            >
              <input type="checkbox" uiCheckbox [checked]="allClasses()" (change)="toggleAll()" />
              All classes ({{ store.classes().length }})
            </label>
            <ul class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              @for (c of store.classes(); track c.id) {
                <li class="rounded-lg border border-border p-3">
                  <label class="flex items-center gap-2 text-sm font-medium text-fg">
                    <input
                      type="checkbox"
                      uiCheckbox
                      [checked]="classes().has(c.id)"
                      (change)="toggleClass(c.id)"
                    />
                    {{ c.name }}
                  </label>
                  @if (classes().has(c.id) && sectionsOf(c.id).length > 1) {
                    <div
                      class="mt-2 flex flex-wrap gap-1 pl-6"
                      role="group"
                      [attr.aria-label]="c.name + ' sections'"
                    >
                      @for (s of sectionsOf(c.id); track s.id) {
                        <button
                          type="button"
                          class="rounded-md border px-2 py-0.5 text-xs transition"
                          [class]="
                            !excluded().has(s.id)
                              ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200'
                              : 'border-border text-fg-subtle'
                          "
                          [attr.aria-pressed]="!excluded().has(s.id)"
                          (click)="toggleSection(s.id)"
                        >
                          {{ s.name }}
                        </button>
                      }
                    </div>
                  }
                </li>
              }
            </ul>
          </ui-card>
          <div class="mt-5 flex justify-between gap-2">
            <button uiButton variant="ghost" icon="arrow-left" (click)="step.set(0)">Back</button>
            <button
              uiButton
              iconRight="arrow-right"
              [disabled]="!classes().size"
              [loading]="store.busy()"
              (click)="preview()"
            >
              Preview
            </button>
          </div>
        }

        @case (2) {
          @if (store.preview(); as p) {
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ui-stat-card label="Invoices to issue" [value]="'' + p.invoices" icon="file-text" />
              <ui-stat-card
                label="Net total"
                [value]="money(p.net_minor)"
                icon="wallet"
                tone="success"
              />
              <ui-stat-card
                label="Discounts"
                [value]="money(p.discount_minor)"
                icon="trending-down"
                tone="info"
              />
              <ui-stat-card
                label="Skipped"
                [value]="'' + p.skipped.length"
                icon="warning"
                [tone]="p.skipped.length ? 'warning' : 'primary'"
              />
            </div>
            <p class="mt-3 text-sm text-fg-muted">
              {{ text(p.period_label) }} · {{ p.students }} enrolled
              {{ p.students === 1 ? 'student' : 'students' }} in scope
              @if (p.already_invoiced) {
                · {{ p.already_invoiced }} already invoiced (left as they are)
              }
            </p>
            @if (p.classes.length) {
              <ui-card flush class="mt-4">
                <table class="w-full text-sm">
                  <caption class="sr-only">
                    Totals per class
                  </caption>
                  <thead>
                    <tr
                      class="border-b border-border bg-surface-2 text-left text-xs font-medium text-fg-muted"
                    >
                      <th scope="col" class="px-4 py-2.5">Class</th>
                      <th scope="col" class="px-4 py-2.5 text-right">Invoices</th>
                      <th scope="col" class="hidden px-4 py-2.5 text-right sm:table-cell">Gross</th>
                      <th scope="col" class="hidden px-4 py-2.5 text-right sm:table-cell">
                        Discounts
                      </th>
                      <th scope="col" class="px-4 py-2.5 text-right">Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of p.classes; track c.class_id) {
                      <tr class="border-b border-border last:border-0">
                        <th scope="row" class="px-4 py-2.5 text-left font-medium text-fg">
                          {{ store.className()(c.class_id) }}
                        </th>
                        <td class="px-4 py-2.5 text-right tabular-nums">{{ c.invoices }}</td>
                        <td
                          class="hidden px-4 py-2.5 text-right tabular-nums text-fg-muted sm:table-cell"
                        >
                          {{ c.gross_minor | money }}
                        </td>
                        <td
                          class="hidden px-4 py-2.5 text-right tabular-nums text-fg-muted sm:table-cell"
                        >
                          {{ c.discount_minor | money }}
                        </td>
                        <td class="px-4 py-2.5 text-right font-medium tabular-nums text-fg">
                          {{ c.net_minor | money }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </ui-card>
            }
            @if (p.skipped.length) {
              <details class="mt-4 rounded-lg border border-border bg-surface p-4">
                <summary class="cursor-pointer text-sm font-medium text-fg">
                  {{ p.skipped.length }} {{ p.skipped.length === 1 ? 'student' : 'students' }} won't
                  be invoiced
                </summary>
                <ul class="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                  @for (s of p.skipped; track s.student_id) {
                    <li class="flex justify-between gap-2 rounded bg-surface-2 px-2 py-1">
                      <span class="truncate text-fg">{{ s.student_name }}</span>
                      <span class="shrink-0 text-fg-muted">{{ reason(s.reason) }}</span>
                    </li>
                  }
                </ul>
              </details>
            }
            <div class="mt-5 flex justify-between gap-2">
              <button uiButton variant="ghost" icon="arrow-left" (click)="step.set(1)">Back</button>
              <button uiButton [disabled]="!p.invoices" [loading]="store.busy()" (click)="run()">
                Generate {{ p.invoices }} {{ p.invoices === 1 ? 'invoice' : 'invoices' }}
              </button>
            </div>
          }
        }

        @case (3) {
          <ui-card>
            @if (store.batch(); as b) {
              @if (store.running()) {
                <div class="flex flex-col items-center gap-3 py-10 text-center" role="status">
                  <ui-spinner />
                  <p class="font-medium text-fg">Generating {{ text(b.period_label) }} invoices…</p>
                  <p class="text-sm text-fg-muted">
                    You can leave this page; the run continues in the background.
                  </p>
                  @if (store.pollError()) {
                    <button uiButton variant="outline" size="sm" (click)="store.resumePolling()">
                      Check again
                    </button>
                  }
                </div>
              } @else if (b.status === 'done') {
                <ui-empty-state
                  icon="circle-check"
                  [title]="
                    b.total_invoices +
                    ' ' +
                    (b.total_invoices === 1 ? 'invoice' : 'invoices') +
                    ' issued'
                  "
                  [description]="
                    text(b.period_label) +
                    ' · ' +
                    money(b.total_net_minor) +
                    (b.skipped.length ? ' · ' + b.skipped.length + ' skipped' : '')
                  "
                >
                  <div class="flex flex-wrap justify-center gap-2">
                    <a uiButton routerLink="/fees/invoices" [queryParams]="{ batch: b.id }"
                      >View invoices</a
                    >
                    <button uiButton variant="outline" (click)="again()">Generate another</button>
                  </div>
                </ui-empty-state>
              } @else {
                <ui-empty-state
                  icon="circle-alert"
                  title="Generation failed"
                  [description]="b.error ?? 'Run it again; issued invoices are kept.'"
                >
                  <button uiButton variant="outline" (click)="again()">Start over</button>
                </ui-empty-state>
              }
            }
          </ui-card>
        }
      }
    }
  `,
})
export class GeneratePage {
  protected readonly store = inject(GenerateStore);
  private readonly moneyPipe = inject(MoneyPipe);
  protected readonly steps = [
    { label: 'Period' },
    { label: 'Classes' },
    { label: 'Preview' },
    { label: 'Generate' },
  ];
  protected readonly kinds: { value: PeriodKind; label: string }[] = [
    { value: 'monthly', label: 'Monthly' },
    { value: 'installment', label: 'Installment' },
  ];
  protected readonly seqs = Array.from({ length: 12 }, (_, i) => i + 1);
  protected readonly step = signal(0);
  protected readonly kind = signal<PeriodKind>('monthly');
  protected readonly month = signal('');
  protected readonly seq = signal(1);
  protected due = '';
  protected issue = todayIso();
  protected readonly classes = signal(new Set<string>());
  /** Sections left out of a chosen class. */
  protected readonly excluded = signal(new Set<string>());
  protected readonly error = signal<string | null>(null);

  protected readonly allClasses = computed(
    () => this.store.classes().length > 0 && this.classes().size === this.store.classes().length,
  );

  constructor() {
    // Default the month and select every class whenever the year's data arrives.
    effect(() => {
      const months = this.store.months();
      const cls = this.store.classes();
      untracked(() => {
        this.month.set(defaultMonth(months, todayIso()));
        this.classes.set(new Set(cls.map((c) => c.id)));
        this.excluded.set(new Set());
        this.step.set(0);
      });
    });
  }

  protected text = periodText;

  protected money(minor: number): string {
    return this.moneyPipe.transform(minor);
  }

  protected tone(status: string) {
    return status === 'done' ? 'success' : statusTone(status);
  }

  protected reason(r: string): string {
    return SKIP_REASON[r] ?? r;
  }

  protected sectionsOf(classId: string) {
    return this.store.sections().filter((s) => s.class_id === classId);
  }

  protected toggleAll(): void {
    this.classes.set(
      this.allClasses() ? new Set() : new Set(this.store.classes().map((c) => c.id)),
    );
  }

  protected toggleClass(id: string): void {
    this.classes.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  protected toggleSection(id: string): void {
    this.excluded.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  /** Whole classes go as class_ids; with any section left out, the scope becomes the chosen sections. */
  private scope(): { classIds: string[]; sectionIds: string[] } {
    const chosen = [...this.classes()];
    const partial = chosen.some((c) => this.sectionsOf(c).some((s) => this.excluded().has(s.id)));
    if (!partial) return { classIds: this.allClasses() ? [] : chosen, sectionIds: [] };
    return {
      classIds: chosen,
      sectionIds: chosen.flatMap((c) =>
        this.sectionsOf(c)
          .filter((s) => !this.excluded().has(s.id))
          .map((s) => s.id),
      ),
    };
  }

  private period(): InvoicePeriod {
    return this.kind() === 'monthly'
      ? {
          kind: 'monthly',
          month: this.month(),
          issue_date: this.issue || undefined,
          due_date: this.due || undefined,
        }
      : { kind: 'installment', installment_seq: this.seq(), issue_date: this.issue || undefined };
  }

  protected async preview(): Promise<void> {
    this.error.set(null);
    const { classIds, sectionIds } = this.scope();
    try {
      await this.store.computePreview(this.period(), classIds, sectionIds);
      this.step.set(2);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        INVOICE_ERRORS[p.code] ??
          p.errors?.[0]?.message ??
          p.detail ??
          'Could not compute the preview.',
      );
      if (
        p.errors?.some((x) =>
          ['month', 'installment_seq', 'issue_date', 'due_date'].includes(x.field),
        )
      )
        this.step.set(0);
    }
  }

  protected async run(): Promise<void> {
    this.error.set(null);
    try {
      await this.store.run();
      this.step.set(3);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        INVOICE_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail ?? 'Could not start the run.',
      );
    }
  }

  protected again(): void {
    this.store.reset();
    this.step.set(0);
  }
}
