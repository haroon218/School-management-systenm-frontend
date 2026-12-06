import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonBadge,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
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
    DatePipe,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonBadge,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonTitle,
    IonToolbar,
    LoadingState,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" />
        </ion-buttons>
        <ion-title>Results</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <m-child-switcher />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (error(); as err) {
        <m-error title="Couldn't load results" [message]="err" (retry)="load()" />
      } @else if (results() === null) {
        <m-loading />
      } @else if (!results()!.length) {
        <m-empty
          icon="school-outline"
          title="No results yet"
          message="Results show here once the school publishes them."
        />
      } @else {
        <ion-list>
          @for (r of results(); track r.id) {
            <ion-item
              button
              detail
              [routerLink]="['/tabs/home/results', r.id]"
              [attr.data-testid]="'result-' + r.title"
            >
              <ion-label>
                <h2>{{ r.title }}</h2>
                <p>{{ r.class_name }} · {{ r.year_name }}</p>
                <ion-note>Published {{ r.published_at | date: 'd MMM y' }}</ion-note>
              </ion-label>
              <div slot="end" class="end">
                <strong>{{ r.percentage }}%{{ r.grade ? ' · ' + r.grade : '' }}</strong>
                <ion-badge [color]="outcome[r.result].tone">{{
                  outcome[r.result].label
                }}</ion-badge>
              </div>
            </ion-item>
          }
        </ion-list>
      }
    </ion-content>
  `,
  styles: `
    .end {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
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
