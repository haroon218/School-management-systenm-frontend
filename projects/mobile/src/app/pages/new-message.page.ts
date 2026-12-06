import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { ErrorState, LoadingState } from '../components/states';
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
    ChildSwitcher,
    ErrorState,
    FormsModule,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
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
          <ion-back-button defaultHref="/tabs/messages" />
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
        <p class="to" data-testid="msg-to">
          To {{ names(r) }}<br />
          <ion-note>About {{ r.student_name }}</ion-note>
        </p>
        <div class="field">
          <label for="subject">Subject (optional)</label>
          <input id="subject" maxlength="120" [(ngModel)]="subject" />
        </div>
        <div class="field">
          <label for="body">Message</label>
          <textarea id="body" rows="6" maxlength="4000" [(ngModel)]="body"></textarea>
        </div>
        @if (sendError(); as e) {
          <p class="err" role="alert">{{ e }}</p>
        }
        <ion-button expand="block" [disabled]="sending() || !body.trim()" (click)="send()">
          Send
        </ion-button>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .to {
      margin: 0 0 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 16px;
    }
    label {
      font-size: 13px;
      color: var(--ion-color-medium);
    }
    input,
    textarea {
      font: inherit;
      color: var(--ion-text-color);
      background: var(--ion-item-background, var(--ion-background-color));
      border: 1px solid var(--ion-color-medium);
      border-radius: 8px;
      padding: 10px 12px;
    }
    input:focus,
    textarea:focus {
      outline: 2px solid var(--ion-color-primary);
      outline-offset: 1px;
    }
    .err {
      color: var(--ion-color-danger);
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
