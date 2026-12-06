import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  type RefresherCustomEvent,
  type ViewWillEnter,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Notice } from '../data/family.models';

/** Notices the school has sent the family, newest first. */
@Component({
  selector: 'm-notices-page',
  imports: [
    DatePipe,
    EmptyState,
    ErrorState,
    IonBadge,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    LoadingState,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Notices</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      @if (error(); as err) {
        <m-error title="Couldn't load notices" [message]="err" (retry)="load()" />
      } @else if (notices() === null) {
        <m-loading />
      } @else if (!notices()!.length) {
        <m-empty
          icon="megaphone-outline"
          title="No notices"
          message="Notices from school show up here."
        />
      } @else {
        <ion-list>
          @for (n of notices(); track n.id) {
            <ion-item
              button
              detail
              [routerLink]="['/tabs/notices', n.id]"
              [attr.data-testid]="'notice-' + n.id"
            >
              <ion-label>
                <h2 [class.unread]="!n.read_at">{{ n.title }}</h2>
                <p>{{ n.body }}</p>
                <ion-note>{{ n.published_at | date: 'd MMM' }} · {{ n.created_by_name }}</ion-note>
              </ion-label>
              @if (n.requires_ack && !n.acknowledged_at) {
                <ion-badge slot="end" color="warning">Reply needed</ion-badge>
              } @else if (!n.read_at) {
                <ion-badge slot="end">New</ion-badge>
              }
            </ion-item>
          }
        </ion-list>
      }
    </ion-content>
  `,
  styles: `
    .unread {
      font-weight: 700;
    }
  `,
})
export class NoticesPage implements ViewWillEnter {
  private readonly api = inject(FamilyApi);
  protected readonly notices = signal<Notice[] | null>(null);
  protected readonly error = signal<string | null>(null);

  /** Ionic keeps tab pages alive, so reload whenever the tab is shown (read state changes). */
  ionViewWillEnter(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.notices.set(await firstValueFrom(this.api.notices()));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async refresh(e: RefresherCustomEvent): Promise<void> {
    await this.load();
    await e.target.complete();
  }
}
