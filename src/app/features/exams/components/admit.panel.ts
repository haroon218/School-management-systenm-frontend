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
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { saveBlob } from '../../../shared/utils/download';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { ExamsApi } from '../data-access/exams.api';
import type { ExamDetail } from '../data-access/exams.models';
import {
  ADMIT_ERRORS,
  type AdmitCards,
  type AdmitStudent,
  type AdmitView,
  DEFAULT_ADMIT_INSTRUCTIONS,
  admitCounts,
  admitGroups,
  admitView,
  applyRelease,
} from '../data-access/admit.models';
import { ReturnDialog, type ReasonDialogData } from './return.dialog';

const VIEWS: { id: AdmitView; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'held', label: 'Held' },
  { id: 'released', label: 'Released' },
  { id: 'unseated', label: 'No seat' },
  { id: 'no_photo', label: 'No photo' },
];

/** The Admit cards tab: who gets a card, fee holds and releases, instructions and printing (E4). */
@Component({
  selector: 'app-admit-panel',
  imports: [
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let a = cards();
    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load admit cards" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!a) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else {
      @let n = counts();
      <ui-card class="mb-4">
        <div class="flex flex-wrap items-end gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold text-fg">Print admit cards</h2>
            <p class="text-sm text-fg-muted" aria-live="polite">
              {{ n.all - n.held }} of {{ n.all }} {{ n.all === 1 ? 'card' : 'cards' }} ready
              @if (n.held) {
                · <span class="text-warning">{{ n.held }} held for overdue fees</span>
              }
              @if (n.unseated) {
                · {{ n.unseated }} without a seat
              }
            </p>
          </div>
          @if (a.ready) {
            <label class="flex items-center gap-2 text-sm whitespace-nowrap text-fg">
              Print
              <select
                uiSelect
                class="w-52"
                name="printScope"
                [ngModel]="scope()"
                (ngModelChange)="scope.set($event)"
              >
                <option value="">Every class</option>
                @for (g of groups(); track g.class_id) {
                  <option [value]="'c:' + g.class_id">{{ g.class_name }}</option>
                  @if (g.sections.length > 1) {
                    @for (s of g.sections; track s.id) {
                      <option [value]="'s:' + s.id">
                        &nbsp;&nbsp;{{ g.class_name }} {{ s.name }} ({{ s.count }})
                      </option>
                    }
                  }
                }
              </select>
            </label>
            <button
              uiButton
              icon="download"
              [loading]="downloading()"
              [disabled]="n.all === n.held"
              (click)="download()"
            >
              Download PDF
            </button>
          }
        </div>
        @if (!a.ready) {
          <p class="mt-3 flex items-center gap-2 text-sm text-fg-muted">
            <ui-icon name="info" [size]="16" />
            Cards print once the date sheet is published (schedule the exam).
          </p>
        } @else if (!a.block_defaulters) {
          <p class="mt-3 text-sm text-fg-muted">
            Cards aren't held for overdue fees in this exam. Turn on “Block admit cards for
            defaulters” when editing the exam to hold them.
          </p>
        }
      </ui-card>

      @if (canEdit()) {
        <ui-card class="mb-4">
          <h2 class="text-base font-semibold text-fg">Instructions on the card</h2>
          <p class="mb-3 text-sm text-fg-muted">
            One per line. Leave empty to print the usual ones.
          </p>
          <textarea
            uiInput
            rows="4"
            maxlength="2000"
            name="instructions"
            aria-label="Instructions on the card"
            [placeholder]="defaults"
            [ngModel]="draft()"
            (ngModelChange)="draft.set($event)"
          ></textarea>
          @if (draft() !== a.instructions) {
            <div class="mt-3 flex gap-2">
              <button
                uiButton
                size="sm"
                [loading]="savingText()"
                [disabled]="draft().length > 2000"
                (click)="saveInstructions()"
              >
                Save instructions
              </button>
              <button uiButton variant="ghost" size="sm" (click)="draft.set(a.instructions)">
                Undo
              </button>
            </div>
          }
        </ui-card>
      }

      <ui-card flush>
        <div class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-5">
          <div class="flex flex-1 flex-wrap gap-1" role="group" aria-label="Show">
            @for (v of views; track v.id) {
              <button
                uiButton
                size="sm"
                [variant]="view() === v.id ? 'secondary' : 'ghost'"
                [attr.aria-pressed]="view() === v.id"
                (click)="view.set(v.id); picked.set([])"
              >
                {{ v.label }} <span class="text-fg-muted tabular-nums">{{ n[v.id] }}</span>
              </button>
            }
          </div>
          @if (picked().length && canEdit()) {
            <button uiButton size="sm" icon="check" (click)="release(picked())">
              Release {{ picked().length }}
            </button>
          }
        </div>
        @let rows = shown();
        @if (!rows.length) {
          <p class="px-5 py-8 text-center text-sm text-fg-muted">Nobody here.</p>
        } @else {
          <div class="overflow-x-auto">
            <table class="w-full min-w-[46rem] text-sm">
              <thead>
                <tr class="border-b border-border text-left text-xs text-fg-muted">
                  <th scope="col" class="w-10 px-4 py-2">
                    @if (canEdit() && heldShown().length) {
                      <input
                        type="checkbox"
                        class="size-4 accent-primary-600"
                        aria-label="Pick every held card"
                        [checked]="picked().length === heldShown().length"
                        (change)="pickAll($any($event.target).checked)"
                      />
                    }
                  </th>
                  <th scope="col" class="py-2 font-medium">Student</th>
                  <th scope="col" class="px-2 py-2 font-medium">Class</th>
                  <th scope="col" class="px-2 py-2 font-medium">Seat</th>
                  <th scope="col" class="px-2 py-2 text-right font-medium">Overdue</th>
                  <th scope="col" class="px-2 py-2 font-medium">Card</th>
                  <th scope="col" class="px-4 py-2"><span class="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                @for (s of rows; track s.enrollment_id) {
                  <tr class="border-b border-border last:border-0">
                    <td class="px-4 py-2.5">
                      @if (canEdit() && s.held) {
                        <input
                          type="checkbox"
                          class="size-4 accent-primary-600"
                          [attr.aria-label]="'Pick ' + s.full_name"
                          [checked]="picked().includes(s.enrollment_id)"
                          (change)="toggle(s.enrollment_id)"
                        />
                      }
                    </td>
                    <td class="py-2.5">
                      <span class="font-medium text-fg">{{ s.full_name }}</span>
                      <span class="block text-xs text-fg-muted">
                        {{ s.admission_no }}{{ s.roll_no ? ' · Roll ' + s.roll_no : '' }}
                        @if (!s.has_photo) {
                          · no photo
                        }
                      </span>
                    </td>
                    <td class="px-2 py-2.5 text-fg-muted">
                      {{ s.class_name }} {{ s.section_name }}
                    </td>
                    <td class="px-2 py-2.5 whitespace-nowrap text-fg-muted tabular-nums">
                      @if (s.seat_no) {
                        {{ s.seat_no }} <span class="text-xs">· {{ s.seat_room }}</span>
                      } @else {
                        —
                      }
                    </td>
                    <td class="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                      @if (s.overdue_minor) {
                        {{ s.overdue_minor | money }}
                      } @else {
                        <span class="text-fg-subtle">—</span>
                      }
                    </td>
                    <td class="px-2 py-2.5">
                      @if (s.held) {
                        <ui-badge tone="warning" dot>Held</ui-badge>
                      } @else if (s.released) {
                        <ui-badge tone="info" dot [attr.title]="s.released_reason"
                          >Released</ui-badge
                        >
                        <span class="block max-w-48 truncate text-xs text-fg-muted">{{
                          s.released_reason
                        }}</span>
                      } @else {
                        <ui-badge tone="success" dot>Ready</ui-badge>
                      }
                    </td>
                    <td class="px-4 py-2.5 text-right">
                      @if (canEdit()) {
                        @if (s.held) {
                          <button
                            uiButton
                            variant="outline"
                            size="sm"
                            (click)="release([s.enrollment_id])"
                          >
                            Release
                          </button>
                        } @else if (s.released) {
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            [loading]="busyId() === s.enrollment_id"
                            (click)="hold(s)"
                          >
                            Hold again
                          </button>
                        }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </ui-card>
    }
  `,
})
export class AdmitPanel {
  readonly exam = input.required<ExamDetail>();
  readonly canManage = input(false);

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);

  protected readonly views = VIEWS;
  protected readonly defaults = DEFAULT_ADMIT_INSTRUCTIONS;
  protected readonly cards = signal<AdmitCards | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly view = signal<AdmitView>('all');
  protected readonly picked = signal<string[]>([]);
  protected readonly scope = signal('');
  protected readonly draft = signal('');
  protected readonly savingText = signal(false);
  protected readonly downloading = signal(false);
  protected readonly busyId = signal<string | null>(null);
  private seq = 0;

  protected readonly counts = computed(() => admitCounts(this.cards()?.students ?? []));
  protected readonly groups = computed(() => admitGroups(this.cards()?.students ?? []));
  protected readonly shown = computed(() => admitView(this.cards()?.students ?? [], this.view()));
  protected readonly heldShown = computed(() => this.shown().filter((s) => s.held));
  protected readonly canEdit = computed(() => this.canManage() && !!this.cards()?.editable);

  constructor() {
    effect(() => {
      this.exam().id;
      this.exam().block_defaulters;
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    try {
      const a = await firstValueFrom(this.api.admitCards(this.exam().id));
      if (mine !== this.seq) return;
      this.cards.set(a);
      this.draft.set(a.instructions);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected toggle(id: string): void {
    this.picked.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  protected pickAll(on: boolean): void {
    this.picked.set(on ? this.heldShown().map((s) => s.enrollment_id) : []);
  }

  protected async saveInstructions(): Promise<void> {
    this.savingText.set(true);
    try {
      const a = await firstValueFrom(this.api.setAdmitInstructions(this.exam().id, this.draft()));
      this.cards.set(a);
      this.draft.set(a.instructions);
      this.toast.success('Instructions saved');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't save the instructions", ADMIT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.savingText.set(false);
    }
  }

  protected async release(ids: string[]): Promise<void> {
    const one =
      ids.length === 1 ? this.cards()?.students.find((s) => s.enrollment_id === ids[0]) : null;
    const reason = await firstValueFrom(
      this.dialogs.open<string, ReasonDialogData, ReturnDialog>(ReturnDialog, {
        title: one ? `Release ${one.full_name}'s card?` : `Release ${ids.length} cards?`,
        description:
          'The card prints even though fees are overdue. The reason is kept with the card.',
        label: 'Reason',
        confirm: 'Release',
        icon: 'check',
      }).closed,
    );
    if (!reason) return;
    try {
      await firstValueFrom(this.api.releaseAdmit(this.exam().id, ids, true, reason));
      this.cards.update((a) => (a ? applyRelease(a, ids, true, reason) : a));
      this.picked.set([]);
      this.toast.success(ids.length === 1 ? 'Card released' : `${ids.length} cards released`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't release", ADMIT_ERRORS[p.code] ?? p.detail);
    }
  }

  protected async hold(s: AdmitStudent): Promise<void> {
    this.busyId.set(s.enrollment_id);
    try {
      await firstValueFrom(this.api.releaseAdmit(this.exam().id, [s.enrollment_id], false));
      this.cards.update((a) => (a ? applyRelease(a, [s.enrollment_id], false, '') : a));
      this.toast.success(s.overdue_minor ? 'Card held again' : 'Release removed');
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't hold the card", ADMIT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busyId.set(null);
    }
  }

  protected async download(): Promise<void> {
    const sc = this.scope();
    const filter = sc.startsWith('c:')
      ? { class_id: sc.slice(2) }
      : sc.startsWith('s:')
        ? { section_id: sc.slice(2) }
        : {};
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.admitCardsPdf(this.exam().id, filter));
      saveBlob(blob, `${this.exam().name} admit cards.pdf`);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download the cards", ADMIT_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
