import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { Composer } from '../components/composer';
import { ErrorState, LoadingState } from '../components/states';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Thread } from '../data/family.models';

/** One conversation, newest at the bottom, with a reply box. */
@Component({
  selector: 'm-thread-page',
  imports: [
    Composer,
    DatePipe,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonTitle,
    IonToolbar,
    LoadingState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/messages" text="" />
        </ion-buttons>
        <ion-title>{{ title() }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content #content>
      @if (error(); as err) {
        <m-error title="Couldn't open the conversation" [message]="err" (retry)="load()" />
      } @else if (thread(); as t) {
        <p class="with">With {{ staff(t) }}</p>
        <div class="messages">
          @for (m of t.messages; track m.id) {
            <div class="bubble" [class.mine]="m.mine" data-testid="message">
              @if (!m.mine) {
                <span class="from">{{ m.sender_name }}</span>
              }
              <span class="text">{{ m.body }}</span>
              <span class="time">{{ m.created_at | date: 'd MMM, h:mm a' }}</span>
            </div>
          }
        </div>
      } @else {
        <m-loading />
      }
    </ion-content>
    @if (thread()) {
      <ion-footer>
        <ion-toolbar>
          <m-composer
            label="Reply"
            inputId="reply"
            [busy]="sending()"
            [(text)]="draft"
            (send)="send($event)"
          />
        </ion-toolbar>
      </ion-footer>
    }
  `,
  styles: `
    .with {
      display: block;
      width: fit-content;
      margin: 14px auto 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--surface-3);
      color: var(--fg-muted);
      font-size: 12.5px;
      font-weight: 650;
    }
    .messages {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 10px 14px 20px;
    }
    .bubble {
      max-width: 82%;
      align-self: flex-start;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 10px 14px 8px;
      border-radius: 20px 20px 20px 6px;
      background: var(--surface);
      box-shadow: var(--m-shadow);
      animation: m-rise 0.35s var(--m-ease) both;
    }
    .bubble.mine {
      align-self: flex-end;
      border-radius: 20px 20px 6px 20px;
      background: linear-gradient(140deg, var(--primary-500), var(--primary-700));
      color: #fff;
    }
    .from {
      font-size: 12px;
      font-weight: 750;
      color: var(--ion-color-primary);
    }
    .text {
      white-space: pre-wrap;
      line-height: 1.45;
      font-size: 15px;
    }
    .time {
      font-size: 11px;
      opacity: 0.65;
      align-self: flex-end;
    }
    ion-footer ion-toolbar {
      --background: var(--surface);
      --border-color: var(--border);
    }
  `,
})
export class ThreadPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  private readonly toast = inject(ToastController);
  private readonly content = viewChild<IonContent>('content');
  protected readonly thread = signal<Thread | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected draft = '';

  ngOnInit(): void {
    void this.load();
  }

  protected title(): string {
    const t = this.thread();
    if (!t) return 'Message';
    return t.subject || (t.student_name ? `About ${t.student_name}` : 'Conversation');
  }

  protected staff(t: Thread): string {
    return t.participants
      .filter((p) => p.role === 'staff')
      .map((p) => p.full_name)
      .join(', ');
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.thread.set(await firstValueFrom(this.api.thread(this.id())));
      setTimeout(() => void this.content()?.scrollToBottom(0));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async send(body: string): Promise<void> {
    this.sending.set(true);
    try {
      const m = await firstValueFrom(this.api.reply(this.id(), body));
      this.thread.update((t) => (t ? { ...t, messages: [...t.messages, m] } : t));
      this.draft = '';
      setTimeout(() => void this.content()?.scrollToBottom(200));
    } catch (e) {
      const t = await this.toast.create({
        message: problemText(e),
        duration: 3000,
        color: 'danger',
      });
      await t.present();
    } finally {
      this.sending.set(false);
    }
  }
}
