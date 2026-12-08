import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Ring } from '../components/ui';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyResult } from '../data/family.models';
import { OUTCOME } from '../data/labels';

/** A child's published exam and term results. */
@Component({
  selector: 'm-results-page',
  imports: [
    ChildSwitcher,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
    LoadingState,
    Ring,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Results</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      @if (error(); as err) {
        <m-error title="Couldn't load results" [message]="err" (retry)="load()" />
      } @else if (results() === null) {
        <m-loading />
      } @else if (!results()!.length) {
        <m-empty
          icon="ribbon-outline"
          title="No results yet"
          message="Results show here once the school publishes them."
        />
      } @else {
        <div class="stack">
          <a class="m-card res transcript" routerLink="/tabs/home/results/transcript">
            <ion-icon name="school-outline" aria-hidden="true" />
            <span class="main">
              <strong>Transcript</strong>
              <span class="muted">Every year, with the cumulative percentage</span>
            </span>
            <ion-icon class="go" name="chevron-forward" aria-hidden="true" />
          </a>
          @for (r of results(); track r.id; let i = $index) {
            <a
              class="m-card res m-rise"
              [style.--i]="i"
              [routerLink]="['/tabs/home/results', r.id]"
              [attr.data-testid]="'result-' + r.title"
            >
              <m-ring
                [value]="r.percentage"
                [size]="64"
                [stroke]="7"
                [class]="'tone-' + outcome[r.result].tone"
              >
                <span class="pct">{{ r.percentage }}%</span>
              </m-ring>
              <span class="main">
                <strong>{{ r.title }}</strong>
                <span class="muted">{{ r.class_name }} · {{ r.year_name }}</span>
                <span class="meta">
                  <span class="m-pill" [class]="'tone-' + outcome[r.result].tone">{{
                    outcome[r.result].label
                  }}</span>
                  @if (r.grade) {
                    <span class="grade">Grade {{ r.grade }}</span>
                  }
                  @if (r.acknowledged_at === null) {
                    <span class="m-pill tone-warning">Please acknowledge</span>
                  }
                </span>
              </span>
              <ion-icon class="go" name="chevron-forward" aria-hidden="true" />
            </a>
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
    .res {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .pct {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .main strong {
      font-size: 16.5px;
      font-weight: 750;
    }
    .muted {
      font-size: 13px;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 6px;
    }
    .grade {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--fg-muted);
    }
    .go {
      color: var(--fg-subtle);
    }
    .transcript > ion-icon:first-child {
      font-size: 26px;
      color: var(--primary-600);
    }
  `,
})
export class ResultsPage {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly results = signal<MyResult[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly outcome = OUTCOME;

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
    this.results.set(null);
    try {
      const r = await firstValueFrom(this.api.results(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.results.set(r);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }
}
