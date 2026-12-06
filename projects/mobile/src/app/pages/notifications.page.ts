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
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { AppNotification } from '../data/family.models';

/** An icon and tone for a notification's event. */
export function notificationKind(key: string): { icon: string; tone: string } {
  if (key.startsWith('fees') || key.includes('payment') || key.includes('invoice'))
    return { icon: 'wallet-outline', tone: 'tone-success' };
  if (key.includes('homework') || key.includes('submission'))
    return { icon: 'book-outline', tone: 'tone-primary' };
  if (key.includes('attendance') || key.includes('absent'))
    return { icon: 'calendar-outline', tone: 'tone-danger' };
  if (key.includes('result') || key.includes('exam'))
    return { icon: 'ribbon-outline', tone: 'tone-warning' };
  if (key.includes('message')) return { icon: 'chatbubbles-outline', tone: 'tone-pink' };
  if (key.includes('notice')) return { icon: 'megaphone-outline', tone: 'tone-info' };
  return { icon: 'notifications-outline', tone: 'tone-medium' };
}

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
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/more" text="" />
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
        <div class="m-stack top">
          @for (n of list(); track n.id; let i = $index) {
            @let k = kindOf(n.event_key);
            <button
              type="button"
              class="m-card m-row m-rise"
              [class.unread]="!n.read_at"
              [class.read]="n.read_at"
              [style.--i]="i"
              (click)="read(n)"
              [attr.data-testid]="'alert-' + n.id"
            >
              <span class="m-chip" [class]="k.tone"
                ><ion-icon [name]="k.icon" aria-hidden="true"
              /></span>
              <span class="m-main">
                <strong>{{ n.title }}</strong>
                <span class="m-sub">{{ n.body }}</span>
                <span class="m-meta">{{ n.created_at | date: 'd MMM, h:mm a' }}</span>
              </span>
            </button>
          }
        </div>
        <div class="m-pad"></div>
      }
    </ion-content>
  `,
  styles: `
    .top {
      padding-top: 8px;
    }
    .m-row {
      align-items: flex-start;
    }
    .read {
      box-shadow: none;
      background: transparent;
      border: 1px solid var(--border);
    }
  `,
})
export class NotificationsPage implements OnInit {
  protected readonly kindOf = notificationKind;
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
