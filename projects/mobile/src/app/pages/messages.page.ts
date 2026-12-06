import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButton,
  IonButtons,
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
import { Avatar } from '../components/ui';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { ThreadSummary } from '../data/family.models';

/** Conversations with the child's teachers and the school office. */
@Component({
  selector: 'm-messages-page',
  imports: [
    Avatar,
    DatePipe,
    EmptyState,
    ErrorState,
    IonButton,
    IonButtons,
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
        <ion-title>Messages</ion-title>
        <ion-buttons slot="end">
          <ion-button routerLink="/tabs/messages/new" aria-label="New message">
            <ion-icon slot="icon-only" name="create-outline" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content [fullscreen]="true">
      <ion-header collapse="condense" class="ion-no-border">
        <ion-toolbar>
          <ion-title size="large">Messages</ion-title>
        </ion-toolbar>
      </ion-header>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      @if (error(); as err) {
        <m-error title="Couldn't load messages" [message]="err" (retry)="load()" />
      } @else if (threads() === null) {
        <m-loading />
      } @else if (!threads()!.length) {
        <m-empty
          icon="chatbubbles-outline"
          title="No messages yet"
          message="Write to your child's class teacher with the button at the top."
        />
      } @else {
        <div class="m-stack top">
          @for (t of threads(); track t.id; let i = $index) {
            <a
              class="m-card m-row m-rise"
              [class.unread]="t.unread"
              [style.--i]="i"
              [routerLink]="['/tabs/messages', t.id]"
              [attr.data-testid]="'thread-' + title(t)"
            >
              <m-avatar [name]="t.with || title(t)" [size]="46" />
              <span class="m-main">
                <span class="head">
                  <strong>{{ title(t) }}</strong>
                  <span class="m-meta when">{{ t.last_message_at | date: 'd MMM' }}</span>
                </span>
                <span class="m-sub">{{ t.with }}</span>
                <span class="m-sub m-clamp last">{{ t.last_sender }}: {{ t.last_message }}</span>
              </span>
              @if (t.unread) {
                <span class="m-count">{{ t.unread }}</span>
              }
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
    .head {
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .head strong {
      font-size: 15.5px;
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .when {
      margin: 0;
      white-space: nowrap;
    }
    .last {
      color: var(--fg-subtle);
    }
    .unread .head strong {
      font-weight: 800;
    }
    .unread .last {
      color: var(--fg);
    }
  `,
})
export class MessagesPage implements ViewWillEnter {
  private readonly api = inject(FamilyApi);
  protected readonly threads = signal<ThreadSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);

  ionViewWillEnter(): void {
    void this.load();
  }

  protected title(t: { subject: string; student_name: string }): string {
    return t.subject || (t.student_name ? `About ${t.student_name}` : 'Conversation');
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.threads.set(await firstValueFrom(this.api.threads()));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async refresh(e: RefresherCustomEvent): Promise<void> {
    await this.load();
    await e.target.complete();
  }
}
