import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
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
  ToastController,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingState } from '../components/states';
import { problemText } from '../core/problem';
import { Session } from '../core/session';
import { FamilyApi } from '../data/family.api';
import type { StudentResult } from '../data/family.models';
import { OUTCOME } from '../data/labels';

/** One published result: totals, subjects, remarks and the report card. */
@Component({
  selector: 'm-result-page',
  imports: [
    ErrorState,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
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
          <ion-back-button defaultHref="/tabs/home/results" />
        </ion-buttons>
        <ion-title>Result</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't open the result" [message]="err" (retry)="load()" />
      } @else if (result(); as r) {
        <ion-card>
          <ion-card-content class="summary">
            <div>
              <p class="big" data-testid="result-pct">{{ r.percentage }}%</p>
              <p class="caption">{{ r.total_obtained }} / {{ r.total_max }}</p>
            </div>
            <div>
              <p class="big">{{ r.grade || '—' }}</p>
              <p class="caption">grade</p>
            </div>
            <div>
              <p class="big">{{ r.section_rank ?? '—' }}</p>
              <p class="caption">in section</p>
            </div>
          </ion-card-content>
        </ion-card>
        <p class="ion-padding-horizontal">
          <ion-badge [color]="outcome[r.result].tone">{{ outcome[r.result].label }}</ion-badge>
          <span class="who">{{ r.full_name }} · {{ r.class_name }} {{ r.section_name }}</span>
        </p>
        <ion-list>
          <ion-list-header><ion-label>Subjects</ion-label></ion-list-header>
          @for (s of r.subjects; track s.subject_id) {
            <ion-item [attr.data-testid]="'subject-' + s.subject_name">
              <ion-label>
                <h2>{{ s.subject_name }}</h2>
                @if (s.status !== 'sat') {
                  <p>{{ s.status === 'absent' ? 'Absent' : 'Exempt' }}</p>
                }
              </ion-label>
              <div slot="end" class="end">
                @if (s.mode === 'marks' && s.obtained !== null) {
                  <span>{{ s.obtained }} / {{ s.max }}</span>
                }
                @if (s.grade) {
                  <ion-badge [color]="s.is_pass ? 'medium' : 'danger'">{{ s.grade }}</ion-badge>
                }
              </div>
            </ion-item>
          }
        </ion-list>
        @if (r.teacher_remarks || r.principal_remarks) {
          <ion-list>
            <ion-list-header><ion-label>Remarks</ion-label></ion-list-header>
            @if (r.teacher_remarks) {
              <ion-item>
                <ion-label class="ion-text-wrap">
                  <ion-note>Class teacher</ion-note>
                  <p>{{ r.teacher_remarks }}</p>
                </ion-label>
              </ion-item>
            }
            @if (r.principal_remarks) {
              <ion-item>
                <ion-label class="ion-text-wrap">
                  <ion-note>Principal</ion-note>
                  <p>{{ r.principal_remarks }}</p>
                </ion-label>
              </ion-item>
            }
          </ion-list>
        }
        @if (!demo()) {
          <div class="ion-padding">
            <ion-button expand="block" fill="outline" [disabled]="opening()" (click)="openCard()">
              <ion-icon slot="start" name="document-text-outline" aria-hidden="true" />
              Report card (PDF)
            </ion-button>
          </div>
        }
      } @else {
        <m-loading />
      }
    </ion-content>
  `,
  styles: `
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      text-align: center;
    }
    .big {
      font-size: 22px;
      font-weight: 700;
      color: var(--ion-text-color);
      margin: 0;
    }
    .caption {
      color: var(--ion-color-medium);
      margin: 0;
      font-size: 13px;
    }
    .who {
      margin-left: 8px;
      color: var(--ion-color-medium);
    }
    .end {
      display: flex;
      align-items: center;
      gap: 8px;
    }
  `,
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
