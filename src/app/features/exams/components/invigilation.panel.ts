import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiSelect,
  UiSkeleton,
} from '../../../shared/ui';
import { ExamsApi } from '../data-access/exams.api';
import { EXAM_ERRORS, type ExamDetail, type Lookups } from '../data-access/exams.models';
import type { Roster } from '../data-access/seating.models';

/** The Invigilation tab: who watches which room at each sitting, and an even auto-roster (E3). */
@Component({
  selector: 'app-invigilation-panel',
  imports: [DatePipe, FormsModule, UiButton, UiCard, UiEmptyState, UiIcon, UiSelect, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = roster();
    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the roster" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!r) {
      <ui-card><ui-skeleton class="h-48 w-full" /></ui-card>
    } @else {
      @if (canEdit()) {
        <ui-card class="mb-4 print:hidden">
          <h2 class="text-base font-semibold text-fg">Assign invigilators</h2>
          <p class="mb-3 text-sm text-fg-muted">
            Pick who can invigilate. Duties are shared out evenly, and nobody watches two rooms at
            the same sitting. This replaces the invigilators on every dated paper with a room.
          </p>
          @let st = staff();
          @if (!st.length) {
            <p class="text-sm text-fg-muted">No staff found for this branch.</p>
          } @else {
            <div class="mb-2 flex items-center gap-3">
              <label class="flex items-center gap-2 text-sm font-medium text-fg">
                <input
                  type="checkbox"
                  class="size-4 accent-primary-600"
                  [checked]="picked().size === st.length"
                  [indeterminate]="picked().size > 0 && picked().size < st.length"
                  (change)="toggleAll($any($event.target).checked)"
                />
                All staff
              </label>
              <span class="text-xs text-fg-muted tabular-nums">{{ picked().size }} picked</span>
            </div>
            <ul
              class="mb-4 grid max-h-56 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3"
            >
              @for (p of st; track p.id) {
                <li>
                  <label class="flex items-center gap-2 py-0.5 text-sm text-fg">
                    <input
                      type="checkbox"
                      class="size-4 accent-primary-600"
                      [checked]="picked().has(p.id)"
                      (change)="toggle(p.id)"
                    />
                    <span class="truncate">{{ p.full_name }}</span>
                    <span class="text-xs text-fg-muted">{{ p.employee_code }}</span>
                  </label>
                </li>
              }
            </ul>
            <div class="flex flex-wrap items-center gap-3">
              <label class="flex items-center gap-2 text-sm whitespace-nowrap text-fg">
                Per room
                <select
                  uiSelect
                  class="w-20"
                  name="perRoom"
                  [ngModel]="perRoom()"
                  (ngModelChange)="perRoom.set(+$event)"
                >
                  <option [value]="1">1</option>
                  <option [value]="2">2</option>
                  <option [value]="3">3</option>
                </select>
              </label>
              <button
                uiButton
                icon="users"
                [loading]="busy()"
                [disabled]="busy() || !picked().size || !r.sittings.length"
                (click)="auto()"
              >
                Assign evenly
              </button>
            </div>
          }
        </ui-card>
      }

      @if (r.short) {
        <p
          class="mb-4 flex items-center gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg"
          role="status"
        >
          <ui-icon name="warning" [size]="16" class="text-warning" />
          {{ r.short }} {{ r.short === 1 ? 'room is' : 'rooms are' }} short of invigilators. Pick
          more staff or fewer per room.
        </p>
      }

      @if (!r.sittings.length) {
        <ui-card>
          <ui-empty-state
            icon="calendar"
            title="No sittings yet"
            description="Give papers a date, a time and a room on the date sheet first."
          />
        </ui-card>
      } @else {
        <div class="grid gap-4 lg:grid-cols-[1fr_16rem]">
          <ui-card flush>
            <div class="overflow-x-auto">
              <table class="w-full min-w-[36rem] text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th scope="col" class="px-4 py-2 font-medium">Sitting</th>
                    <th scope="col" class="px-2 py-2 font-medium">Room</th>
                    <th scope="col" class="px-2 py-2 text-right font-medium">Students</th>
                    <th scope="col" class="px-4 py-2 font-medium">Invigilators</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of r.sittings; track s.date + s.start) {
                    @for (d of s.rooms; track d.room_id; let first = $first) {
                      <tr class="border-b border-border last:border-0 align-top">
                        @if (first) {
                          <th
                            scope="rowgroup"
                            class="px-4 py-2.5 text-left font-medium whitespace-nowrap text-fg"
                            [attr.rowspan]="s.rooms.length"
                          >
                            {{ s.date | date: 'EEE d MMM' }}
                            <span class="block text-xs font-normal text-fg-muted tabular-nums"
                              >{{ s.start }}–{{ s.end }}</span
                            >
                            <span class="block max-w-48 text-xs font-normal text-fg-muted">{{
                              s.papers.join(', ')
                            }}</span>
                          </th>
                        }
                        <td class="px-2 py-2.5 text-fg">{{ d.room_name }}</td>
                        <td class="px-2 py-2.5 text-right text-fg-muted tabular-nums">
                          {{ d.students }}
                        </td>
                        <td class="px-4 py-2.5">
                          @if (d.staff.length) {
                            {{ names(d.staff) }}
                          } @else {
                            <span class="text-warning">Nobody yet</span>
                          }
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </ui-card>
          <ui-card>
            <h2 class="mb-2 text-sm font-semibold text-fg">Duties per person</h2>
            @if (!r.load.length) {
              <p class="text-sm text-fg-muted">Nobody is on duty yet.</p>
            } @else {
              <ul class="space-y-1 text-sm">
                @for (l of r.load; track l.employee_id) {
                  <li class="flex justify-between gap-2">
                    <span class="truncate text-fg">{{ l.full_name }}</span>
                    <span class="text-fg-muted tabular-nums">{{ l.duties }}</span>
                  </li>
                }
              </ul>
            }
          </ui-card>
        </div>
      }
    }
  `,
})
export class InvigilationPanel {
  readonly exam = input.required<ExamDetail>();
  readonly lookups = input<Lookups | null>(null);
  readonly canManage = input(false);
  /** Fires when the roster rewrote paper invigilators, so the page can reload the exam. */
  readonly changed = output<void>();

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);

  protected readonly roster = signal<Roster | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly picked = signal<Set<string>>(new Set());
  protected readonly perRoom = signal(1);
  protected readonly busy = signal(false);
  private seq = 0;

  protected readonly staff = computed(() => this.lookups()?.staff ?? []);
  protected readonly canEdit = computed(() => {
    const e = this.exam();
    return (
      this.canManage() && !e.year_closed && ['draft', 'scheduled', 'ongoing'].includes(e.status)
    );
  });

  constructor() {
    effect(() => {
      this.exam().id;
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    try {
      const r = await firstValueFrom(this.api.invigilation(this.exam().id));
      if (mine !== this.seq) return;
      this.roster.set(r);
      if (!this.picked().size && r.load.length) {
        this.picked.set(new Set(r.load.map((l) => l.employee_id)));
      }
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected names = (staff: { name: string }[]) => staff.map((s) => s.name).join(', ');

  protected toggle(id: string): void {
    this.picked.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  protected toggleAll(on: boolean): void {
    this.picked.set(on ? new Set(this.staff().map((s) => s.id)) : new Set());
  }

  protected async auto(): Promise<void> {
    this.busy.set(true);
    try {
      const r = await firstValueFrom(
        this.api.autoInvigilate(this.exam().id, [...this.picked()], this.perRoom()),
      );
      this.roster.set(r);
      this.toast.success(
        'Invigilators assigned',
        r.short ? 'Some rooms are still short.' : 'Every room has cover.',
      );
      this.changed.emit();
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't assign invigilators", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(false);
    }
  }
}
