import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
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
import type { ThreadSummary } from '../data/family.models';

/** Conversations with the child's teachers and the school office. */
@Component({
  selector: 'm-messages-page',
  imports: [
    DatePipe,
    EmptyState,
    ErrorState,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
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
        <ion-title>Messages</ion-title>
        <ion-buttons slot="end">
          <ion-button routerLink="/tabs/messages/new" aria-label="New message">
            <ion-icon slot="icon-only" name="create-outline" aria-hidden="true" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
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
        <ion-list>
          @for (t of threads(); track t.id) {
            <ion-item
              button
              detail
              [routerLink]="['/tabs/messages', t.id]"
              [attr.data-testid]="'thread-' + title(t)"
            >
              <ion-label>
                <h2 [class.unread]="t.unread">{{ title(t) }}</h2>
                <p>{{ t.with }}</p>
                <p>{{ t.last_sender }}: {{ t.last_message }}</p>
                <ion-note>{{ t.last_message_at | date: 'd MMM, h:mm a' }}</ion-note>
              </ion-label>
              @if (t.unread) {
                <ion-badge slot="end">{{ t.unread }}</ion-badge>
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
