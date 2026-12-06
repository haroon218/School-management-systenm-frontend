import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonHeader,
  IonIcon,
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
    IonContent,
    IonHeader,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    LoadingState,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border" [translucent]="true">
      <ion-toolbar>
        <ion-title>Notices</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content [fullscreen]="true">
      <ion-header collapse="condense" class="ion-no-border">
        <ion-toolbar>
          <ion-title size="large">Notices</ion-title>
        </ion-toolbar>
      </ion-header>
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
        <div class="m-stack top">
          @for (n of notices(); track n.id; let i = $index) {
            <a
              class="m-card m-row m-rise"
              [class.unread]="!n.read_at"
              [style.--i]="i"
              [routerLink]="['/tabs/notices', n.id]"
              [attr.data-testid]="'notice-' + n.id"
            >
              <span
                class="m-chip"
                [class]="n.requires_ack && !n.acknowledged_at ? 'tone-warning' : 'tone-primary'"
              >
                <ion-icon name="megaphone-outline" aria-hidden="true" />
              </span>
              <span class="m-main">
                <strong>{{ n.title }}</strong>
                <span class="m-sub m-clamp">{{ n.body }}</span>
                <span class="m-meta"
                  >{{ n.published_at | date: 'd MMM' }} · {{ n.created_by_name }}</span
                >
                @if (n.requires_ack && !n.acknowledged_at) {
                  <span class="m-pill tone-warning ack">Reply needed</span>
                }
              </span>
            </a>
          }
        </div>
        <div class="m-pad"></div>
      }
    </ion-content>
  `,
  styles: `
    .top {
      padding-top: 4px;
    }
    .m-row {
      align-items: flex-start;
    }
    .ack {
      align-self: flex-start;
      margin-top: 8px;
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
