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
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingState } from '../components/states';
import { Ring } from '../components/ui';
import { problemText } from '../core/problem';
import { Session } from '../core/session';
import { FamilyApi } from '../data/family.api';
import type { StudentResult } from '../data/family.models';
import { OUTCOME } from '../data/labels';

/** One published result: totals, subjects, remarks and the report card. */
@Component({
  selector: 'm-result-page',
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
    Ring,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home/results" text="" />
        </ion-buttons>
        <ion-title>Result</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the result" [message]="err" (retry)="load()" />
      } @else if (result(); as r) {
        <section class="m-hero m-card hero m-rise">
          <m-ring [value]="r.percentage" [size]="112" [stroke]="11" class="on-hero">
            <span class="pct" data-testid="result-pct">{{ r.percentage }}%</span>
          </m-ring>
          <div class="who">
            <span class="m-kicker">{{ r.class_name }} {{ r.section_name }}</span>
            <strong>{{ r.full_name }}</strong>
            <span class="out">{{ outcome[r.result].label }}</span>
          </div>
        </section>
        <div class="stats m-rise" style="--i: 1">
          <div class="m-card">
            <strong>{{ r.grade || '—' }}</strong><span>Grade</span>
          </div>
          <div class="m-card">
            <strong class="tabular">{{ r.total_obtained }}</strong><span>of {{ r.total_max }}</span>
          </div>
          <div class="m-card">
            <strong>{{ r.section_rank ?? '—' }}</strong><span>In section</span>
          </div>
        </div>

        <div class="m-section"><h3>Subjects</h3></div>
        <div class="m-card subjects m-rise" style="--i: 2">
          @for (s of r.subjects; track s.subject_id) {
            @let pct =
              s.mode === 'marks' && s.obtained !== null && s.max
                ? (s.obtained / s.max) * 100
                : null;
            <div class="sub" [attr.data-testid]="'subject-' + s.subject_name">
              <div class="row">
                <strong>{{ s.subject_name }}</strong>
                <span class="score">
                  @if (s.status !== 'sat') {
                    <span class="muted">{{ s.status === 'absent' ? 'Absent' : 'Exempt' }}</span>
                  } @else if (s.mode === 'marks' && s.obtained !== null) {
                    <span class="tabular">{{ s.obtained }} / {{ s.max }}</span>
                  }
                  @if (s.grade) {
                    <span
                      class="m-pill plain"
                      [class]="s.is_pass ? 'tone-primary' : 'tone-danger'"
                      >{{ s.grade }}</span
                    >
                  }
                </span>
              </div>
              @if (pct !== null) {
                <div class="m-bar" [class]="barTone(pct, s.is_pass)">
                  <span [style.width.%]="pct"></span>
                </div>
              }
            </div>
          }
        </div>

        @if (r.teacher_remarks || r.principal_remarks) {
          <div class="m-section"><h3>Remarks</h3></div>
          @if (r.teacher_remarks) {
            <blockquote class="m-card quote">
              <p>{{ r.teacher_remarks }}</p>
              <cite>Class teacher</cite>
            </blockquote>
          }
          @if (r.principal_remarks) {
            <blockquote class="m-card quote">
              <p>{{ r.principal_remarks }}</p>
              <cite>Principal</cite>
            </blockquote>
          }
        }
        <div class="m-section"><h3>Report card</h3></div>
        @if (r.acknowledged_at) {
          <p class="acked tone-success m-rise" data-testid="result-acknowledged">
            <ion-icon name="checkmark-circle" aria-hidden="true" />
            <span>
              You told the school you’ve seen this on {{ r.acknowledged_at | date: 'd MMM y' }}.
              @if (r.ack_comment) {
                <span class="note">“{{ r.ack_comment }}”</span>
              }
            </span>
          </p>
        } @else {
          <div class="m-card ask m-rise">
            <p>Let the school know you’ve seen this report card.</p>
            <label for="ack-note">Note for the school (optional)</label>
            <textarea
              id="ack-note"
              rows="3"
              maxlength="500"
              placeholder="e.g. Thank you. We will work on Urdu at home."
              [(ngModel)]="note"
            ></textarea>
            <ion-button
              expand="block"
              class="m-cta"
              data-testid="acknowledge-result"
              [disabled]="acking()"
              (click)="acknowledge(r)"
            >
              I’ve seen this report card
            </ion-button>
          </div>
        }
        @if (!demo()) {
          <div class="ion-padding">
            <ion-button expand="block" class="m-cta" [disabled]="opening()" (click)="openCard()">
              <ion-icon slot="start" name="document-text-outline" aria-hidden="true" />
              Report card (PDF)
            </ion-button>
          </div>
        }
        <div class="pad"></div>
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styleUrl: './result.page.css',
})
export class ResultPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(FamilyApi);
  private readonly toast = inject(ToastController);
  protected readonly demo = inject(Session).demo;
  protected readonly result = signal<StudentResult | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly opening = signal(false);
  protected readonly outcome = OUTCOME;
  protected readonly acking = signal(false);
  protected note = '';

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.result(this.id())));
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async acknowledge(r: StudentResult): Promise<void> {
    this.acking.set(true);
    try {
      const a = await firstValueFrom(this.api.acknowledgeResult(r.id, this.note.trim()));
      this.result.set({ ...r, acknowledged_at: a.acknowledged_at, ack_comment: a.comment });
      const t = await this.toast.create({
        message: 'Thank you — the school can see it.',
        duration: 2500,
      });
      await t.present();
    } catch (e) {
      const t = await this.toast.create({
        message: problemText(e),
        duration: 3000,
        color: 'danger',
      });
      await t.present();
    } finally {
      this.acking.set(false);
    }
  }

  protected barTone(pct: number, pass: boolean | null): string {
    if (pass === false) return 'tone-danger';
    return pct >= 80 ? 'tone-success' : pct >= 60 ? 'tone-primary' : 'tone-warning';
  }

  protected async openCard(): Promise<void> {
    this.opening.set(true);
    try {
      const pdf = await firstValueFrom(this.api.reportCardPdf(this.id()));
      const url = URL.createObjectURL(pdf);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      const t = await this.toast.create({
        message: problemText(e),
        duration: 3000,
        color: 'danger',
      });
      await t.present();
    } finally {
      this.opening.set(false);
    }
  }
}
