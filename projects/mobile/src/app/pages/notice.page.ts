import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonNote,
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
          <ion-back-button defaultHref="/tabs/notices" />
        </ion-buttons>
        <ion-title>Notice</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (error(); as err) {
        <m-error title="Couldn't open the notice" [message]="err" (retry)="load()" />
      } @else if (notice(); as n) {
        <h1 class="title">{{ n.title }}</h1>
        <ion-note
          >{{ n.published_at | date: 'd MMM y, h:mm a' }} · {{ n.created_by_name }}</ion-note
        >
        <p class="body">{{ n.body }}</p>
        @if (n.requires_ack) {
          @if (n.acknowledged_at) {
            <p class="acked" data-testid="acknowledged">
              <ion-icon name="checkmark-circle" color="success" aria-hidden="true" />
              You acknowledged this on {{ n.acknowledged_at | date: 'd MMM' }}.
            </p>
          } @else {
            <ion-button expand="block" [disabled]="saving()" (click)="acknowledge(n)">
              I have read this
            </ion-button>
          }
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .title {
      font-size: 22px;
      font-weight: 700;
      margin: 0 0 6px;
    }
    .body {
      white-space: pre-wrap;
      line-height: 1.55;
      margin: 20px 0 28px;
    }
    .acked {
      display: flex;
      align-items: center;
      gap: 8px;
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
