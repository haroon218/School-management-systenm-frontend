import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { ToastService } from '../../../shared/ui/toast/toast';
import { UiButton, UiFormField, UiIcon, UiInput, UiSkeleton } from '../../../shared/ui';
import { AuthAlert, AuthLayout } from '../auth-layout';
import { AuthApi, type InvitePreview } from '../data-access/auth.api';
import { problemMessage } from '../../../core/http/problem';

/**
 * /accept-invite?token=… — link from the invite email. A new account chooses a password;
 * an existing account just accepts. Either way the person is signed straight in.
 */
@Component({
  selector: 'app-accept-invite-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthLayout,
    AuthAlert,
    UiButton,
    UiFormField,
    UiIcon,
    UiInput,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-layout>
      <span
        class="flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-900/30"
      >
        <ui-icon name="mail-check" [size]="24" />
      </span>

      @if (!token) {
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Invite link incomplete</h1>
        <app-auth-alert>Please open the link from your invite email again.</app-auth-alert>
        <a uiButton variant="outline" size="lg" block class="mt-6" routerLink="/login"
          >Go to sign in</a
        >
      } @else if (loading()) {
        <ui-skeleton class="mt-6 h-8 w-3/4" />
        <ui-skeleton class="mt-3 h-4 w-1/2" />
        <ui-skeleton class="mt-8 h-10" />
      } @else if (invalid()) {
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">
          This invite can't be used
        </h1>
        <app-auth-alert>{{ invalid() }}</app-auth-alert>
        <p class="mt-4 text-sm text-fg-muted">
          Ask your school administrator to send you a new invite.
        </p>
        <a uiButton variant="outline" size="lg" block class="mt-6" routerLink="/login"
          >Go to sign in</a
        >
      } @else if (preview(); as p) {
        <h1 class="mt-6 text-2xl font-semibold tracking-tight text-fg">Join {{ p.school_name }}</h1>
        <p class="mt-1.5 text-sm text-fg-muted">
          You've been invited as <span class="font-medium text-fg">{{ p.full_name }}</span>
          @if (p.email) {
            ({{ p.email }})
          }
        </p>

        @if (error(); as err) {
          <app-auth-alert>{{ err }}</app-auth-alert>
        }

        <form [formGroup]="form" (ngSubmit)="accept()" class="mt-6 flex flex-col gap-4" novalidate>
          @if (p.needs_password) {
            <ui-form-field
              label="Choose a password"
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
              />
            </ui-form-field>
          } @else {
            <p class="rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted">
              You already have an account. Accept to add {{ p.school_name }} to it; you'll sign in
              with your current password.
            </p>
          }
          <button uiButton type="submit" size="lg" block [loading]="saving()">Accept invite</button>
        </form>
      }
    </app-auth-layout>
  `,
})
export class AcceptInvitePage {
  private readonly api = inject(AuthApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', [Validators.minLength(8), Validators.maxLength(128)]],
    confirm: [''],
  });
  protected readonly preview = signal<InvitePreview | null>(null);
  protected readonly loading = signal(true);
  protected readonly invalid = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  constructor() {
    if (this.token) void this.loadPreview(this.token);
  }

  private async loadPreview(token: string): Promise<void> {
    try {
      const p = await firstValueFrom(this.api.previewInvite(token));
      this.preview.set(p);
      if (p.needs_password) {
        this.form.controls.password.addValidators(Validators.required);
        this.form.controls.confirm.addValidators(Validators.required);
      }
    } catch (e) {
      const p = toProblem(e);
      this.invalid.set(
        p.code === 'network_error'
          ? 'Cannot reach the server. Check your connection and reload the page.'
          : (p.detail ?? 'This invite link is invalid, expired or was cancelled.'),
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected passwordError(): string | null {
    const c = this.form.controls.password;
    if (!c.touched || c.valid) return null;
    if (c.hasError('required')) return 'Choose a password.';
    if (c.hasError('minlength')) return 'Use at least 8 characters.';
    return 'Use at most 128 characters.';
  }

  protected confirmError(): string | null {
    const c = this.form.controls.confirm;
    if (!c.touched) return null;
    if (c.hasError('required')) return 'Re-enter the password.';
    return c.value !== this.form.controls.password.value ? 'Passwords don’t match.' : null;
  }

  protected async accept(): Promise<void> {
    const p = this.preview();
    if (!p || !this.token) return;
    this.form.markAllAsTouched();
    const { password, confirm } = this.form.getRawValue();
    if (p.needs_password && (this.form.invalid || password !== confirm)) return;

    this.saving.set(true);
    this.error.set(null);
    try {
      const tokens = await firstValueFrom(
        this.api.acceptInvite(this.token, p.needs_password ? password : undefined),
      );
      await this.auth.startSession(tokens);
      this.toast.success(`Welcome to ${p.school_name}`);
      await this.router.navigateByUrl('/');
    } catch (e) {
      const prob = toProblem(e);
      if (prob.code === 'invalid_invite')
        this.invalid.set(prob.detail ?? 'This invite has expired.');
      else
        this.error.set(
          prob.code === 'network_error'
            ? 'Cannot reach the server. Check your connection and try again.'
            : problemMessage(prob, { fallback: 'Something went wrong. Please try again.' }),
        );
    } finally {
      this.saving.set(false);
    }
  }
}
