import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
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
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { Session } from '../core/session';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyExam } from '../data/family.models';

/** A child's exam date sheets, with where they sit. */
@Component({
  selector: 'm-exams-page',
  imports: [
    ChildSwitcher,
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
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Exams</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load the date sheet" [message]="err" (retry)="load()" />
      } @else if (exams() === null) {
        <m-loading />
      } @else if (!exams()!.length) {
        <m-empty
          icon="calendar-outline"
          title="No date sheet yet"
          message="Exam dates show here once the school publishes them."
        />
      } @else {
        <div class="stack">
          @for (x of exams(); track x.id; let i = $index) {
            <section class="m-card m-rise" [style.--i]="i" [attr.data-testid]="'exam-' + x.name">
              <header class="head">
                <strong>{{ x.name }}</strong>
                <span class="muted">
                  {{ x.class_name }}
                  @if (x.start_date) {
                    · {{ x.start_date | date: 'd MMM' }} – {{ x.end_date | date: 'd MMM y' }}
                  }
                </span>
              </header>
              @if (x.seat_no) {
                <p class="seat">
                  <ion-icon name="location-outline" aria-hidden="true" />
                  <span
                    >Seat <b>{{ x.seat_no }}</b> in <b>{{ x.seat_room }}</b></span
                  >
                </p>
              }
              @if (!demo() && x.status !== 'draft') {
                <ion-button
                  expand="block"
                  fill="outline"
                  class="card-btn"
                  [disabled]="opening() === x.id"
                  (click)="openCard(x)"
                >
                  <ion-icon slot="start" name="document-text-outline" aria-hidden="true" />
                  {{ opening() === x.id ? 'Opening…' : 'Admit card (PDF)' }}
                </ion-button>
              }
              <ul class="papers">
                @for (p of x.papers; track p.subject) {
                  <li [class.past]="p.date && p.date < today">
                    <span class="date">
                      @if (p.date) {
                        <b>{{ p.date | date: 'd' }}</b>
                        <span>{{ p.date | date: 'EEE' }}</span>
                      } @else {
                        <span>TBC</span>
                      }
                    </span>
                    <span class="main">
                      <strong>{{ p.subject }}</strong>
                      <span class="muted">
                        @if (p.start) {
                          {{ p.start }}–{{ p.end }}
                        }
                        @if (p.room) {
                          · {{ p.room }}
                        }
                      </span>
                    </span>
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      }
    </ion-content>
  `,
  styles: `
    .stack {
      display: grid;
      gap: 12px;
      padding: 4px 16px 24px;
    }
    .head {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-bottom: 10px;
    }
    .head strong {
      font-size: 16.5px;
      font-weight: 750;
    }
    .muted {
      font-size: 13px;
      color: var(--fg-muted);
    }
    .seat {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--surface-2);
      font-size: 14px;
    }
    .card-btn {
      margin: 0 0 10px;
      width: 100%;
    }
    .papers {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 2px;
    }
    .papers li {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px 0;
      border-top: 1px solid var(--border);
    }
    .papers li.past {
      opacity: 0.55;
    }
    .date {
      width: 40px;
      display: flex;
      flex-direction: column;
      align-items: center;
      font-size: 12px;
      color: var(--fg-muted);
    }
    .date b {
      font-size: 18px;
      color: var(--fg);
      line-height: 1.1;
    }
    .main {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
  `,
})
export class ExamsPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly exams = signal<MyExam[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly demo = inject(Session).demo;
  protected readonly opening = signal<string | null>(null);
  private readonly toast = inject(ToastController);

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.exams.set(null);
    try {
      const r = await firstValueFrom(this.api.exams(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.exams.set(r);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async openCard(x: MyExam): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.opening.set(x.id);
    try {
      const pdf = await firstValueFrom(this.api.admitCardPdf(x.id, child.student_id));
      const url = URL.createObjectURL(pdf);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      const t = await this.toast.create({
        message: problemText(e),
        duration: 4000,
        color: 'danger',
      });
      await t.present();
    } finally {
      this.opening.set(null);
    }
  }
}
