import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { Attachment, MyHomework } from '../data/family.models';
import { WORK_STATUS } from '../data/labels';

/** One homework: the task, the files, and the child's answer. */
@Component({
  selector: 'm-homework-item-page',
  imports: [
    DatePipe,
    ErrorState,
    FormsModule,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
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
          <ion-back-button defaultHref="/tabs/home/homework" />
        </ion-buttons>
        <ion-title>Homework</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the homework" [message]="err" (retry)="load()" />
      } @else if (hw(); as h) {
        <div class="ion-padding">
          <h1 class="title">{{ h.title }}</h1>
          <ion-note>{{ h.subject_name }} · {{ h.class_name }} {{ h.section_name }}</ion-note>
          <p class="meta">
            <ion-badge [color]="status[h.submission.status].tone" data-testid="hw-status">{{
              status[h.submission.status].label
            }}</ion-badge>
            Due {{ h.due_at | date: 'EEE d MMM, h:mm a' }}
          </p>
          @if (h.description) {
            <p class="body">{{ h.description }}</p>
          }
        </div>
        @if (h.attachments.length) {
          <ion-list>
            <ion-list-header><ion-label>From the teacher</ion-label></ion-list-header>
            @for (f of h.attachments; track f.id) {
              <ion-item button (click)="open(h, f)">
                <ion-icon slot="start" name="document-text-outline" aria-hidden="true" />
                <ion-label>{{ f.file_name }}</ion-label>
              </ion-item>
            }
          </ion-list>
        }
        @if (h.submission.marks !== null || h.submission.feedback) {
          <ion-list>
            <ion-list-header><ion-label>Teacher's marking</ion-label></ion-list-header>
            @if (h.submission.marks !== null) {
              <ion-item>
                <ion-label>Marks</ion-label>
                <strong slot="end" data-testid="hw-marks"
                  >{{ h.submission.marks }}{{ h.max_marks ? ' / ' + h.max_marks : '' }}</strong
                >
              </ion-item>
            }
            @if (h.submission.feedback) {
              <ion-item>
                <ion-label class="ion-text-wrap">{{ h.submission.feedback }}</ion-label>
              </ion-item>
            }
          </ion-list>
        }
        <ion-list>
          <ion-list-header><ion-label>Your child's answer</ion-label></ion-list-header>
          @if (h.can_submit) {
            <div class="answer-box">
              <label for="answer">Answer</label>
              <!-- A native textarea: ion-textarea adds ~50 kB to the start-up bundle. -->
              <textarea
                id="answer"
                rows="5"
                maxlength="5000"
                placeholder="Type the answer or a note for the teacher"
                [(ngModel)]="answer"
              ></textarea>
              <span class="count">{{ answer.length }} / 5000</span>
            </div>
            @for (f of h.submission.attachments; track f.id) {
              <ion-item>
                <ion-icon slot="start" name="document-text-outline" aria-hidden="true" />
                <ion-label>{{ f.file_name }}</ion-label>
              </ion-item>
            }
            <div class="ion-padding">
              <ion-button
                expand="block"
                [disabled]="saving() || !answer.trim()"
                (click)="submit(h)"
              >
                {{ h.submission.submitted_at ? 'Hand in again' : 'Hand in' }}
              </ion-button>
              <ion-note class="hint"
                >To attach photos or files, use the parent portal on the web.</ion-note
              >
            </div>
          } @else if (h.submission.submitted_at) {
            <ion-item>
              <ion-label class="ion-text-wrap">
                <p>Handed in {{ h.submission.submitted_at | date: 'd MMM, h:mm a' }}</p>
                @if (h.submission.content) {
                  <p class="answer">{{ h.submission.content }}</p>
                }
              </ion-label>
            </ion-item>
          } @else {
            <ion-item lines="none">
              <ion-note>The due time has passed; this homework can't be handed in now.</ion-note>
            </ion-item>
          }
        </ion-list>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .title {
      font-size: 22px;
      font-weight: 700;
      margin: 0 0 4px;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--ion-color-medium);
    }
    .body,
    .answer {
      white-space: pre-wrap;
      line-height: 1.5;
    }
    .answer-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 16px;
    }
    .answer-box label {
      font-size: 13px;
      color: var(--ion-color-medium);
    }
    .answer-box textarea {
      font: inherit;
      color: var(--ion-text-color);
      background: var(--ion-item-background, var(--ion-background-color));
      border: 1px solid var(--ion-color-medium);
      border-radius: 8px;
      padding: 10px 12px;
      resize: vertical;
    }
    .answer-box textarea:focus {
      outline: 2px solid var(--ion-color-primary);
      outline-offset: 1px;
    }
    .count {
      align-self: flex-end;
      font-size: 12px;
      color: var(--ion-color-medium);
    }
    .hint {
      display: block;
      margin-top: 8px;
      font-size: 13px;
    }
  `,
})
export class HomeworkItemPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  private readonly children = inject(Children);
  private readonly toast = inject(ToastController);
  protected readonly hw = signal<MyHomework | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly status = WORK_STATUS;
  protected answer = '';

  ngOnInit(): void {
    void this.children.load().then(() => this.load());
  }

  private studentId(): string {
    return this.children.current()?.student_id ?? '';
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const h = await firstValueFrom(this.api.homeworkItem(this.id(), this.studentId()));
      this.hw.set(h);
      this.answer = h.submission.content ?? '';
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async submit(h: MyHomework): Promise<void> {
    this.saving.set(true);
    try {
      const keep = h.submission.attachments.map((a) => a.id);
      this.hw.set(
        await firstValueFrom(
          this.api.submitHomework(h.id, this.studentId(), this.answer.trim(), keep),
        ),
      );
      await this.say('Handed in.', 'success');
    } catch (e) {
      await this.say(problemText(e), 'danger');
    } finally {
      this.saving.set(false);
    }
  }

  protected async open(h: MyHomework, f: Attachment): Promise<void> {
    try {
      const link = await firstValueFrom(this.api.homeworkFile(h.id, this.studentId(), f.id));
      window.open(link.url, '_blank');
    } catch (e) {
      await this.say(problemText(e), 'danger');
    }
  }

  private async say(message: string, color: 'success' | 'danger'): Promise<void> {
    const t = await this.toast.create({ message, duration: 2500, color });
    await t.present();
  }
}
