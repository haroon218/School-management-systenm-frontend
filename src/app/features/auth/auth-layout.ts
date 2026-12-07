import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { UiIcon } from '../../shared/ui/icon/icon';

/**
 * Layout for every signed-out page (login, sign-up, password reset): a brand-tinted hero with a glimpse of
 * the workspace on large screens, and the page's form in a floating card.
 */
@Component({
  selector: 'app-auth-layout',
  imports: [UiIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-hero relative isolate min-h-dvh overflow-hidden">
      <!-- Light: drifting glows and a faint grid. Decorative only. -->
      <div class="auth-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true"></div>
      <div
        class="drift pointer-events-none absolute -top-24 -left-24 -z-10 size-96 rounded-full bg-primary-400/30 blur-3xl"
        aria-hidden="true"
      ></div>
      <div
        class="drift pointer-events-none absolute -right-32 bottom-0 -z-10 size-[28rem] rounded-full bg-primary-300/20 blur-3xl"
        style="animation-delay: -8s"
        aria-hidden="true"
      ></div>

      <div
        class="mx-auto grid min-h-dvh w-full max-w-7xl grid-cols-[minmax(0,1fr)] items-center gap-10 px-4 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,auto)] lg:gap-16 lg:px-12"
      >
        <!-- Story (large screens) -->
        <section class="relative hidden text-white lg:block" aria-hidden="true">
          <img src="brand/edvora-logo-white-sm.png" alt="" style="height: 4.25rem" />
          <h2
            class="mt-12 max-w-xl text-4xl leading-[1.1] font-semibold tracking-tight xl:text-5xl"
          >
            {{ headline() }}
          </h2>
          <p class="mt-5 max-w-lg text-base leading-relaxed text-nav-muted">{{ tagline() }}</p>
          <ul class="mt-8 flex max-w-xl flex-wrap gap-2">
            @for (point of points(); track point) {
              <li
                class="glass flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-white/90"
              >
                <ui-icon name="check" [size]="12" class="text-success" />
                {{ point }}
              </li>
            }
          </ul>

          <!-- A glimpse of the workspace -->
          <div class="relative mt-14 h-64 max-w-xl">
            <div class="glass float-a absolute top-0 left-0 w-56 rounded-2xl p-4">
              <p class="flex items-center gap-1.5 text-[11px] font-medium text-white/70">
                <ui-icon name="calendar-check" [size]="13" /> Attendance today
              </p>
              <p class="mt-1 text-3xl font-semibold tracking-tight">96.4%</p>
              <div class="mt-3 flex h-10 items-end gap-1.5">
                @for (h of bars; track $index) {
                  <span
                    class="flex-1 rounded-t-sm"
                    [class]="$last ? 'bg-white' : 'bg-white/35'"
                    [style.height.%]="h"
                  ></span>
                }
              </div>
            </div>
            <div class="glass float-b absolute top-6 right-0 w-60 rounded-2xl p-4">
              <p class="flex items-center gap-1.5 text-[11px] font-medium text-white/70">
                <ui-icon name="wallet" [size]="13" /> Fees collected · Dec
              </p>
              <p class="mt-1 text-2xl font-semibold tracking-tight">PKR 4.36M</p>
              <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div class="h-full w-[78%] rounded-full bg-white"></div>
              </div>
              <p class="mt-2 flex items-center gap-1 text-[11px] text-white/70">
                <ui-icon name="trending-up" [size]="12" class="text-success" /> 78% of target
              </p>
            </div>
            <div
              class="glass float-c absolute bottom-0 left-28 flex w-72 items-center gap-3 rounded-2xl p-3.5"
            >
              <span
                class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary-700"
              >
                <ui-icon name="clock" [size]="18" />
              </span>
              <div class="min-w-0">
                <p class="text-[11px] text-white/70">Next period · 10:30</p>
                <p class="truncate text-sm font-semibold">Class 8 A · Physics</p>
              </div>
            </div>
          </div>
        </section>

        <!-- Form -->
        <main class="flex flex-col items-center">
          <div class="mb-6 lg:hidden">
            <img src="brand/edvora-logo-white-sm.png" alt="EDVORA" style="height: 3.25rem" />
          </div>
          <div
            class="rise-in w-full rounded-3xl border border-white/40 bg-surface p-6 shadow-2xl shadow-black/40 sm:p-9 dark:border-white/10"
            [class]="wide() ? 'max-w-xl' : 'max-w-md'"
          >
            <ng-content />
          </div>
          <p class="mt-6 text-xs text-nav-subtle">
            © 2026 EDVORA · Secure sign-in
            <ui-icon name="lock" [size]="11" class="inline align-[-1px]" />
          </p>
        </main>
      </div>
    </div>
  `,
})
export class AuthLayout {
  readonly headline = input('Run your whole school from one calm, fast workspace.');
  readonly tagline = input(
    'Admissions, attendance, timetables, exams, fees and payroll, with live dashboards for every role.',
  );
  readonly points = input<readonly string[]>([
    'Fees with receipts and defaulter tracking',
    'Attendance, timetables and report cards',
    'Portals for teachers and parents',
  ]);
  /** Wider form column (sign-up wizard). */
  readonly wide = input(false, { transform: booleanAttribute });

  protected readonly bars = [55, 70, 62, 80, 74, 88, 96];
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
