import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { UiIcon } from '../../shared/ui/icon/icon';

/**
 * Split-screen layout for every signed-out page (login, sign-up, password reset).
 * Brand panel on the left (lg+), the page's form projected on the right.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
    >
      <section
        class="relative hidden overflow-hidden bg-primary-700 p-12 text-white lg:flex lg:flex-col lg:justify-between"
        aria-hidden="true"
      >
        <div
          class="absolute inset-0 opacity-40"
          style="
            background:
              radial-gradient(60% 50% at 20% 10%, var(--primary-400) 0%, transparent 70%),
              radial-gradient(50% 40% at 90% 80%, var(--primary-500) 0%, transparent 70%);
          "
        ></div>
        <div class="relative flex items-center gap-3">
          <span
            class="flex size-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur"
          >
            <ui-icon name="graduation-cap" [size]="22" />
          </span>
          <span class="text-lg font-semibold">Campus OS</span>
        </div>
        <div class="relative max-w-md">
          <h2 class="text-3xl leading-tight font-semibold tracking-tight">{{ headline() }}</h2>
          <p class="mt-4 text-primary-100">{{ tagline() }}</p>
          <ul class="mt-10 flex flex-col gap-3 text-sm text-primary-100">
            @for (point of points(); track point) {
              <li class="flex items-start gap-2.5">
                <span
                  class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/15"
                >
                  <ui-icon name="check" [size]="12" />
                </span>
                {{ point }}
              </li>
            }
          </ul>
        </div>
        <p class="relative text-xs text-primary-200">© 2026 Campus OS</p>
      </section>

      <main class="flex items-center justify-center bg-bg px-4 py-12 sm:px-8">
        <div class="w-full" [class]="wide() ? 'max-w-lg' : 'max-w-sm'">
          <div class="mb-8 lg:hidden">
            <span
              class="flex size-10 items-center justify-center rounded-xl bg-primary-600 text-white"
            >
              <ui-icon name="graduation-cap" [size]="22" />
            </span>
          </div>
          <ng-content />
        </div>
      </main>
    </div>
  `,
})
export class AuthLayout {
  readonly headline = input('Run your whole school from one calm, fast workspace.');
  readonly tagline = input(
    'Admissions, attendance, timetables, exams, fees and payroll, with live dashboards for every role.',
  );
  readonly points = input<readonly string[]>([
    'Fee collection with receipts, discounts and defaulter tracking',
    'Attendance, timetables, exams and report cards',
    'Portals for teachers, parents and students',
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
