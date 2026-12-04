import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiFormField, UiIcon, UiInput } from '../../../shared/ui';
import { AuthAlert, AuthLayout } from '../auth-layout';
import { AuthApi } from '../data-access/auth.api';

/** /forgot-password — always shows the same confirmation (never reveals whether an account exists). */
@Component({
  selector: 'app-forgot-password-page',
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
      @if (sentTo(); as email) {
        <span
          class="flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30"
        >
          <ui-icon name="mail-check" [size]="24" />
        </span>
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Check your email</h1>
        <p class="mt-2 text-sm text-fg-muted">
          If an account exists for <span class="font-medium text-fg">{{ email }}</span>, we've sent
          a link to reset your password. It expires in 1 hour.
        </p>
        <a
          uiButton
          variant="outline"
          size="lg"
          block
          class="mt-8"
          routerLink="/login"
          icon="arrow-left"
          >Back to sign in</a
        >
        <p class="mt-4 text-center text-sm text-fg-muted">
          Didn't get it?
          <button
            type="button"
            class="font-medium text-primary-600 hover:underline"
            (click)="sentTo.set(null)"
          >
            Try again
          </button>
        </p>
      } @else {
        <span
          class="flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30"
        >
          <ui-icon name="key" [size]="24" />
        </span>
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Forgot your password?</h1>
        <p class="mt-1.5 text-sm text-fg-muted">
          Enter your email and we'll send you a reset link.
        </p>

        @if (error()) {
          <app-auth-alert>{{ error() }}</app-auth-alert>
        }

        <form [formGroup]="form" (ngSubmit)="submit()" class="mt-6 flex flex-col gap-4" novalidate>
          <ui-form-field label="Email" for="email" [error]="emailError()">
            <input
              uiInput
              id="email"
              type="email"
              formControlName="email"
              autocomplete="email"
              placeholder="you@school.edu"
              [attr.aria-invalid]="!!emailError()"
            />
          </ui-form-field>
          <button uiButton type="submit" size="lg" block [loading]="loading()">
            Send reset link
          </button>
        </form>
        <p class="mt-8 text-center text-sm text-fg-muted">
          Remembered it?
          <a routerLink="/login" class="font-medium text-primary-600 hover:underline">Sign in</a>
        </p>
      }
    </app-auth-layout>
  `,
})
export class ForgotPasswordPage {
  private readonly api = inject(AuthApi);
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
  });
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);

  protected emailError(): string | null {
    const c = this.form.controls.email;
    if (!c.touched || c.valid) return null;
    return c.hasError('required') ? 'Enter your email address.' : 'Enter a valid email address.';
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const email = this.form.getRawValue().email.trim();
    try {
      await firstValueFrom(this.api.forgotPassword(email));
      this.sentTo.set(email);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        p.status === 429
          ? 'Too many requests. Please wait a minute and try again.'
          : p.code === 'network_error'
            ? 'Cannot reach the server. Check your connection and try again.'
            : (p.detail ?? 'Something went wrong. Please try again.'),
      );
    } finally {
      this.loading.set(false);
    }
  }
}
