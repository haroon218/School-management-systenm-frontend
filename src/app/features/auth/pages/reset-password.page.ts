import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { ToastService } from '../../../shared/ui/toast/toast';
import { UiButton, UiFormField, UiIcon, UiInput } from '../../../shared/ui';
import { AuthAlert, AuthLayout } from '../auth-layout';
import { AuthApi } from '../data-access/auth.api';
import { problemMessage } from '../../../core/http/problem';

/** /reset-password?token=… — link from the reset email. Signs out every session on success. */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthLayout,
    AuthAlert,
    UiButton,
    UiFormField,
    UiIcon,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout>
      <span
        class="flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30"
      >
        <ui-icon name="shield" [size]="24" />
      </span>
      <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Choose a new password</h1>

      @if (!token) {
        <app-auth-alert
          >This reset link is incomplete. Please use the link from your email.</app-auth-alert
        >
        <a uiButton variant="outline" size="lg" block class="mt-6" routerLink="/forgot-password"
          >Request a new link</a
        >
      } @else {
        <p class="mt-1.5 text-sm text-fg-muted">
          You'll be signed out of every device after the change.
        </p>

        @if (error(); as err) {
          <app-auth-alert>
            {{ err }}
            @if (expired()) {
              <a routerLink="/forgot-password" class="ml-1 font-medium underline"
                >Request a new link</a
              >
            }
          </app-auth-alert>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="mt-6 flex flex-col gap-4" novalidate>
          <ui-form-field
            label="New password"
            for="password"
            hint="At least 8 characters."
            [error]="passwordError()"
          >
            <div class="relative">
              <input
                uiInput
                id="password"
                formControlName="password"
                [type]="showPassword() ? 'text' : 'password'"
                autocomplete="new-password"
                class="pr-10"
                [attr.aria-invalid]="!!passwordError()"
              />
              <button
                type="button"
                class="absolute top-1/2 right-2.5 -translate-y-1/2 text-fg-subtle hover:text-fg"
                [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                (click)="showPassword.set(!showPassword())"
              >
                <ui-icon [name]="showPassword() ? 'eye-off' : 'eye'" [size]="16" />
              </button>
            </div>
          </ui-form-field>
          <ui-form-field label="Confirm password" for="confirm" [error]="confirmError()">
            <input
              uiInput
              id="confirm"
              formControlName="confirm"
              [type]="showPassword() ? 'text' : 'password'"
              autocomplete="new-password"
              [attr.aria-invalid]="!!confirmError()"
            />
          </ui-form-field>
          <button uiButton type="submit" size="lg" block [loading]="loading()">
            Update password
          </button>
        </form>
      }
    </app-auth-layout>
  `,
})
export class ResetPasswordPage {
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    confirm: ['', Validators.required],
  });
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly expired = signal(false);
  protected readonly showPassword = signal(false);

  protected passwordError(): string | null {
    const c = this.form.controls.password;
    if (!c.touched || c.valid) return null;
    if (c.hasError('required')) return 'Choose a new password.';
    if (c.hasError('minlength')) return 'Use at least 8 characters.';
    return 'Use at most 128 characters.';
  }

  protected confirmError(): string | null {
    const c = this.form.controls.confirm;
    if (!c.touched) return null;
    if (c.hasError('required')) return 'Re-enter the password.';
    return c.value !== this.form.controls.password.value ? 'Passwords don’t match.' : null;
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    const { password, confirm } = this.form.getRawValue();
    if (this.form.invalid || password !== confirm || !this.token) return;
    this.loading.set(true);
    this.error.set(null);
    this.expired.set(false);
    try {
      await firstValueFrom(this.api.resetPassword(this.token, password));
      this.toast.success('Password updated', 'Sign in with your new password.');
      await this.router.navigateByUrl('/login');
    } catch (e) {
      const p = toProblem(e);
      this.expired.set(p.code === 'invalid_reset_token');
      this.error.set(
        p.code === 'invalid_reset_token'
          ? 'This reset link is invalid or has expired.'
          : p.code === 'network_error'
            ? 'Cannot reach the server. Check your connection and try again.'
            : problemMessage(p, { fallback: 'Something went wrong. Please try again.' }),
      );
    } finally {
      this.loading.set(false);
    }
  }
}
