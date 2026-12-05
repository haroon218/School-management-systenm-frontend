import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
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
import { LearningNav } from '../components/learning-nav';
import { MyHomeworkDrawer, type MyHomeworkData } from '../components/my-homework.drawer';
import { HomeworkApi } from '../data-access/homework.api';
import {
  HOMEWORK_ERRORS,
  WORK_STATUS,
  type Attachment,
  type Child,
  type MyHomework,
  type MyHomeworkSummary,
  type WorkStatus,
} from '../data-access/homework.models';

/** `/learning/my` — families see their children's homework and hand work in. */
@Component({
  selector: 'app-my-homework-page',
  imports: [
    DatePipe,
    FormsModule,
    LearningNav,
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
      title="My children’s homework"
      description="What’s been set, what’s due, and the teacher’s feedback."
    />
    <app-learning-nav family />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load homework" [description]="err">
          <button uiButton variant="outline" (click)="start()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (children() === null) {
      <ui-card><ui-skeleton class="h-24" /></ui-card>
    } @else if (!children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school to link your account to your child’s record."
        />
      </ui-card>
    } @else {
      @if (children()!.length > 1) {
        <div class="mb-4">
          <select
            uiSelect
            class="sm:w-48!"
            aria-label="Child"
            [ngModel]="child()"
            (ngModelChange)="child.set($event); load()"
          >
            @for (c of children(); track c.student_id) {
              <option [value]="c.student_id">{{ c.full_name }}</option>
            }
          </select>
        </div>
      }
      @if (listError(); as err) {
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
            description="Homework the teachers publish shows up here."
          />
        </ui-card>
      } @else {
        <ui-card flush>
          <ul class="divide-y divide-border">
            @for (h of items(); track h.id) {
              <li>
                <button
                  type="button"
                  class="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface-2"
                  [attr.data-testid]="'my-' + h.title"
                  (click)="open(h)"
                >
                  <div class="min-w-0">
                    <p class="font-medium text-fg">{{ h.title }}</p>
                    <p class="text-xs text-fg-muted">
                      {{ h.subject_name }} · due {{ h.due_at | date: 'EEE d MMM, h:mm a' }}
                    </p>
                  </div>
                  <div class="flex items-center gap-2">
                    @if (h.marks !== null) {
                      <span class="text-sm text-fg tabular-nums"
                        >{{ h.marks }}/{{ h.max_marks }}</span
                      >
                    }
                    <ui-badge [tone]="tone(h.status)">{{ label(h.status) }}</ui-badge>
                  </div>
                </button>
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
    }
  `,
})
export class MyHomeworkPage {
  private readonly api = inject(HomeworkApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly child = signal('');
  protected readonly items = signal<MyHomeworkSummary[] | null>(null);
  protected readonly cursor = signal<string | undefined>(undefined);
  protected readonly more = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly listError = signal<string | null>(null);
  private seq = 0;

  constructor() {
    void this.start();
  }

  protected label(s: WorkStatus): string {
    return WORK_STATUS[s].label;
  }
  protected tone(s: WorkStatus) {
    return WORK_STATUS[s].tone;
  }

  async start(): Promise<void> {
    this.error.set(null);
    this.children.set(null);
    try {
      const cs = await firstValueFrom(this.api.children());
      this.children.set(cs);
      if (cs.length) {
        this.child.set(cs[0].student_id);
        void this.load();
      }
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.listError.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.myHomeworks(this.child()));
      if (mine !== this.seq) return;
      this.items.set(p.data);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      if (mine === this.seq) this.listError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(this.api.myHomeworks(this.child(), this.cursor()));
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.data]);
      this.cursor.set(p.meta.has_more ? p.meta.next_cursor : undefined);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected async open(s: MyHomeworkSummary): Promise<void> {
    const student = this.child();
    let h: MyHomework;
    try {
      h = await firstValueFrom(this.api.myHomework(s.id, student));
    } catch (e) {
      this.toast.error('Couldn’t open the homework', toProblem(e).detail);
      return;
    }
    this.drawer
      .open<MyHomework, MyHomeworkData, MyHomeworkDrawer>(
        MyHomeworkDrawer,
        {
          homework: h,
          open: (f) => void this.file(s.id, student, f),
          upload: (f) => firstValueFrom(this.api.uploadWork(s.id, student, f)),
          submit: (input) =>
            firstValueFrom(this.api.submit(s.id, { student_id: student, ...input })),
        },
        '34rem',
      )
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success('Work handed in', r.submission.late ? 'It was marked late.' : undefined);
        void this.load();
      });
  }

  private async file(id: string, student: string, f: Attachment): Promise<void> {
    try {
      const link = await firstValueFrom(this.api.myFileLink(id, student, f.id));
      if (!link.url) {
        this.toast.info('Downloads open the stored file (not available in the demo).');
        return;
      }
      window.open(link.url, '_blank', 'noopener');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t open the file', HOMEWORK_ERRORS[p.code] ?? p.detail);
    }
  }
}
