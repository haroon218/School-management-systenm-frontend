import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingState } from '../components/states';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Notice } from '../data/family.models';

/** One notice; opening it marks it read, and some ask the family to acknowledge them. */
@Component({
  selector: 'm-notice-page',
  imports: [
    DatePipe,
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
          <ion-back-button defaultHref="/tabs/notices" text="" />
        </ion-buttons>
        <ion-title>Notice</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (error(); as err) {
        <m-error title="Couldn't open the notice" [message]="err" (retry)="load()" />
      } @else if (notice(); as n) {
        <article class="m-card m-rise">
          <span class="m-kicker kick"
            ><ion-icon name="megaphone-outline" aria-hidden="true" />{{ n.created_by_name }}</span
          >
          <h1 class="title">{{ n.title }}</h1>
          <span class="m-meta">{{ n.published_at | date: 'EEEE d MMMM y, h:mm a' }}</span>
          <p class="body">{{ n.body }}</p>
        </article>
        @if (n.requires_ack) {
          @if (n.acknowledged_at) {
            <p class="acked tone-success m-rise" data-testid="acknowledged">
              <ion-icon name="checkmark-circle" aria-hidden="true" />
              You acknowledged this on {{ n.acknowledged_at | date: 'd MMM' }}.
            </p>
          } @else {
            <div class="m-card ask m-rise" style="--i: 1">
              <p>The school has asked you to confirm you’ve read this.</p>
              <ion-button
                expand="block"
                class="m-cta"
                [disabled]="saving()"
                (click)="acknowledge(n)"
              >
                I have read this
              </ion-button>
            </div>
          }
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .kick {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--ion-color-primary);
    }
    .title {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.2;
      margin: 10px 0 4px;
    }
    .body {
      white-space: pre-wrap;
      line-height: 1.6;
      font-size: 15.5px;
      margin: 18px 0 4px;
    }
    .ask {
      margin-top: 14px;
    }
    .ask p {
      margin: 0 0 12px;
      font-size: 14px;
      color: var(--fg-muted);
    }
    .acked {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 14px 0 0;
      padding: 14px 16px;
      border-radius: 16px;
      font-weight: 650;
      background: var(--chip-bg);
      color: var(--chip-fg);
    }
    .acked ion-icon {
      font-size: 22px;
    }
  `,
})
export class NoticePage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  private readonly toast = inject(ToastController);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.notice.set(await firstValueFrom(this.api.notice(this.id())));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async acknowledge(n: Notice): Promise<void> {
    this.saving.set(true);
    try {
      this.notice.set(await firstValueFrom(this.api.acknowledge(n.id)));
    } catch (e) {
      const t = await this.toast.create({
        message: problemText(e),
        duration: 3000,
        color: 'danger',
      });
      await t.present();
    } finally {
      this.saving.set(false);
    }
  }
}
