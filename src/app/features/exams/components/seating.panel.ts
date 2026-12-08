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
import {
  DialogService,
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiIcon,
  UiInput,
  UiSelect,
  UiSkeleton,
  UiSwitch,
} from '../../../shared/ui';
import { ExamsApi } from '../data-access/exams.api';
import { EXAM_ERRORS, type ExamDetail, type Lookups } from '../data-access/exams.models';
import {
  defaultGrid,
  doorList,
  type SeatOrder,
  type Seating,
  type SeatingRoom,
  type SeatingRoomInput,
  seatGrid,
  tintFor,
  usableSeats,
} from '../data-access/seating.models';

/** The Seating tab of an exam: rooms and their grids, the generator, room charts and door lists (E3). */
@Component({
  selector: 'app-seating-panel',
  imports: [
    FormsModule,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiSelect,
    UiSkeleton,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = seating();
    @if (error(); as err) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load the seating plan"
          [description]="err"
        >
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!s) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else {
      <div class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
        <p class="flex-1 text-sm text-fg-muted" aria-live="polite">
          <span class="font-semibold text-fg tabular-nums">{{ s.students }}</span>
          {{ s.students === 1 ? 'student sits' : 'students sit' }} this exam ·
          <span class="font-semibold text-fg tabular-nums">{{ s.seated }}</span> seated ·
          {{ seats() }} {{ seats() === 1 ? 'seat' : 'seats' }} in {{ rooms().length }}
          {{ rooms().length === 1 ? 'room' : 'rooms' }}
        </p>
        @if (s.seated) {
          <button uiButton variant="outline" size="sm" icon="printer" (click)="print()">
            Print charts
          </button>
        }
      </div>

      @if (canEdit()) {
        <ui-card class="mb-4 print:hidden">
          <h2 class="text-base font-semibold text-fg">Rooms</h2>
          <p class="mb-3 text-sm text-fg-muted">
            Rows run from the front of the room; seats are numbered across each row.
          </p>
          @if (!rooms().length) {
            <p class="mb-3 text-sm text-fg-muted">Add the rooms students sit in.</p>
          }
          <ul class="mb-3 space-y-2">
            @for (r of rooms(); track r.room_id; let i = $index) {
              <li
                class="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2"
              >
                <span class="min-w-32 flex-1 text-sm font-medium text-fg">
                  {{ roomName(r.room_id) }}
                  @if (capacityOf(r.room_id); as cap) {
                    <span class="block text-xs font-normal text-fg-muted">Seats {{ cap }}</span>
                  }
                </span>
                <label class="flex items-center gap-1.5 text-xs whitespace-nowrap text-fg-muted">
                  Rows
                  <input
                    uiInput
                    type="number"
                    min="1"
                    max="50"
                    class="w-20"
                    [name]="'rows' + i"
                    [attr.aria-label]="'Rows in ' + roomName(r.room_id)"
                    [ngModel]="r.rows"
                    (ngModelChange)="patchRoom(i, { rows: +$event })"
                  />
                </label>
                <label class="flex items-center gap-1.5 text-xs whitespace-nowrap text-fg-muted">
                  Seats a row
                  <input
                    uiInput
                    type="number"
                    min="1"
                    max="30"
                    class="w-20"
                    [name]="'cols' + i"
                    [attr.aria-label]="'Seats a row in ' + roomName(r.room_id)"
                    [ngModel]="r.cols"
                    (ngModelChange)="patchRoom(i, { cols: +$event })"
                  />
                </label>
                <span class="w-24 text-right text-xs text-fg-muted tabular-nums"
                  >{{ usable(r) }} usable</span
                >
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="trash"
                  [attr.aria-label]="'Remove ' + roomName(r.room_id)"
                  (click)="removeRoom(i)"
                ></button>
              </li>
            }
          </ul>
          @if (roomProblem(); as msg) {
            <p class="mb-3 text-sm text-danger" role="alert">{{ msg }}</p>
          }
          <div class="flex flex-wrap items-center gap-2">
            @if (freeRooms().length) {
              <div class="w-64">
                <select
                  uiSelect
                  class="w-56"
                  aria-label="Add a room"
                  (change)="addRoom($any($event.target).value); $any($event.target).value = ''"
                >
                  <option value="">Add a room…</option>
                  @for (r of freeRooms(); track r.id) {
                    <option [value]="r.id">
                      {{ r.name }}{{ r.capacity ? ' (' + r.capacity + ')' : '' }}
                    </option>
                  }
                </select>
              </div>
            }
            @if (roomsDirty()) {
              <button uiButton variant="ghost" size="sm" (click)="resetRooms()">Undo</button>
              <button
                uiButton
                size="sm"
                [loading]="busy() === 'rooms'"
                [disabled]="!!busy() || !!roomProblem()"
                (click)="saveRooms()"
              >
                Save rooms
              </button>
            }
          </div>

          <div class="mt-5 border-t border-border pt-4">
            <h3 class="mb-3 text-sm font-semibold text-fg">Seat students</h3>
            <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
              <ui-switch
                name="mix"
                [ngModel]="mix()"
                (ngModelChange)="mix.set($event)"
                description="Neighbouring columns hold different classes."
              >
                Mix classes
              </ui-switch>
              <ui-switch
                name="gap"
                [ngModel]="gap()"
                (ngModelChange)="gap.set($event)"
                description="Every other column stays empty."
              >
                Leave gaps
              </ui-switch>
              <label class="flex items-center gap-2 text-sm whitespace-nowrap text-fg">
                Order by
                <select
                  uiSelect
                  class="w-40"
                  name="order"
                  [ngModel]="order()"
                  (ngModelChange)="order.set($event)"
                >
                  <option value="roll">Roll number</option>
                  <option value="name">Name</option>
                  <option value="admission">Admission no</option>
                </select>
              </label>
            </div>
            <div class="mt-4 flex flex-wrap gap-2">
              <button
                uiButton
                icon="users"
                [loading]="busy() === 'generate'"
                [disabled]="!!busy() || roomsDirty() || !s.rooms.length"
                [title]="roomsDirty() ? 'Save the rooms first.' : ''"
                (click)="generate()"
              >
                {{ s.seated ? 'Seat again' : 'Seat students' }}
              </button>
              @if (s.seated) {
                <button
                  uiButton
                  variant="ghost"
                  [loading]="busy() === 'clear'"
                  [disabled]="!!busy()"
                  (click)="clear()"
                >
                  Clear seats
                </button>
              }
            </div>
          </div>
        </ui-card>
      } @else if (!s.editable && !s.seated) {
        <ui-card>
          <ui-empty-state
            icon="users"
            title="No seating plan"
            description="Seating is planned before marks entry opens."
          />
        </ui-card>
      }

      @if (!s.seated && s.editable && !canEdit()) {
        <ui-card>
          <ui-empty-state
            icon="users"
            title="No seating plan yet"
            description="The exam office seats students before the exam starts."
          />
        </ui-card>
      }

      @for (r of s.rooms; track r.room_id) {
        @if (r.seats.length) {
          <ui-card flush class="mb-4 print:break-after-page print:border-0 print:shadow-none">
            <div
              class="flex flex-wrap items-baseline gap-x-3 border-b border-border px-4 py-3 sm:px-5"
            >
              <h2 class="flex-1 text-base font-semibold text-fg">
                {{ r.name }} <span class="text-sm font-normal text-fg-muted">{{ r.code }}</span>
              </h2>
              <span class="text-sm text-fg-muted tabular-nums"
                >{{ r.seats.length }} of {{ r.usable }} seats</span
              >
            </div>
            <div class="grid gap-5 p-4 sm:p-5 lg:grid-cols-[1fr_16rem]">
              <div class="overflow-x-auto">
                <p
                  class="mb-2 rounded bg-surface-2 py-1 text-center text-xs font-medium text-fg-muted"
                >
                  Front
                </p>
                <div
                  class="grid gap-1"
                  [style.grid-template-columns]="'repeat(' + r.cols + ', minmax(4.5rem, 1fr))'"
                  role="grid"
                  [attr.aria-label]="'Seating chart, ' + r.name"
                >
                  @for (row of grid(r); track $index; let ri = $index) {
                    @for (seat of row; track $index; let ci = $index) {
                      @if (seat) {
                        <div
                          role="gridcell"
                          class="rounded-md border border-border px-1.5 py-1 text-xs leading-tight"
                          [class]="tint(seat.class_id)"
                          [title]="
                            seat.full_name + ' · ' + seat.class_name + ' ' + seat.section_name
                          "
                        >
                          <span class="block text-[0.65rem] text-fg-muted tabular-nums">{{
                            seat.seat_no
                          }}</span>
                          <span class="block truncate font-medium text-fg">{{
                            seat.roll_no ? 'Roll ' + seat.roll_no : seat.admission_no
                          }}</span>
                          <span class="block truncate text-fg-muted"
                            >{{ seat.class_name }} {{ seat.section_name }}</span
                          >
                        </div>
                      } @else {
                        <div
                          role="gridcell"
                          class="rounded-md border border-dashed border-border px-1.5 py-1 text-[0.65rem] text-fg-subtle"
                          [attr.aria-label]="'Empty seat, row ' + (ri + 1) + ' seat ' + (ci + 1)"
                        >
                          {{ ri * r.cols + ci + 1 }}
                        </div>
                      }
                    }
                  }
                </div>
              </div>
              <div>
                <h3 class="mb-2 text-sm font-semibold text-fg">Door list</h3>
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-border text-left text-xs text-fg-muted">
                      <th scope="col" class="py-1.5 font-medium">Class</th>
                      <th scope="col" class="py-1.5 font-medium">Rolls</th>
                      <th scope="col" class="py-1.5 text-right font-medium">Seats</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (d of door(r); track d.label) {
                      <tr class="border-b border-border last:border-0">
                        <th scope="row" class="py-1.5 text-left font-medium text-fg">
                          <span
                            class="mr-1.5 inline-block size-2.5 rounded-sm border border-border align-middle"
                            [class]="tint(classOf(r, d.label))"
                            aria-hidden="true"
                          ></span
                          >{{ d.label }}
                          <span class="font-normal text-fg-muted">({{ d.count }})</span>
                        </th>
                        <td class="py-1.5 text-fg-muted tabular-nums">{{ d.rolls }}</td>
                        <td class="py-1.5 text-right text-fg-muted tabular-nums">{{ d.seats }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </ui-card>
        }
      }
      @if (s.seated && s.seated < s.students) {
        <p class="flex items-center gap-2 text-sm text-warning print:hidden" role="status">
          <ui-icon name="warning" [size]="16" />
          {{ s.students - s.seated }}
          {{ s.students - s.seated === 1 ? 'student has' : 'students have' }}
          joined since the plan was made; seat students again.
        </p>
      }
    }
  `,
})
export class SeatingPanel {
  readonly exam = input.required<ExamDetail>();
  readonly lookups = input<Lookups | null>(null);
  readonly canManage = input(false);

  private readonly api = inject(ExamsApi);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);

  protected readonly seating = signal<Seating | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rooms = signal<SeatingRoomInput[]>([]);
  protected readonly mix = signal(true);
  protected readonly gap = signal(false);
  protected readonly order = signal<SeatOrder>('roll');
  protected readonly busy = signal<'rooms' | 'generate' | 'clear' | null>(null);
  private seq = 0;

  protected readonly canEdit = computed(() => this.canManage() && !!this.seating()?.editable);
  protected readonly classIds = computed(() => this.exam().class_list.map((c) => c.id));
  protected readonly seats = computed(() => this.rooms().reduce((n, r) => n + this.usable(r), 0));
  protected readonly roomsDirty = computed(() => {
    const saved = (this.seating()?.rooms ?? []).map((r) => ({
      room_id: r.room_id,
      rows: r.rows,
      cols: r.cols,
    }));
    return JSON.stringify(saved) !== JSON.stringify(this.rooms());
  });
  protected readonly roomProblem = computed(() => {
    const bad = this.rooms().find(
      (r) => !(r.rows >= 1 && r.rows <= 50 && r.cols >= 1 && r.cols <= 30),
    );
    return bad
      ? `${this.roomName(bad.room_id)}: rows run from 1 to 50 and seats a row from 1 to 30.`
      : null;
  });
  protected readonly freeRooms = computed(() =>
    (this.lookups()?.rooms ?? []).filter((r) => !this.rooms().some((x) => x.room_id === r.id)),
  );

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
      const s = await firstValueFrom(this.api.seating(this.exam().id));
      if (mine === this.seq) this.adopt(s);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  private adopt(s: Seating): void {
    this.seating.set(s);
    this.rooms.set(s.rooms.map((r) => ({ room_id: r.room_id, rows: r.rows, cols: r.cols })));
    this.mix.set(s.options.mix);
    this.gap.set(s.options.gap);
    this.order.set(s.options.order);
  }

  protected roomName(id: string): string {
    return (
      this.lookups()?.rooms.find((r) => r.id === id)?.name ??
      this.seating()?.rooms.find((r) => r.room_id === id)?.name ??
      'Room'
    );
  }

  protected capacityOf(id: string): number | null {
    return this.lookups()?.rooms.find((r) => r.id === id)?.capacity ?? null;
  }

  protected usable(r: SeatingRoomInput): number {
    return r.rows >= 1 && r.cols >= 1 ? usableSeats(r.rows, r.cols, this.gap()).length : 0;
  }

  protected addRoom(id: string): void {
    if (!id) return;
    this.rooms.update((l) => [...l, { room_id: id, ...defaultGrid(this.capacityOf(id)) }]);
  }

  protected patchRoom(i: number, patch: Partial<SeatingRoomInput>): void {
    this.rooms.update((l) => l.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  protected removeRoom(i: number): void {
    this.rooms.update((l) => l.filter((_, j) => j !== i));
  }

  protected resetRooms(): void {
    const s = this.seating();
    if (s) this.rooms.set(s.rooms.map((r) => ({ room_id: r.room_id, rows: r.rows, cols: r.cols })));
  }

  protected grid = (r: SeatingRoom) => seatGrid(r);
  protected door = (r: SeatingRoom) => doorList(r);
  protected tint = (classId: string) => tintFor(this.classIds(), classId);
  protected classOf(r: SeatingRoom, label: string): string {
    return (
      r.seats.find((s) => `${s.class_name}${s.section_name ? ' ' + s.section_name : ''}` === label)
        ?.class_id ?? ''
    );
  }

  protected async saveRooms(): Promise<void> {
    if (this.seating()?.seated) {
      const ok = await this.dialogs.confirm({
        title: 'Change the rooms?',
        message: 'Every seat is cleared; seat students again afterwards.',
        confirmText: 'Save rooms',
      });
      if (!ok) return;
    }
    await this.run(
      'rooms',
      () => this.api.saveSeatingRooms(this.exam().id, this.rooms()),
      'Rooms saved',
    );
  }

  protected async generate(): Promise<void> {
    await this.run(
      'generate',
      () =>
        this.api.generateSeating(this.exam().id, {
          mix: this.mix(),
          gap: this.gap(),
          order: this.order(),
        }),
      'Students seated',
    );
  }

  protected async clear(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Clear every seat?',
      message: 'The rooms stay; you can seat students again.',
      confirmText: 'Clear seats',
      tone: 'danger',
    });
    if (ok) await this.run('clear', () => this.api.clearSeating(this.exam().id), 'Seats cleared');
  }

  protected print(): void {
    window.print();
  }

  private async run(
    kind: 'rooms' | 'generate' | 'clear',
    fn: () => ReturnType<ExamsApi['seating']>,
    done: string,
  ): Promise<void> {
    this.busy.set(kind);
    try {
      this.adopt(await firstValueFrom(fn()));
      this.toast.success(done);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't update the seating plan", EXAM_ERRORS[p.code] ?? p.detail);
    } finally {
      this.busy.set(null);
    }
  }
}
