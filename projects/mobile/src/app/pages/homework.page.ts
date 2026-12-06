import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  type RefresherCustomEvent,
  type ViewWillEnter,
} from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { ChildSwitcher } from '../components/child-switcher';
import { EmptyState, ErrorState, LoadingState } from '../components/states';
import { Children } from '../core/children';
import { problemText } from '../core/problem';
import { FamilyApi } from '../data/family.api';
import type { MyHomeworkSummary } from '../data/family.models';
import { WORK_STATUS } from '../data/labels';

/** A child's homework: what's still to do, then everything else. */
@Component({
  selector: 'm-homework-page',
  imports: [
    ChildSwitcher,
    DatePipe,
    EmptyState,
    ErrorState,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    LoadingState,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/tabs/home" text="" />
        </ion-buttons>
        <ion-title>Homework</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <m-child-switcher />
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content />
      </ion-refresher>
      @if (error(); as err) {
        <m-error title="Couldn't load homework" [message]="err" (retry)="load()" />
      } @else if (list() === null) {
        <m-loading />
      } @else if (!list()!.length) {
        <m-empty
          icon="book-outline"
          title="No homework"
          message="Homework the teachers set shows up here."
        />
      } @else {
        @for (group of groups(); track group.title) {
          @if (group.items.length) {
            <div class="m-section">
              <h3>{{ group.title }}</h3>
            </div>
            <div class="m-stack">
              @for (h of group.items; track h.id; let i = $index) {
                <a
                  class="m-card m-row m-rise"
                  [style.--i]="i"
                  [routerLink]="['/tabs/home/homework', h.id]"
                  [attr.data-testid]="'hw-' + h.title"
                >
                  <span class="m-chip" [class]="'tone-' + status[h.status].tone">
                    <ion-icon name="book-outline" aria-hidden="true" />
                  </span>
                  <span class="m-main">
                    <strong>{{ h.title }}</strong>
                    <span class="m-sub">{{ h.subject_name }}</span>
                    <span class="m-meta">
                      Due {{ h.due_at | date: 'EEE d MMM, h:mm a'
                      }}{{
                        h.marks !== null
                          ? ' · ' + h.marks + (h.max_marks ? ' / ' + h.max_marks : '') + ' marks'
                          : ''
                      }}
                    </span>
                  </span>
                  <span class="m-pill" [class]="'tone-' + status[h.status].tone">{{
                    status[h.status].label
                  }}</span>
                </a>
              }
            </div>
          }
        }
        <div class="m-pad"></div>
      }
    </ion-content>
  `,
})
export class HomeworkPage implements ViewWillEnter {
  private readonly children = inject(Children);
  private readonly api = inject(FamilyApi);
  protected readonly list = signal<MyHomeworkSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly status = WORK_STATUS;
  protected readonly groups = computed(() => {
    const all = this.list() ?? [];
    const todo = all
      .filter((h) => h.status === 'pending' || h.status === 'returned')
      .sort((a, b) => a.due_at.localeCompare(b.due_at));
    return [
      { title: 'To do', items: todo },
      { title: 'Earlier', items: all.filter((h) => !todo.includes(h)) },
    ];
  });

  constructor() {
    void this.children.load();
    effect(() => {
      if (this.children.current()) void this.load();
    });
  }

  /** Coming back from a homework may have changed its status. */
  ionViewWillEnter(): void {
    if (this.list()) void this.load(false);
  }

  async load(reset = true): Promise<void> {
    const child = this.children.current();
    if (!child) return;
    this.error.set(null);
    if (reset) this.list.set(null);
    try {
      const l = await firstValueFrom(this.api.homework(child.student_id));
      if (this.children.current()?.student_id === child.student_id) this.list.set(l);
    } catch (e) {
      this.error.set(problemText(e));
    }
  }

  protected async refresh(e: RefresherCustomEvent): Promise<void> {
    await this.load(false);
    await e.target.complete();
  }
}
