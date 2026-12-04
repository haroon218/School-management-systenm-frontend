import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { toProblem } from '../../core/http/api.models';
import { UiButton, UiCheckbox, UiFormField, UiIcon, UiInput } from '../../shared/ui';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, UiButton, UiCheckbox, UiFormField, UiIcon, UiInput],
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
      const p = toProblem(e);
      this.error.set(
        p.code === 'invalid_credentials' || p.status === 401
          ? 'Incorrect email/phone or password.'
          : (p.detail ?? 'Sign in failed. Please try again.'),
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected async demo(): Promise<void> {
    this.auth.loginDemo();
    await this.goNext();
  }

  private goNext() {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') ?? '/dashboard';
    return this.router.navigateByUrl(returnUrl);
  }
}
