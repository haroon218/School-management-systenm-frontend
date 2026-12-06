import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonInput,
  IonItem,
  IonList,
  IonNote,
  IonSpinner,
  IonText,
} from '@ionic/angular';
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
  imports: [
    FormsModule,
    IonButton,
    IonContent,
    IonIcon,
    IonInput,
    IonItem,
    IonList,
    IonNote,
    IonSpinner,
    IonText,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content class="ion-padding">
      <div class="wrap">
        <div class="brand">
          <ion-icon name="school-outline" aria-hidden="true" />
          <h1>Campus OS</h1>
          <p class="muted">Fees, attendance, homework and notices from your child’s school.</p>
        </div>

        <form (submit)="$event.preventDefault(); submit()" novalidate>
          <ion-list lines="full" class="fields">
            <ion-item>
              <ion-input
                label="Email or phone"
                labelPlacement="stacked"
                name="login"
                autocomplete="username"
                inputmode="email"
                [(ngModel)]="login"
              />
            </ion-item>
            <ion-item>
              <ion-input
                label="Password"
                labelPlacement="stacked"
                type="password"
                name="password"
                autocomplete="current-password"
                [(ngModel)]="password"
              />
            </ion-item>
            @if (askSchool()) {
              <ion-item>
                <ion-input
                  label="School code"
                  labelPlacement="stacked"
                  name="school"
                  helperText="Only if you have children at more than one school."
                  [(ngModel)]="school"
                />
              </ion-item>
            }
          </ion-list>

          @if (error(); as err) {
            <ion-text color="danger" role="alert">
              <p class="error">{{ err }}</p>
            </ion-text>
          }

          <ion-button expand="block" type="submit" [disabled]="busy()">
            @if (busy()) {
              <ion-spinner name="crescent" />
            } @else {
              Sign in
            }
          </ion-button>
        </form>

        @if (!askSchool()) {
          <ion-button fill="clear" size="small" expand="block" (click)="askSchool.set(true)">
            More than one school?
          </ion-button>
        }
        <ion-note class="hint">
          Forgot your password? Use “Forgot password” on the school’s website, or ask the office.
        </ion-note>
        @if (demoMode) {
          <ion-button fill="outline" expand="block" class="demo" (click)="demo()">
            Explore the demo
          </ion-button>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .wrap {
      max-width: 420px;
      margin: 0 auto;
      padding-top: 12vh;
    }
    .brand {
      text-align: center;
      margin-bottom: 24px;
    }
    .brand ion-icon {
      font-size: 56px;
      color: var(--ion-color-primary);
    }
    .brand h1 {
      margin: 8px 0 4px;
      font-weight: 700;
    }
    .fields {
      margin-bottom: 16px;
      border-radius: 12px;
    }
    .error {
      margin: 0 0 12px;
      font-size: 14px;
    }
    .hint {
      display: block;
      text-align: center;
      margin-top: 16px;
      font-size: 13px;
    }
    .demo {
      margin-top: 24px;
    }
  `,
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
