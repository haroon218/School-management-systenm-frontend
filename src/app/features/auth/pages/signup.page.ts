import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toE164 } from '../../../shared/utils/phone';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  catchError,
  concat,
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  map,
  of,
  switchMap,
} from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { ToastService } from '../../../shared/ui/toast/toast';
import { UiButton, UiFormField, UiIcon, UiInput, UiSelect, UiSpinner } from '../../../shared/ui';
import { AuthAlert, AuthLayout } from '../auth-layout';
import { AuthApi, PlanCode, SLUG_PATTERN, slugify } from '../data-access/auth.api';
import {
  REGIONS,
  countryName,
  currencies,
  currencyLabel,
  guessRegion,
  timeZones,
} from '../data-access/regions';

type SlugState = 'idle' | 'checking' | 'available' | 'invalid' | 'reserved' | 'taken' | 'unknown';
type Field =
  | 'school_name'
  | 'slug'
  | 'owner_name'
  | 'email'
  | 'phone'
  | 'password'
  | 'country'
  | 'currency'
  | 'timezone';

const STEPS = [
  { title: 'Your school', fields: ['school_name', 'slug'] },
  { title: 'Your account', fields: ['owner_name', 'email', 'phone', 'password'] },
  { title: 'Region & plan', fields: ['country', 'currency', 'timezone'] },
] as const satisfies readonly { title: string; fields: readonly Field[] }[];

const PLANS: readonly { code: PlanCode; name: string; blurb: string; price: string }[] = [
  {
    code: 'trial',
    name: 'Free trial',
    blurb: 'Everything you need to start, up to 200 students.',
    price: 'Free for 30 days',
  },
  {
    code: 'starter',
    name: 'Starter',
    blurb: 'One campus, up to 500 students, SMS alerts.',
    price: '$49 / month after trial',
  },
  {
    code: 'growth',
    name: 'Growth',
    blurb: 'Up to 5 campuses, exams, payroll, transport.',
    price: '$149 / month after trial',
  },
];

/**
 * /signup — three-step wizard that creates a school (tenant) and signs the owner in.
 * Backend: POST /public/signup (one transaction), GET /public/slug-available (live check).
 */
@Component({
  selector: 'app-signup-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthLayout,
    AuthAlert,
    UiButton,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './signup.page.html',
})
export class SignupPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Where the school's public links live (this site). */
  protected readonly host = typeof location === 'undefined' ? '' : location.host;
  protected readonly steps = STEPS;
  protected readonly plans = PLANS;
  protected readonly regions = REGIONS;
  protected readonly timeZones = timeZones();
  protected readonly currencies = currencies();
  protected readonly countryName = countryName;
  protected readonly currencyLabel = currencyLabel;

  protected readonly step = signal(0);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly plan = signal<PlanCode>('trial');
  /** Server-side errors per field (cleared when the field changes). */
  private readonly serverErrors = signal<Partial<Record<Field, string>>>({});
  /** Once the user edits the slug by hand we stop deriving it from the school name. */
  private slugTouchedByUser = false;

  private readonly region = guessRegion();

  /** Accepts numbers as people type them (0300…) and stores them in international form. */
  protected normalizePhone(): void {
    const c = this.form.controls.phone;
    c.setValue(toE164(c.value ?? ''));
  }
  protected readonly form = this.fb.group({
    school_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(SLUG_PATTERN)]],
    owner_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    phone: ['', [Validators.pattern(/^\+[1-9]\d{6,14}$/)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    country: [this.region.country, Validators.required],
    currency: [this.region.currency, Validators.required],
    timezone: [this.region.timezone, Validators.required],
  });

  /** Live slug availability (debounced; ignores stale responses via switchMap). */
  protected readonly slugState = toSignal(
    this.form.controls.slug.valueChanges.pipe(
      map((v) => v.trim().toLowerCase()),
      debounceTime(350),
      distinctUntilChanged(),
      switchMap((slug) => {
        if (!slug) return of<SlugState>('idle');
        if (!SLUG_PATTERN.test(slug)) return of<SlugState>('invalid');
        return concat(
          of<SlugState>('checking'),
          this.api.checkSlug(slug).pipe(
            map((r): SlugState => (r.available ? 'available' : (r.reason ?? 'taken'))),
            catchError(() => of<SlugState>('unknown')), // offline / API down: the server re-checks on submit
          ),
        );
      }),
    ),
    { initialValue: 'idle' as SlugState },
  );

  protected readonly slugBlocked = computed(() => {
    const s = this.slugState();
    return s === 'taken' || s === 'reserved' || s === 'checking';
  });

  constructor() {
    this.form.controls.school_name.valueChanges.subscribe((name) => {
      if (!this.slugTouchedByUser) this.form.controls.slug.setValue(slugify(name));
    });
    this.form.controls.country.valueChanges.subscribe((code) => {
      const r = REGIONS.find((x) => x.country === code);
      if (r) this.form.patchValue({ currency: r.currency, timezone: r.timezone });
    });
    this.form.valueChanges.subscribe(() => {
      if (Object.keys(this.serverErrors()).length) this.serverErrors.set({});
    });
  }

  protected onSlugInput(): void {
    this.slugTouchedByUser = true;
  }

  protected fieldError(name: Field): string | null {
    const server = this.serverErrors()[name];
    if (server) return server;
    const c = this.form.controls[name];
    if (name === 'slug' && c.valid) {
      const s = this.slugState();
      if (s === 'taken') return 'This address is already taken.';
      if (s === 'reserved') return 'This address is reserved. Please choose another.';
    }
    if (!c.touched || c.valid) return null;
    if (c.hasError('required')) return REQUIRED[name];
    if (c.hasError('email')) return 'Enter a valid email address.';
    if (c.hasError('minlength'))
      return name === 'password' ? 'Use at least 8 characters.' : 'Too short.';
    if (c.hasError('maxlength')) return 'Too long.';
    if (c.hasError('pattern'))
      return name === 'phone'
        ? 'Enter a mobile number, e.g. 0300 1234567 or +923001234567.'
        : 'Use 3–40 lowercase letters, numbers or hyphens.';
    return 'Invalid value.';
  }

  protected next(): void {
    if (!this.stepValid(this.step())) return;
    this.step.update((s) => Math.min(s + 1, STEPS.length - 1));
  }

  protected back(): void {
    this.error.set(null);
    this.step.update((s) => Math.max(s - 1, 0));
  }

  protected goTo(i: number): void {
    // Only allow jumping back, or forward over steps that are already valid.
    for (let s = 0; s < i; s++) if (!this.stepValid(s)) return this.step.set(s);
    this.step.set(i);
  }

  protected async submit(): Promise<void> {
    for (let s = 0; s < STEPS.length; s++) {
      if (!this.stepValid(s)) return this.step.set(s);
    }
    this.loading.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    try {
      const res = await firstValueFrom(
        this.api.signup({
          ...v,
          slug: v.slug.trim().toLowerCase(),
          email: v.email.trim(),
          phone: v.phone.trim() || undefined,
          plan_code: this.plan(),
        }),
      );
      await this.auth.startSession(res);
      this.toast.success(`Welcome to EDVORA!`, `${res.tenant.name} is ready. Let's set it up.`);
      await this.router.navigateByUrl('/dashboard');
    } catch (e) {
      this.handleError(e);
    } finally {
      this.loading.set(false);
    }
  }

  private stepValid(i: number): boolean {
    const fields = STEPS[i].fields;
    fields.forEach((f) => this.form.controls[f].markAsTouched());
    const ok = fields.every((f) => this.form.controls[f].valid && !this.serverErrors()[f]);
    return ok && !(i === 0 && this.slugBlocked());
  }

  private handleError(e: unknown): void {
    const p = toProblem(e);
    const fieldFor: Record<string, Field> = {
      slug_taken: 'slug',
      slug_reserved: 'slug',
      email_taken: 'email',
      phone_taken: 'phone',
    };
    const errs: Partial<Record<Field, string>> = {};
    if (fieldFor[p.code]) errs[fieldFor[p.code]] = p.detail ?? 'Already in use.';
    for (const fe of p.errors ?? []) {
      if (fe.field in this.form.controls) errs[fe.field as Field] = capitalise(fe.message);
    }
    const fields = Object.keys(errs) as Field[];
    if (fields.length) {
      this.serverErrors.set(errs);
      this.step.set(
        STEPS.findIndex((s) => (s.fields as readonly Field[]).some((f) => fields.includes(f))),
      );
      return;
    }
    this.error.set(
      p.code === 'network_error'
        ? 'Cannot reach the server. Check your connection and try again.'
        : p.status === 429
          ? 'Too many attempts. Please wait a minute and try again.'
          : (p.detail ?? 'Sign-up failed. Please try again.'),
    );
  }
}

const REQUIRED: Record<Field, string> = {
  school_name: 'Enter your school’s name.',
  slug: 'Choose a web address.',
  owner_name: 'Enter your full name.',
  email: 'Enter your email address.',
  phone: 'Enter a phone number.',
  password: 'Choose a password.',
  country: 'Select a country.',
  currency: 'Select a currency.',
  timezone: 'Select a time zone.',
};

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith('.') ? '' : '.');
}
