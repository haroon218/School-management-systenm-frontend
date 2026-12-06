import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertController,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { Children } from '../core/children';
import { Session } from '../core/session';

/** Account, school and sign out. */
@Component({
  selector: 'm-more-page',
  imports: [
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonTitle,
    IonToolbar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>More</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list inset>
        <ion-item lines="none">
          <ion-icon slot="start" name="person-circle-outline" aria-hidden="true" />
          <ion-label>
            <h2>{{ me()?.full_name }}</h2>
            <p>{{ me()?.email || me()?.phone }}</p>
          </ion-label>
        </ion-item>
      </ion-list>
      <ion-list inset>
        <ion-list-header>School</ion-list-header>
        <ion-item lines="none">
          <ion-icon slot="start" name="school-outline" aria-hidden="true" />
          <ion-label>{{ me()?.tenant?.name }}</ion-label>
        </ion-item>
      </ion-list>
      @if (session.demo()) {
        <ion-note class="ion-padding-horizontal"
          >You’re exploring the demo with sample data.</ion-note
        >
      }
      <ion-list inset>
        <ion-item button (click)="signOut()">
          <ion-icon slot="start" name="log-out-outline" color="danger" aria-hidden="true" />
          <ion-label color="danger">Sign out</ion-label>
        </ion-item>
      </ion-list>
    </ion-content>
  `,
})
export class MorePage {
  protected readonly session = inject(Session);
  private readonly children = inject(Children);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  protected readonly me = computed(() => this.session.me());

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
