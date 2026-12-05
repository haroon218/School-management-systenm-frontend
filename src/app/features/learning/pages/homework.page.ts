import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { HomeworkFormDrawer, type HomeworkFormData } from '../components/homework-form.drawer';
import { LearningNav } from '../components/learning-nav';
import { HomeworkApi } from '../data-access/homework.api';
import {
  sectionsOf,
  type Homework,
  type HomeworkStatus,
  type HomeworkSummary,
  type Target,
} from '../data-access/homework.models';
import { HW_SET } from '../data-access/homework.perms';

/** `/learning` — homework set for the sections a teacher teaches (or the whole school). */
@Component({
  selector: 'app-homework-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    LearningNav,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Homework"
      description="Set work for your classes, see who has handed it in, and grade it."
      [breadcrumbs]="[{ label: 'Learning' }, { label: 'Homework' }]"
    >
      <button *hasPermission="setPerm" uiButton icon="plus" (click)="create()">Set homework</button>
    </ui-page-header>
    <app-learning-nav />

    <div class="mb-4 flex flex-wrap gap-3">
      <select
        uiSelect
        class="sm:w-48!"
        aria-label="Section"
        [ngModel]="section()"
        (ngModelChange)="section.set($event); load()"
      >
        <option value="">All sections</option>
        @for (s of sections(); track s.id) {
          <option [value]="s.id">{{ s.label }}</option>
        }
      </select>
      <select
        uiSelect
        class="sm:w-40!"
        aria-label="Status"
        [ngModel]="status()"
        (ngModelChange)="status.set($event); load()"
      >
        <option value="">Any status</option>
        <option value="published">Published</option>
        <option value="draft">Draft</option>
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load homework" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card
        ><div class="flex flex-col gap-2">
          @for (i of [1, 2, 3]; track i) {
            <ui-skeleton class="h-12" />
          }</div
      ></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="book-open"
          title="No homework yet"
          description="Homework you set appears here, newest due date first."
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (h of items(); track h.id) {
            <li>
              <a
                class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2"
                [routerLink]="['/learning', h.id]"
                [attr.data-testid]="'hw-' + h.title"
              >
                <div class="min-w-0">
                  <p class="font-medium text-fg">
                    {{ h.title }}
                    @if (h.status === 'draft') {
                      <ui-badge tone="neutral" class="ml-1">Draft</ui-badge>
                    }
                  </p>
                  <p class="text-xs text-fg-muted">
                    {{ h.class_name }} {{ h.section_name }} · {{ h.subject_name }} · due
                    {{ h.due_at | date: 'EEE d MMM, h:mm a' }}
                  </p>
                </div>
                @if (h.status === 'published') {
                  <span class="text-sm text-fg-muted tabular-nums">
                    {{ h.submitted_count }} of {{ h.student_count }} in ·
                    {{ h.graded_count }} graded
                  </span>
                }
              </a>
            </li>
          }
        </ul>
      </ui-card>
      @if (cursor()) {
        <div class="mt-4 flex justify-center">
          <button uiButton variant="outline" [loading]="more()" (click)="loadMore()">
            Load more
          </button>
        </div>
      }
    }
  `,
})
export class HomeworkPage {
  private readonly api = inject(HomeworkApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly setPerm = HW_SET;
  protected readonly section = signal('');
  protected readonly status = signal<HomeworkStatus | ''>('');
  protected readonly targets = signal<Target[]>([]);
  protected readonly sections = computed(() => sectionsOf(this.targets()));
  protected readonly items = signal<HomeworkSummary[] | null>(null);
  protected readonly cursor = signal<string | undefined>(undefined);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.load();
    firstValueFrom(this.api.targets()).then(
      (t) => this.targets.set(t),
      () => undefined,
    );
  }

  private filter() {
    return { section_id: this.section() || undefined, status: this.status() || undefined };
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.homeworks(this.filter()));
      if (mine !== this.seq) return;
      this.items.set(p.data);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(
        this.api.homeworks({ ...this.filter(), cursor: this.cursor() }),
      );
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.data]);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected async create(): Promise<void> {
    let targets = this.targets();
    if (!targets.length) {
      try {
        targets = await firstValueFrom(this.api.targets());
        this.targets.set(targets);
      } catch (e) {
        this.toast.error('Couldn’t load your classes', toProblem(e).detail);
        return;
      }
    }
    if (!targets.length) {
      this.toast.info('You aren’t assigned to teach any section this year.');
      return;
    }
    this.drawer
      .open<Homework, HomeworkFormData, HomeworkFormDrawer>(
        HomeworkFormDrawer,
        {
          targets,
          upload: (f) => firstValueFrom(this.api.uploadHandout(f)),
          save: (input) => firstValueFrom(this.api.save(null, input)),
        },
        '40rem',
      )
      .closed.subscribe((h) => {
        if (!h) return;
        this.toast.success(h.status === 'published' ? 'Homework published' : 'Draft saved');
        void this.router.navigate(['/learning', h.id]);
      });
  }
}
