import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContext } from '../../core/auth/tenant-context';
import { CsvExport } from '../../shared/data/csv-export';
import {
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  type IconName,
} from '../../shared/ui';

interface ReportLink {
  title: string;
  description: string;
  icon: IconName;
  link: string;
  permissions: string[];
}

interface ReportGroup {
  title: string;
  items: ReportLink[];
}

/** Every report in the product, grouped by area, filtered to what the signed-in user may open. */
const GROUPS: ReportGroup[] = [
  {
    title: 'Students and attendance',
    items: [
      {
        title: 'Student list',
        description: 'Search and filter every student; export the list as CSV.',
        icon: 'users',
        link: '/students',
        permissions: ['students.student.view'],
      },
      {
        title: 'Monthly attendance register',
        description: 'Present, absent and late for a class, day by day.',
        icon: 'calendar-check',
        link: '/attendance/register',
        permissions: ['attendance.student.view'],
      },
      {
        title: 'Staff attendance',
        description: 'Who came in, late arrivals and absences for any day.',
        icon: 'user-check',
        link: '/attendance/staff',
        permissions: ['attendance.staff.view', 'attendance.staff.manage'],
      },
      {
        title: 'Leave balances',
        description: 'Leave taken and remaining for every employee.',
        icon: 'calendar',
        link: '/leave/balances',
        permissions: ['hr.leave.manage', 'hr.leave.approve'],
      },
    ],
  },
  {
    title: 'Exams and results',
    items: [
      {
        title: 'Exam results',
        description: 'Class results, positions and report cards for each exam.',
        icon: 'graduation-cap',
        link: '/exams',
        permissions: ['exams.exam.view'],
      },
      {
        title: 'Combined results',
        description: 'Term or year results that combine several exams.',
        icon: 'trophy',
        link: '/exams/combined',
        permissions: ['exams.results.view', 'exams.results.manage'],
      },
    ],
  },
  {
    title: 'Fees',
    items: [
      {
        title: 'Defaulters',
        description: 'Students with overdue fees, how much and for how long.',
        icon: 'warning',
        link: '/fees/defaulters',
        permissions: ['fees.invoice.view'],
      },
      {
        title: 'Invoices',
        description: 'Every invoice with its status; export with your filters.',
        icon: 'file-text',
        link: '/fees/invoices',
        permissions: ['fees.invoice.view'],
      },
      {
        title: 'Payments received',
        description: 'Collections by date, mode and cashier; export as CSV.',
        icon: 'receipt',
        link: '/fees/payments',
        permissions: ['fees.invoice.view', 'fees.payment.create'],
      },
    ],
  },
  {
    title: 'Finance',
    items: [
      {
        title: 'Profit & loss, balance sheet, cash flow',
        description: 'Financial statements for any period.',
        icon: 'chart',
        link: '/accounts/reports',
        permissions: ['accounts.ledger.view'],
      },
      {
        title: 'Trial balance',
        description: 'Debits and credits of every account on a date.',
        icon: 'scale',
        link: '/accounts/trial-balance',
        permissions: ['accounts.ledger.view'],
      },
      {
        title: 'General ledger',
        description: 'Every posting to an account, with running balance.',
        icon: 'book-open',
        link: '/accounts/ledger',
        permissions: ['accounts.ledger.view'],
      },
      {
        title: 'Budgets',
        description: 'Budget against actual spending by account.',
        icon: 'percent',
        link: '/accounts/budgets',
        permissions: ['accounts.ledger.view'],
      },
      {
        title: 'Payroll runs',
        description: 'Monthly salary sheets, deductions and net pay.',
        icon: 'wallet',
        link: '/payroll/runs',
        permissions: ['payroll.run.view'],
      },
    ],
  },
];

/** `/reports` — the school's report hub (M23). */
@Component({
  selector: 'app-reports-page',
  imports: [RouterLink, UiButton, UiCard, UiEmptyState, UiIcon, UiPageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Reports"
      description="Every report in one place. Open one to filter it, print it or export it."
    />

    @if (canExport().length) {
      <ui-card class="mb-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-semibold text-fg">Quick exports</h2>
            <p class="text-fg-muted">
              Download the whole list as a CSV file for Excel or Google Sheets.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            @for (e of canExport(); track e.path) {
              <button
                uiButton
                variant="outline"
                icon="download"
                [loading]="csv.busy() === e.path"
                (click)="download(e.path, e.name)"
              >
                {{ e.label }}
              </button>
            }
          </div>
        </div>
      </ui-card>
    }

    @for (g of groups(); track g.title) {
      <section class="mb-6" [attr.aria-label]="g.title">
        <h2 class="mb-3 text-sm font-semibold tracking-wide text-fg-muted uppercase">
          {{ g.title }}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          @for (r of g.items; track r.link) {
            <a
              [routerLink]="r.link"
              class="group flex items-start gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-primary-300 hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                class="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-50 text-primary-700 group-hover:bg-surface"
              >
                <ui-icon [name]="r.icon" [size]="20" />
              </span>
              <span class="min-w-0">
                <span class="block font-medium text-fg">{{ r.title }}</span>
                <span class="mt-0.5 block text-fg-muted">{{ r.description }}</span>
              </span>
            </a>
          }
        </div>
      </section>
    } @empty {
      <ui-card>
        <ui-empty-state
          icon="chart"
          title="No reports for your role"
          description="Ask the school owner if you need access to a report."
        />
      </ui-card>
    }
  `,
})
export class ReportsPage {
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContext);
  protected readonly csv = inject(CsvExport);

  protected readonly groups = computed(() =>
    GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((i) => this.auth.canAny(i.permissions)),
    })).filter((g) => g.items.length),
  );

  protected readonly canExport = computed(() =>
    [
      {
        label: 'All students',
        path: '/students/export.csv',
        name: 'students',
        perm: 'students.student.export',
      },
      {
        label: 'Fee defaulters',
        path: '/fee-defaulters/export.csv',
        name: 'fee-defaulters',
        perm: 'fees.invoice.view',
      },
    ].filter((e) => this.auth.canAny([e.perm])),
  );

  protected download(path: string, name: string): void {
    void this.csv.download({
      path,
      name,
      params: { branch_id: this.ctx.branchId() ?? undefined },
      demo: () => [['Demo mode: exports need the API']],
    });
  }
}
