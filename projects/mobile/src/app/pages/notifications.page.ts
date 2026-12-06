import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { AppNotification } from '../data/family.models';

/** Alerts the school sent the family (payments, marks, absences…); tapping one marks it read. */
@Component({
  selector: 'm-notifications-page',
  imports: [
    DatePipe,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/more" />
        </ion-buttons>
        <ion-title>Notifications</ion-title>
        @if (unread()) {
          <ion-buttons slot="end">
            <ion-button (click)="readAll()">Mark all read</ion-button>
          </ion-buttons>
        }
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't load notifications" [message]="err" (retry)="load()" />
      } @else if (list() === null) {
        <m-loading />
      } @else if (!list()!.length) {
        <m-empty
          icon="notifications-outline"
          title="No notifications"
          message="Payments, marks and attendance alerts show up here."
        />
      } @else {
        <ion-list>
          @for (n of list(); track n.id) {
            <ion-item button (click)="read(n)" [attr.data-testid]="'alert-' + n.id">
              <span slot="start" class="dot" [class.on]="!n.read_at" aria-hidden="true"></span>
              <ion-label class="ion-text-wrap">
                <h2 [class.unread]="!n.read_at">{{ n.title }}</h2>
                <p>{{ n.body }}</p>
                <ion-note>{{ n.created_at | date: 'd MMM, h:mm a' }}</ion-note>
              </ion-label>
            </ion-item>
          }
        </ion-list>
      }
    </ion-content>
  `,
  styles: `
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-right: 12px;
    }
    .dot.on {
      background: var(--ion-color-primary);
    }
    .unread {
      font-weight: 700;
    }
  `,
})
export class NotificationsPage implements OnInit {
  private readonly api = inject(FamilyApi);
  protected readonly list = signal<AppNotification[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly unread = computed(() => (this.list() ?? []).some((n) => !n.read_at));

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.list.set(await firstValueFrom(this.api.notifications()));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async read(n: AppNotification): Promise<void> {
    if (n.read_at) return;
    const now = new Date().toISOString();
    this.list.update((l) => l?.map((x) => (x.id === n.id ? { ...x, read_at: now } : x)) ?? l);
    try {
      await firstValueFrom(this.api.readNotification(n.id));
    } catch {
      /* stays read on screen; the next load shows the truth */
    }
  }

  protected async readAll(): Promise<void> {
    const now = new Date().toISOString();
    this.list.update((l) => l?.map((x) => ({ ...x, read_at: x.read_at ?? now })) ?? l);
    try {
      await firstValueFrom(this.api.readAllNotifications());
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
