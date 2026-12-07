import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { UiIcon } from '../../shared/ui/icon/icon';

/**
 * Layout for every signed-out page (login, sign-up, password reset): the form in a quiet column with the logo
 * above it, and on large screens a side panel that says what EDVORA does and who signs in where.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-dvh bg-surface lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
      <div class="flex min-h-dvh flex-col px-5 py-6 sm:px-10">
        <header>
          <img src="brand/edvora-logo-compact-sm.png" alt="EDVORA" class="h-10 w-auto" />
        </header>
        <main class="flex flex-1 items-center justify-center py-10">
          <div class="w-full" [class]="wide() ? 'max-w-lg' : 'max-w-sm'">
            <ng-content />
          </div>
        </main>
        <footer class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-subtle">
          <span>© 2026 EDVORA</span>
          <span class="flex items-center gap-1"
            ><ui-icon name="lock" [size]="12" /> Encrypted connection</span
          >
        </footer>
      </div>

      <aside
        class="hidden border-l border-border bg-surface-2 px-12 py-14 lg:flex lg:flex-col lg:justify-center"
        aria-label="About EDVORA"
      >
        <p
          class="text-xs font-semibold tracking-wider text-primary-700 uppercase dark:text-primary-300"
        >
          School management
        </p>
        <h2 class="mt-3 text-[1.65rem] leading-snug font-semibold tracking-tight text-fg">
          {{ headline() }}
        </h2>
        <p class="mt-3 text-sm leading-relaxed text-fg-muted">{{ tagline() }}</p>

        <ul class="mt-8 divide-y divide-border border-y border-border">
          @for (point of points(); track point) {
            <li class="flex items-start gap-3 py-3.5 text-sm text-fg">
              <ui-icon name="check" [size]="16" class="mt-0.5 shrink-0 text-primary-600" />
              {{ point }}
            </li>
          }
        </ul>

        <div class="mt-10">
          <p class="text-xs font-semibold text-fg">Who signs in here</p>
          <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt class="text-fg-muted">School staff</dt>
            <dd class="text-fg">Owners, principals, accountants and teachers</dd>
            <dt class="text-fg-muted">Parents</dt>
            <dd class="text-fg">
              Use the
              <a href="/parent/" class="font-medium text-primary-600 hover:underline">parent app</a>
            </dd>
          </dl>
        </div>
      </aside>
    </div>
  `,
})
export class AuthLayout {
  readonly headline = input('Run your whole school from one place.');
  readonly tagline = input(
    'Admissions, attendance, timetables, exams, fees and payroll, with a dashboard for every role.',
  );
  readonly points = input<readonly string[]>([
    'Fee collection with receipts, discounts and defaulter lists',
    'Attendance, timetables, exams and report cards',
    'Reports you can filter, save and export to Excel',
  ]);
  /** Wider form column (sign-up wizard). */
  readonly wide = input(false, { transform: booleanAttribute });
}

/** Inline error banner used by the auth pages. */
@Component({
  selector: 'app-auth-alert',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'alert',
    class:
      'mt-6 flex gap-2 rounded-lg border px-3 py-2.5 text-sm ' +
      'data-[tone=danger]:border-danger/30 data-[tone=danger]:bg-danger-soft data-[tone=danger]:text-danger ' +
      'data-[tone=success]:border-success/30 data-[tone=success]:bg-success-soft data-[tone=success]:text-success',
    '[attr.data-tone]': 'tone()',
  },
  template: `
    <ui-icon
      [name]="tone() === 'danger' ? 'circle-alert' : 'circle-check'"
      [size]="18"
      class="mt-px shrink-0"
    />
    <span><ng-content /></span>
  `,
})
export class AuthAlert {
  readonly tone = input<'danger' | 'success'>('danger');
}
