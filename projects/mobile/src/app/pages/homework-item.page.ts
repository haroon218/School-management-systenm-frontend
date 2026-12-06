import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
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
          <ion-back-button defaultHref="/tabs/home/homework" text="" />
        </ion-buttons>
        <ion-title>Homework</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the homework" [message]="err" (retry)="load()" />
      } @else if (hw(); as h) {
        @let st = status[h.submission.status];
        <section class="m-card head m-rise">
          <div class="top">
            <span class="m-chip" [class]="'tone-' + st.tone"
              ><ion-icon name="book-outline" aria-hidden="true"
            /></span>
            <span class="m-pill" [class]="'tone-' + st.tone" data-testid="hw-status">{{
              st.label
            }}</span>
          </div>
          <span class="m-kicker"
            >{{ h.subject_name }} · {{ h.class_name }} {{ h.section_name }}</span
          >
          <h1 class="title">{{ h.title }}</h1>
          <span class="due"
            ><ion-icon name="time-outline" aria-hidden="true" />Due
            {{ h.due_at | date: 'EEEE d MMM, h:mm a' }}</span
          >
          @if (h.description) {
            <p class="body">{{ h.description }}</p>
          }
        </section>

        @if (h.attachments.length) {
          <div class="m-section"><h3>From the teacher</h3></div>
          <div class="m-stack">
            @for (f of h.attachments; track f.id) {
              <button type="button" class="m-card m-row" (click)="open(h, f)">
                <span class="m-chip sm tone-info"
                  ><ion-icon name="document-text-outline" aria-hidden="true"
                /></span>
                <span class="m-main"
                  ><strong>{{ f.file_name }}</strong></span
                >
                <ion-icon class="m-go" name="chevron-forward" aria-hidden="true" />
              </button>
            }
          </div>
        }

        @if (h.submission.marks !== null || h.submission.feedback) {
          <div class="m-section"><h3>Teacher's marking</h3></div>
          <div class="m-card mark m-rise" style="--i: 1">
            @if (h.submission.marks !== null) {
              <div class="score tone-success">
                <strong data-testid="hw-marks"
                  >{{ h.submission.marks }}{{ h.max_marks ? ' / ' + h.max_marks : '' }}</strong
                >
                <span>marks</span>
              </div>
            }
            @if (h.submission.feedback) {
              <p class="feedback">“{{ h.submission.feedback }}”</p>
            }
          </div>
        }

        <div class="m-section"><h3>Your child's answer</h3></div>
        <div class="m-card answer-card">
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
              <p class="file">
                <ion-icon name="document-text-outline" aria-hidden="true" />{{ f.file_name }}
              </p>
            }
            <ion-button
              expand="block"
              class="m-cta"
              [disabled]="saving() || !answer.trim()"
              (click)="submit(h)"
            >
              {{ h.submission.submitted_at ? 'Hand in again' : 'Hand in' }}
            </ion-button>
            <p class="hint">To attach photos or files, use the parent portal on the web.</p>
          } @else if (h.submission.submitted_at) {
            <span class="m-meta"
              >Handed in {{ h.submission.submitted_at | date: 'd MMM, h:mm a' }}</span
            >
            @if (h.submission.content) {
              <p class="answer">{{ h.submission.content }}</p>
            }
          } @else {
            <p class="hint">The due time has passed; this homework can't be handed in now.</p>
          }
        </div>
        <div class="m-pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .head {
      margin: 4px 16px 0;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 14px;
    }
    .title {
      font-size: 23px;
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.2;
      margin: 4px 0 8px;
    }
    .due {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13.5px;
      font-weight: 650;
      color: var(--fg-muted);
    }
    .body {
      margin: 14px 0 0;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      line-height: 1.55;
      white-space: pre-wrap;
    }
    .mark,
    .answer-card {
      margin: 0 16px;
    }
    .score {
      display: flex;
      align-items: baseline;
      gap: 8px;
      color: var(--chip-fg);
    }
    .score strong {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .score span {
      font-weight: 650;
    }
    .feedback {
      margin: 8px 0 0;
      font-size: 15px;
      line-height: 1.5;
      font-style: italic;
    }
    .answer-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 12px;
    }
    .answer-box label {
      font-size: 13px;
      font-weight: 700;
    }
    textarea {
      font: inherit;
      font-size: 15.5px;
      color: var(--fg);
      background: var(--surface-2);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 12px 14px;
      resize: vertical;
    }
    textarea:focus {
      outline: none;
      border-color: var(--ion-color-primary);
      box-shadow: 0 0 0 4px color-mix(in oklch, var(--ion-color-primary) 16%, transparent);
    }
    .count {
      align-self: flex-end;
      font-size: 12px;
      color: var(--fg-subtle);
    }
    .file {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
      font-size: 14px;
    }
    .hint {
      text-align: center;
      font-size: 12.5px;
      color: var(--fg-muted);
      margin: 10px 0 0;
    }
    .answer {
      margin: 8px 0 0;
      line-height: 1.5;
      white-space: pre-wrap;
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
