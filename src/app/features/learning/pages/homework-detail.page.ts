import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { HomeworkFormDrawer, type HomeworkFormData } from '../components/homework-form.drawer';
import { ReviewDrawer, type ReviewData } from '../components/review.drawer';
import { HomeworkApi } from '../data-access/homework.api';
import {
  HOMEWORK_ERRORS,
  WORK_STATUS,
  type Attachment,
  type Homework,
  type RosterEntry,
  type WorkStatus,
} from '../data-access/homework.models';

/** `/learning/:id` — one homework: details, handouts and who has handed it in. */
@Component({
  selector: 'app-homework-detail-page',
  imports: [DatePipe, UiBadge, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="hw()?.title ?? 'Homework'"
      [description]="
        hw() ? hw()!.class_name + ' ' + hw()!.section_name + ' · ' + hw()!.subject_name : ''
      "
      [breadcrumbs]="[
        { label: 'Learning' },
        { label: 'Homework', link: '/learning' },
        { label: hw()?.title ?? 'Homework' },
      ]"
    >
      @if (hw()?.can_edit) {
        @if (hw()!.status === 'draft') {
          <button uiButton variant="ghost" icon="trash" (click)="remove()">Delete</button>
        }
        <button uiButton variant="outline" icon="pencil" (click)="edit()">Edit</button>
        @if (hw()!.status === 'draft') {
          <button uiButton icon="send" [loading]="publishing()" (click)="publish()">Publish</button>
        }
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load this homework" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!hw()) {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    } @else {
      @let h = hw()!;
      <div class="grid gap-4 lg:grid-cols-3">
        <ui-card>
          <dl class="flex flex-col gap-3 text-sm">
            <div>
              <dt class="text-fg-muted">Status</dt>
              <dd>
                @if (h.status === 'published') {
                  <ui-badge tone="success">Published</ui-badge>
                } @else {
                  <ui-badge tone="neutral">Draft · families can’t see it yet</ui-badge>
                }
              </dd>
            </div>
            <div>
              <dt class="text-fg-muted">Due</dt>
              <dd class="text-fg" data-testid="hw-due">
                {{ h.due_at | date: 'EEE d MMM y, h:mm a' }}
                {{ h.allow_late ? '· late work accepted' : '' }}
              </dd>
            </div>
            <div>
              <dt class="text-fg-muted">Marked out of</dt>
              <dd class="text-fg">{{ h.max_marks ?? 'Not marked' }}</dd>
            </div>
            <div>
              <dt class="text-fg-muted">Set by</dt>
              <dd class="text-fg">
                {{ h.created_by_name }} on {{ h.assigned_on | date: 'd MMM' }}
              </dd>
            </div>
            @if (h.description) {
              <div>
                <dt class="text-fg-muted">Instructions</dt>
                <dd class="whitespace-pre-line text-fg">{{ h.description }}</dd>
              </div>
            }
            @if (h.attachments.length) {
              <div>
                <dt class="text-fg-muted">Handouts</dt>
                <dd class="flex flex-col items-start">
                  @for (f of h.attachments; track f.id) {
                    <button uiButton variant="ghost" size="sm" icon="paperclip" (click)="open(f)">
                      {{ f.file_name }}
                    </button>
                  }
                </dd>
              </div>
            }
          </dl>
        </ui-card>

        <ui-card class="lg:col-span-2" flush>
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3"
          >
            <h2 class="font-medium text-fg">Students</h2>
            @if (roster(); as r) {
              <span class="text-sm text-fg-muted" data-testid="hw-counts">
                {{ counts().in }} of {{ r.length }} handed in · {{ counts().graded }} graded
              </span>
            }
          </div>
          @if (h.status === 'draft') {
            <ui-empty-state
              icon="send"
              title="Not published yet"
              description="Publish the homework to collect work from the class."
            />
          } @else if (rosterError(); as err) {
            <ui-empty-state icon="circle-alert" title="Couldn't load students" [description]="err">
              <button uiButton variant="outline" (click)="loadRoster()">Try again</button>
            </ui-empty-state>
          } @else if (!roster()) {
            <div class="flex flex-col gap-2 p-4">
              @for (i of [1, 2, 3]; track i) {
                <ui-skeleton class="h-10" />
              }
            </div>
          } @else if (!roster()!.length) {
            <ui-empty-state
              icon="users"
              title="No students in this section"
              description="Students enrolled in the section appear here."
            />
          } @else {
            <ul class="divide-y divide-border">
              @for (r of roster(); track r.student_id) {
                <li
                  class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                  [attr.data-testid]="'row-' + r.full_name"
                >
                  <div class="min-w-0">
                    <p class="text-sm font-medium text-fg">{{ r.full_name }}</p>
                    <p class="text-xs text-fg-muted">
                      {{ r.roll_no ? 'Roll ' + r.roll_no : r.admission_no }}
                      @if (r.submitted_at) {
                        · in {{ r.submitted_at | date: 'd MMM, h:mm a' }}
                      }
                    </p>
                  </div>
                  <div class="flex items-center gap-3">
                    @if (r.marks !== null) {
                      <span class="text-sm text-fg tabular-nums"
                        >{{ r.marks }}/{{ h.max_marks }}</span
                      >
                    }
                    <ui-badge [tone]="tone(r.status)">{{ label(r.status) }}</ui-badge>
                    @if (canReview()) {
                      <button uiButton variant="outline" size="sm" (click)="review(r)">
                        Review
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    }
  `,
})
export class HomeworkDetailPage {
  readonly id = input.required<string>();
  private readonly api = inject(HomeworkApi);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly hw = signal<Homework | null>(null);
  protected readonly roster = signal<RosterEntry[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rosterError = signal<string | null>(null);
  protected readonly publishing = signal(false);
  protected readonly canReview = computed(
    () =>
      !!this.hw()?.can_edit ||
      this.auth.canAny(['learning.homework.assign', 'learning.homework.manage']),
  );
  protected readonly counts = computed(() => {
    const r = this.roster() ?? [];
    return {
      in: r.filter((x) => x.submitted_at && x.status !== 'returned').length,
      graded: r.filter((x) => x.status === 'graded').length,
    };
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  protected label(s: WorkStatus): string {
    return WORK_STATUS[s].label;
  }
  protected tone(s: WorkStatus) {
    return WORK_STATUS[s].tone;
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.hw.set(null);
    this.roster.set(null);
    try {
      const h = await firstValueFrom(this.api.homework(this.id()));
      this.hw.set(h);
      if (h.status === 'published') void this.loadRoster();
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  async loadRoster(): Promise<void> {
    this.rosterError.set(null);
    this.roster.set(null);
    try {
      this.roster.set(await firstValueFrom(this.api.roster(this.id())));
    } catch (e) {
      this.rosterError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async open(f: Attachment): Promise<void> {
    try {
      const link = await firstValueFrom(this.api.fileLink(this.id(), f.id));
      if (!link.url) {
        this.toast.info('Downloads open the stored file (not available in the demo).');
        return;
      }
      window.open(link.url, '_blank', 'noopener');
    } catch (e) {
      this.toast.error('Couldn’t open the file', toProblem(e).detail);
    }
  }

  protected async edit(): Promise<void> {
    let targets;
    try {
      targets = await firstValueFrom(this.api.targets());
    } catch (e) {
      this.toast.error('Couldn’t load your classes', toProblem(e).detail);
      return;
    }
    this.drawer
      .open<Homework, HomeworkFormData, HomeworkFormDrawer>(
        HomeworkFormDrawer,
        {
          targets,
          homework: this.hw()!,
          upload: (f) => firstValueFrom(this.api.uploadHandout(f)),
          save: (input) => firstValueFrom(this.api.save(this.id(), input)),
        },
        '40rem',
      )
      .closed.subscribe((h) => {
        if (!h) return;
        this.toast.success(
          h.status === 'published' && this.hw()!.status === 'draft'
            ? 'Homework published'
            : 'Saved',
        );
        void this.load();
      });
  }

  protected async publish(): Promise<void> {
    this.publishing.set(true);
    try {
      await firstValueFrom(this.api.publish(this.id()));
      this.toast.success('Homework published', 'Families can see it now.');
      void this.load();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t publish', HOMEWORK_ERRORS[p.code] ?? p.detail);
    } finally {
      this.publishing.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Delete this homework?',
      message: 'The draft and its handouts are removed.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(this.id()));
      this.toast.success('Homework deleted');
      void this.router.navigate(['/learning']);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t delete', HOMEWORK_ERRORS[p.code] ?? p.detail);
    }
  }

  protected review(r: RosterEntry): void {
    const h = this.hw()!;
    this.drawer
      .open<RosterEntry, ReviewData, ReviewDrawer>(
        ReviewDrawer,
        {
          entry: r,
          maxMarks: h.max_marks,
          open: (f) => void this.open(f),
          review: (input) => firstValueFrom(this.api.review(this.id(), r.student_id, input)),
        },
        '32rem',
      )
      .closed.subscribe((e) => {
        if (!e) return;
        this.toast.success(WORK_STATUS[e.status].label, e.full_name ?? undefined);
        this.roster.update((xs) =>
          (xs ?? []).map((x) => (x.student_id === e.student_id ? { ...x, ...e } : x)),
        );
      });
  }
}
