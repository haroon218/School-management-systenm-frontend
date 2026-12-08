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
import { MoneyPipe } from '../core/money';
import type { MyRechecks, RecheckStatus } from '../data/family.models';

const RECHECK: Record<RecheckStatus, { label: string; tone: string }> = {
  pending: { label: 'Asked', tone: 'tone-warning' },
  in_review: { label: 'Being rechecked', tone: 'tone-primary' },
  changed: { label: 'Marks changed', tone: 'tone-success' },
  unchanged: { label: 'No change', tone: 'tone-primary' },
  rejected: { label: 'Not rechecked', tone: 'tone-danger' },
  cancelled: { label: 'Cancelled', tone: 'tone-primary' },
};

/** "48 / 100", a grade, or "—". */
export function markText(marks: number | null, grade: string, max: number): string {
  if (grade) return grade;
  return marks === null ? '—' : `${marks} / ${max}`;
}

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
    MoneyPipe,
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
        @if (rc(); as k) {
          @if (k.window.until || hasRequests(k)) {
            <div class="m-section"><h3>Recheck a paper</h3></div>
            <div class="m-card ask m-rise" data-testid="recheck">
              <p>
                @if (k.window.open) {
                  You can ask the school to check a paper again until
                  {{ k.window.until | date: 'd MMM' }}.
                  @if (k.window.fee_minor) {
                    The fee is {{ k.window.fee_minor | money }} a paper, added to your fees.
                  }
                } @else {
                  Rechecks for this exam are closed.
                }
              </p>
              <ul class="rc-list">
                @for (p of k.papers; track p.paper_id) {
                  @if (p.request || (k.window.open && p.eligible)) {
                    <li>
                      @if (k.window.open && p.eligible) {
                        <label class="rc-pick">
                          <input
                            type="checkbox"
                            [attr.data-testid]="'recheck-pick-' + p.subject_name"
                            [checked]="picked().includes(p.paper_id)"
                            (change)="toggle(p.paper_id)"
                          />
                          <span>{{ p.subject_name }}</span>
                          <span class="muted tabular">{{
                            markText(p.marks, p.grade, p.max_marks)
                          }}</span>
                        </label>
                      } @else {
                        <div class="rc-pick">
                          <span>{{ p.subject_name }}</span>
                          <span class="muted tabular">{{
                            markText(p.marks, p.grade, p.max_marks)
                          }}</span>
                        </div>
                      }
                      @if (p.request; as q) {
                        <div class="rc-req" [attr.data-testid]="'recheck-status-' + p.subject_name">
                          <span class="m-pill plain" [class]="statusOf[q.status].tone">{{
                            statusOf[q.status].label
                          }}</span>
                          @if (q.status === 'changed') {
                            <span class="tabular">
                              {{ markText(q.marks_before, q.grade_before, p.max_marks) }} →
                              {{ markText(q.marks_after, q.grade_after, p.max_marks) }}
                            </span>
                          }
                          @if (q.outcome_note) {
                            <span class="note">{{ q.outcome_note }}</span>
                          }
                          @if (q.status === 'pending') {
                            <ion-button
                              size="small"
                              fill="clear"
                              [disabled]="busy()"
                              (click)="cancel(q.id)"
                              >Cancel request</ion-button
                            >
                          }
                        </div>
                      }
                    </li>
                  }
                }
              </ul>
              @if (k.window.open && eligible(k)) {
                <label for="rc-reason">Why should it be rechecked?</label>
                <textarea
                  id="rc-reason"
                  rows="3"
                  maxlength="500"
                  placeholder="e.g. Question 4 doesn't seem to be marked."
                  [(ngModel)]="reason"
                ></textarea>
                <ion-button
                  expand="block"
                  class="m-cta"
                  data-testid="recheck-submit"
                  [disabled]="busy() || !picked().length || !reason.trim()"
                  (click)="ask(k)"
                >
                  Ask for {{ picked().length || '' }} recheck{{ picked().length === 1 ? '' : 's' }}
                  @if (k.window.fee_minor && picked().length) {
                    · {{ k.window.fee_minor * picked().length | money }}
                  }
                </ion-button>
              }
            </div>
          }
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
  /** Recheck window and requests; null for combined results (no rechecks) or while loading. */
  protected readonly rc = signal<MyRechecks | null>(null);
  protected readonly picked = signal<string[]>([]);
  protected readonly busy = signal(false);
  protected readonly statusOf = RECHECK;
  protected readonly markText = markText;
  protected reason = '';

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      this.result.set(await firstValueFrom(this.api.result(this.id())));
    } catch (e) {
      this.error.set(problemText(e));
      return;
    }
    // Combined term/year results have no rechecks (404): the section just stays hidden.
    this.rc.set(await firstValueFrom(this.api.rechecks(this.id())).catch(() => null));
  }

  protected hasRequests(k: MyRechecks): boolean {
    return k.papers.some((p) => p.request);
  }

  protected eligible(k: MyRechecks): boolean {
    return k.papers.some((p) => p.eligible);
  }

  protected toggle(id: string): void {
    this.picked.update((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  protected async ask(k: MyRechecks): Promise<void> {
    this.busy.set(true);
    try {
      this.rc.set(
        await firstValueFrom(
          this.api.requestRechecks(k.result_id, this.picked(), this.reason.trim()),
        ),
      );
      const n = this.picked().length;
      this.picked.set([]);
      this.reason = '';
      await this.say(
        `Recheck asked for ${n} paper${n === 1 ? '' : 's'}. We'll tell you the outcome.`,
      );
    } catch (e) {
      await this.say(problemText(e), true);
    } finally {
      this.busy.set(false);
    }
  }

  protected async cancel(id: string): Promise<void> {
    this.busy.set(true);
    try {
      this.rc.set(await firstValueFrom(this.api.cancelRecheck(id)));
      await this.say('Recheck request cancelled.');
    } catch (e) {
      await this.say(problemText(e), true);
    } finally {
      this.busy.set(false);
    }
  }

  private async say(message: string, danger = false): Promise<void> {
    const t = await this.toast.create({
      message,
      duration: danger ? 3000 : 2500,
      color: danger ? 'danger' : undefined,
    });
    await t.present();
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
