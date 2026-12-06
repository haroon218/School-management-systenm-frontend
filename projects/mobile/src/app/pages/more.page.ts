import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { FamilyApi } from '../data/family.api';
import {
  AlertController,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { Avatar } from '../components/ui';
import { Children } from '../core/children';
import { Session } from '../core/session';

/** Account, school and sign out. */
@Component({
  selector: 'm-more-page',
  imports: [Avatar, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border" [translucent]="true">
      <ion-toolbar>
        <ion-title>More</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content [fullscreen]="true">
      <ion-header collapse="condense" class="ion-no-border">
        <ion-toolbar>
          <ion-title size="large">More</ion-title>
        </ion-toolbar>
      </ion-header>
      <section class="m-hero m-card me m-rise">
        <m-avatar [name]="me()?.full_name ?? '?'" [size]="60" />
        <div>
          <strong>{{ me()?.full_name }}</strong>
          <span>{{ me()?.email || me()?.phone }}</span>
          <span class="school"
            ><ion-icon name="school-outline" aria-hidden="true" />{{ me()?.tenant?.name }}</span
          >
        </div>
      </section>

      <div class="m-section"><h3>Your children</h3></div>
      <div class="m-stack">
        @for (c of children.list() ?? []; track c.student_id) {
          <div class="m-card m-row">
            <m-avatar [name]="c.full_name" [size]="40" />
            <span class="m-main">
              <strong>{{ c.full_name }}</strong>
              <span class="m-sub">{{
                c.class_name
                  ? c.class_name + (c.section_name ? ' ' + c.section_name : '')
                  : 'Not in a class yet'
              }}</span>
            </span>
          </div>
        }
      </div>

      <div class="m-section"><h3>App</h3></div>
      <div class="m-stack">
        <a
          class="m-card m-row"
          routerLink="/tabs/more/notifications"
          data-testid="more-notifications"
        >
          <span class="m-chip tone-primary"
            ><ion-icon name="notifications-outline" aria-hidden="true"
          /></span>
          <span class="m-main"
            ><strong>Notifications</strong
            ><span class="m-sub">Payments, marks and absences</span></span
          >
          @if (unread()) {
            <span class="m-count">{{ unread() }}</span>
          }
          <ion-icon class="m-go" name="chevron-forward" aria-hidden="true" />
        </a>
        <button type="button" class="m-card m-row" (click)="signOut()">
          <span class="m-chip tone-danger"
            ><ion-icon name="log-out-outline" aria-hidden="true"
          /></span>
          <span class="m-main"><strong class="out">Sign out</strong></span>
        </button>
      </div>
      @if (session.demo()) {
        <p class="demo">You’re exploring the demo with sample data.</p>
      }
      <div class="m-pad"></div>
    </ion-content>
  `,
  styles: `
    .me {
      margin: 4px 16px 0;
      padding: 20px;
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .me div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .me strong {
      font-size: 19px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .me span {
      font-size: 13.5px;
      color: rgb(255 255 255 / 0.8);
    }
    .me .school {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      align-self: flex-start;
      padding: 5px 10px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.15);
      color: #fff;
      font-weight: 650;
      font-size: 12.5px;
    }
    .out {
      color: var(--danger);
    }
    .demo {
      text-align: center;
      font-size: 13px;
      color: var(--fg-muted);
      margin: 20px 24px 0;
    }
  `,
})
export class MorePage {
  protected readonly session = inject(Session);
  protected readonly children = inject(Children);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  protected readonly me = computed(() => this.session.me());
  private readonly api = inject(FamilyApi);
  protected readonly unread = signal(0);

  /** Ionic keeps the tab alive; refresh the count each time it shows. */
  ionViewWillEnter(): void {
    firstValueFrom(this.api.unread()).then(
      (u) => this.unread.set(u.notifications),
      () => this.unread.set(0),
    );
  }

  protected async signOut(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Sign out?',
      message: 'You’ll need your password to sign in again.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Sign out', role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') return;
    await this.session.logout();
    this.children.reset();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
