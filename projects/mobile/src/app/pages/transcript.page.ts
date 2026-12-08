import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyTranscript, TranscriptBasis } from '../data/family.models';
import { OUTCOME } from '../data/labels';

export const BASIS_TEXT: Record<TranscriptBasis, string> = {
  year: 'Year result',
  term: 'Average of term results',
  other: 'Average of combined results',
  exam: 'Average of exams',
};

/** "86.5%" or "—". */
export function pctText(v: number | null | undefined): string {
  return v == null ? '—' : `${v}%`;
}

/** A child's results across years: each year's figure, cumulative % and CGPA (E10). */
@Component({
  selector: 'm-transcript-page',
  imports: [
    ChildSwitcher,
    EmptyState,
    ErrorState,
    IonBackButton,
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
          <ion-back-button defaultHref="/tabs/home/results" text="" />
        </ion-buttons>
        <ion-title>Transcript</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load the transcript" [message]="err" (retry)="load()" />
      } @else if (t() === null) {
        <m-loading />
      } @else if (!t()!.years.length) {
        <m-empty
          icon="ribbon-outline"
          title="No results yet"
          message="The transcript fills in once the school publishes results."
        />
      } @else {
        @let tr = t()!;
        <div class="stack">
          <section class="m-card summary" aria-label="Overall">
            <div>
              <span class="label">Cumulative</span>
              <strong data-testid="m-cum">{{ pct(tr.cumulative_percentage) }}</strong>
            </div>
            <div>
              <span class="label">CGPA</span>
              <strong>{{ tr.cgpa == null ? '—' : tr.cgpa.toFixed(2) }}</strong>
            </div>
            <div>
              <span class="label">Years</span>
              <strong>{{ tr.years.length }}</strong>
            </div>
          </section>

          @for (y of reversed(); track y.year_id; let i = $index) {
            <section class="m-card m-rise year" [style.--i]="i" [attr.aria-label]="y.year_name">
              <header>
                <span>
                  <strong>{{ y.year_name }}</strong>
                  <span class="muted">{{ y.class_name }} · {{ basis[y.basis] }}</span>
                </span>
                <span class="fig">{{ pct(y.percentage) }}</span>
              </header>
              @if (y.outcome) {
                <span class="m-pill" [class]="'tone-' + outcome[y.outcome].tone">{{
                  outcome[y.outcome].label
                }}</span>
              }
              <ul>
                @for (r of y.results; track r.id) {
                  <li>
                    <span>{{ r.title }}</span>
                    <span class="muted"
                      >{{ r.percentage }}%{{ r.grade ? ' · ' + r.grade : '' }}</span
                    >
                  </li>
                }
              </ul>
              <p class="muted small">
                Cumulative so far {{ pct(y.cumulative_percentage) }}
                @if (y.cgpa != null) {
                  · CGPA {{ y.cgpa.toFixed(2) }}
                }
              </p>
            </section>
          }
          <p class="muted small note">
            Each year counts once — its year result, or else the average of its term results or
            exams. Every year weighs the same.
          </p>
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
    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      text-align: center;
    }
    .summary strong {
      display: block;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .label {
      font-size: 12px;
      color: var(--fg-muted);
    }
    .year header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 8px;
    }
    .year header > span {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .year strong {
      font-size: 16.5px;
      font-weight: 750;
    }
    .fig {
      font-size: 20px;
      font-weight: 800;
    }
    ul {
      list-style: none;
      margin: 10px 0 0;
      padding: 0;
      display: grid;
      gap: 6px;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 14px;
    }
    .muted {
      font-size: 13px;
      color: var(--fg-muted);
    }
    .small {
      font-size: 12.5px;
      margin: 10px 0 0;
    }
    .note {
      padding: 0 4px;
    }
  `,
})
export class TranscriptPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly t = signal<MyTranscript | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly outcome = OUTCOME;
  protected readonly basis = BASIS_TEXT;
  protected readonly pct = pctText;

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  /** Latest year first. */
  protected reversed() {
    return [...(this.t()?.years ?? [])].reverse();
  }

  async load(): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    this.t.set(null);
    try {
      const t = await firstValueFrom(this.api.transcript(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.t.set(t);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
