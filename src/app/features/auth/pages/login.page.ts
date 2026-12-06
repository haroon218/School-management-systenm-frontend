import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiCheckbox, UiFormField, UiIcon, UiInput } from '../../../shared/ui';
import { AuthAlert, AuthLayout } from '../auth-layout';

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthLayout,
    AuthAlert,
    UiButton,
    UiCheckbox,
    UiFormField,
    UiIcon,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
})
export class LoginPage {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly demoMode = environment.demoMode;
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = this.fb.group({
    login: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    remember: [true],
  });

  protected fieldError(name: 'login' | 'password'): string | null {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return null;
    if (c.hasError('required'))
      return name === 'login' ? 'Enter your email or phone' : 'Enter your password';
    if (c.hasError('minlength')) return 'Password must be at least 8 characters';
    return 'Invalid value';
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const { login, password } = this.form.getRawValue();
      await this.auth.login({ login, password });
      await this.goNext();
    } catch (e) {
      this.error.set(loginErrorMessage(toProblem(e)));
    } finally {
      this.loading.set(false);
    }
  }

  protected async demo(as: 'school' | 'platform' = 'school'): Promise<void> {
    // The demo session lives in this lazy chunk, not the initial bundle.
    const { DEMO_ME, DEMO_PLATFORM_ME } = await import('../../../core/auth/demo-session');
    this.auth.loginDemo(as === 'platform' ? DEMO_PLATFORM_ME : DEMO_ME);
    await this.goNext();
  }

  private goNext() {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/';
    return this.router.navigateByUrl(returnUrl);
  }
}

/** Maps backend auth error codes (docs/API_CONVENTIONS.md) to friendly copy. */
export function loginErrorMessage(p: { code: string; status: number; detail?: string }): string {
  switch (p.code) {
    case 'invalid_credentials':
      return 'Incorrect email/phone or password.';
    case 'account_locked':
      return 'Too many failed attempts. Your account is locked for 15 minutes, or reset your password.';
    case 'account_disabled':
      return 'This account has been disabled. Contact your school administrator.';
    case 'no_membership':
      return 'Your account doesn’t have access to a school yet. Ask your administrator for an invite.';
    case 'tenant_inactive':
      return 'This school’s subscription is not active. Contact the school owner.';
    case 'rate_limited':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'network_error':
      return 'Cannot reach the server. Check your connection and try again.';
    default:
      return p.status === 401
        ? 'Incorrect email/phone or password.'
        : (p.detail ?? 'Sign in failed. Please try again.');
  }
}
