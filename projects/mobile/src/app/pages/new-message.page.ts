import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { ErrorState, LoadingState } from '../components/states';
import { Avatar } from '../components/ui';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Recipients } from '../data/family.models';

const ERRORS: Record<string, string> = {
  no_class_teacher:
    "Your child's class has no class teacher with an account yet. Please contact the school office.",
};

/** Start a conversation about a child with their class teacher. */
@Component({
  selector: 'm-new-message-page',
  imports: [
    Avatar,
    ChildSwitcher,
    ErrorState,
    FormsModule,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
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
        <ion-title>New message</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (error(); as err) {
        <m-error title="Can't write a message" [message]="err" (retry)="loadRecipients()" />
      } @else if (to(); as r) {
        <div class="m-card m-row to" data-testid="msg-to">
          <m-avatar [name]="names(r)" [size]="44" />
          <span class="m-main">
            <span class="m-kicker">To</span>
            <strong>{{ names(r) }}</strong>
            <span class="m-sub">About {{ r.student_name }}</span>
          </span>
        </div>
        <div class="field">
          <label for="subject">Subject (optional)</label>
          <input
            id="subject"
            maxlength="120"
            placeholder="e.g. Reading at home"
            [(ngModel)]="subject"
          />
        </div>
        <div class="field">
          <label for="body">Message</label>
          <textarea
            id="body"
            rows="7"
            placeholder="Write to the class teacher…"
            maxlength="4000"
            [(ngModel)]="body"
          ></textarea>
        </div>
        @if (sendError(); as e) {
          <p class="err" role="alert">{{ e }}</p>
        }
        <ion-button
          expand="block"
          class="m-cta"
          [disabled]="sending() || !body.trim()"
          (click)="send()"
        >
          Send
        </ion-button>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .to {
      margin: 0 0 20px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 16px;
    }
    label {
      font-size: 13px;
      font-weight: 700;
    }
    input,
    textarea {
      font: inherit;
      font-size: 16px;
      color: var(--fg);
      background: var(--surface);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 13px 15px;
      resize: vertical;
      transition:
        border-color 0.2s,
        box-shadow 0.2s;
    }
    input:focus,
    textarea:focus {
      outline: none;
      border-color: var(--ion-color-primary);
      box-shadow: 0 0 0 4px color-mix(in oklch, var(--ion-color-primary) 16%, transparent);
    }
    .err {
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--danger-soft);
      color: var(--danger);
      font-size: 14px;
    }
  `,
})
export class NewMessagePage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  private readonly router = inject(Router);
  protected readonly to = signal<Recipients | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sendError = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected subject = '';
  protected body = '';

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.loadRecipients();
    });
  }

  protected names(r: Recipients): string {
    return r.to.map((p) => p.full_name).join(', ');
  }

  async loadRecipients(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.to.set(null);
    try {
      this.to.set(await firstValueFrom(this.api.recipients(child.student_id)));
    } catch (e) {
      this.error.set(
        ERRORS[(e as { error?: { code?: string } })?.error?.code ?? ''] ?? problemText(e),
      );
    }
  }

  protected async send(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.sending.set(true);
    this.sendError.set(null);
    try {
      const t = await firstValueFrom(
        this.api.startThread(child.student_id, this.subject.trim(), this.body.trim()),
      );
      await this.router.navigate(['/tabs/messages', t.id], { replaceUrl: true });
    } catch (e) {
      this.sendError.set(problemText(e));
    } finally {
      this.sending.set(false);
    }
  }
}
