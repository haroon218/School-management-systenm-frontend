import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonSpinner } from '@ionic/angular';
import { environment } from '../../environments/environment';
import { toProblem } from '../core/problem';
import { NotAParentError, Session } from '../core/session';

const ERRORS: Record<string, string> = {
  invalid_credentials: 'That email or phone and password don’t match.',
  account_locked: 'Too many tries. Wait 15 minutes and try again.',
  no_membership: 'This account isn’t linked to a school yet. Ask the school office.',
  account_disabled: 'This account has been switched off. Ask the school office.',
  tenant_inactive: 'This school’s account isn’t active.',
};

/** Sign in with the email or phone the school registered for you. */
@Component({
  selector: 'm-login-page',
  imports: [FormsModule, IonButton, IonContent, IonIcon, IonSpinner],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content [fullscreen]="true">
      <div class="page">
        <header class="m-hero brand">
          <span class="logo"
            ><img src="brand/edvora-emblem-white.png" alt="" style="width: 80%"
          /></span>
          <h1>EDVORA</h1>
          <p>Fees, attendance, homework and notices from your child’s school, in one place.</p>
          <ul class="perks" aria-hidden="true">
            <li><ion-icon name="wallet-outline" />Fees</li>
            <li><ion-icon name="calendar-outline" />Attendance</li>
            <li><ion-icon name="book-outline" />Homework</li>
          </ul>
        </header>

        <div class="m-card sheet m-rise">
          <h2>Sign in</h2>
          <p class="muted lead">Use the email or phone number the school has for you.</p>
          <form (submit)="$event.preventDefault(); submit()" novalidate>
            <label class="field">
              <span>Email or phone</span>
              <input
                name="login"
                autocomplete="username"
                inputmode="email"
                placeholder="you@example.com"
                [(ngModel)]="login"
              />
            </label>
            <label class="field">
              <span>Password</span>
              <input
                type="password"
                name="password"
                autocomplete="current-password"
                placeholder="••••••••"
                [(ngModel)]="password"
              />
            </label>
            @if (askSchool()) {
              <label class="field">
                <span>School code</span>
                <input name="school" placeholder="e.g. greenfield" [(ngModel)]="school" />
                <small class="muted">Only if you have children at more than one school.</small>
              </label>
            }

            @if (error(); as err) {
              <p class="error" role="alert">
                <ion-icon name="alert-circle-outline" aria-hidden="true" />{{ err }}
              </p>
            }

            <ion-button expand="block" type="submit" class="m-cta" [disabled]="busy()">
              @if (busy()) {
                <ion-spinner name="crescent" />
              } @else {
                Sign in
              }
            </ion-button>
          </form>

          @if (!askSchool()) {
            <button type="button" class="link" (click)="askSchool.set(true)">
              More than one school?
            </button>
          }
          <p class="hint">
            Forgot your password? Use “Forgot password” on the school’s website, or ask the office.
          </p>
          @if (demoMode) {
            <div class="or"><span>or</span></div>
            <ion-button fill="outline" expand="block" class="m-cta" (click)="demo()">
              Explore the demo
            </ion-button>
          }
        </div>
      </div>
    </ion-content>
  `,
  styleUrl: './login.page.css',
})
export class LoginPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly demoMode = environment.demoMode;
  protected login = '';
  protected password = '';
  protected school = '';
  protected readonly askSchool = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async submit(): Promise<void> {
    this.error.set(null);
    if (!this.login.trim() || !this.password) {
      this.error.set('Enter your email or phone and your password.');
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.session.login(this.login, this.password, this.school.trim());
      this.password = '';
      await this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
    } catch (e) {
      const p = toProblem(e);
      this.error.set(e instanceof NotAParentError ? e.message : (ERRORS[p.code] ?? p.detail));
    } finally {
      this.busy.set(false);
    }
  }

  protected async demo(): Promise<void> {
    this.session.startDemo();
    await this.router.navigateByUrl('/tabs/home', { replaceUrl: true });
  }
}
