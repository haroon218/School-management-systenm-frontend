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
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AllocateDrawer, type AllocateFormData } from '../components/allocate.drawer';
import { EndStayDrawer, type EndStayData } from '../components/end-stay.drawer';
import { HostelDrawer, type HostelFormData } from '../components/hostel.drawer';
import { HostelNav } from '../components/hostel-nav';
import { RoomDrawer, type RoomFormData } from '../components/room.drawer';
import { HostelApi } from '../data-access/hostel.api';
import {
  hsError,
  typeLabel,
  type Allocation,
  type Bed,
  type Hostel,
  type Room,
} from '../data-access/hostel.models';
import { ALLOCATE, MANAGE } from '../data-access/hostel.perms';

/** `/hostel/:id` — a hostel's rooms as a bed map; pick a room to see and fill its beds. */
@Component({
  selector: 'app-hostel-page',
  imports: [
    HasPermissionDirective,
    HostelNav,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header title="Hostel" />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the hostel" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (hostel(); as h) {
      <ui-page-header
        [title]="h.name"
        [description]="
          typeName(h.type) +
          ' · ' +
          h.occupied +
          ' of ' +
          h.beds +
          ' beds taken' +
          (h.warden_name ? ' · Warden ' + h.warden_name : '')
        "
      >
        <a uiButton variant="ghost" icon="arrow-left" routerLink="/hostel">All hostels</a>
        <a uiButton variant="outline" [routerLink]="['/hostel', h.id, 'menu']">Mess menu</a>
        <ng-container *hasPermission="managePerm">
          <button uiButton variant="outline" icon="pencil" (click)="edit(h)">Edit</button>
          <button uiButton variant="outline" icon="plus" (click)="room(h)">Add room</button>
        </ng-container>
      </ui-page-header>
      <app-hostel-nav />
      @if (!h.active) {
        <p class="mb-4 text-sm text-fg-muted">This hostel is archived.</p>
      }

      @if (!h.room_list?.length) {
        <ui-card>
          <ui-empty-state
            icon="home"
            title="No rooms yet"
            description="Add rooms with their beds and monthly fee."
          >
            @if (canManage()) {
              <button uiButton variant="outline" (click)="room(h)">Add room</button>
            }
          </ui-empty-state>
        </ui-card>
      } @else {
        <div class="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-label="Rooms">
            @for (r of h.room_list; track r.id) {
              <li>
                <button
                  type="button"
                  class="w-full rounded-lg border bg-surface p-3 text-left transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
                  [class.border-primary-600]="selected()?.id === r.id"
                  [class.border-border]="selected()?.id !== r.id"
                  [class.opacity-60]="!r.active"
                  [attr.aria-pressed]="selected()?.id === r.id"
                  [attr.data-testid]="'room-' + r.room_no"
                  (click)="pick(r)"
                >
                  <div class="flex items-center justify-between">
                    <span class="font-semibold text-fg">{{ r.room_no }}</span>
                    <span class="text-xs text-fg-muted">{{ r.floor }}</span>
                  </div>
                  <div class="mt-2 flex flex-wrap gap-1" aria-hidden="true">
                    @for (n of range(r.capacity); track n) {
                      <span
                        class="size-3 rounded-sm"
                        [class]="n <= r.occupied ? 'bg-primary-600' : 'bg-surface-3'"
                      ></span>
                    }
                  </div>
                  <div class="mt-2 text-xs text-fg-muted">
                    {{ r.capacity - r.occupied }} free · {{ r.fee_minor | money }}/mo
                  </div>
                </button>
              </li>
            }
          </ul>

          <ui-card>
            @if (selected(); as r) {
              <div class="mb-3 flex items-center justify-between gap-2">
                <h2 class="font-semibold text-fg">Room {{ r.room_no }}</h2>
                <div class="flex items-center gap-1">
                  @if (!r.active) {
                    <ui-badge>Archived</ui-badge>
                  }
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    icon="pencil"
                    *hasPermission="managePerm"
                    [attr.aria-label]="'Edit room ' + r.room_no"
                    (click)="room(h, r)"
                  ></button>
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    icon="trash"
                    *hasPermission="managePerm"
                    [attr.aria-label]="'Delete room ' + r.room_no"
                    (click)="deleteRoom(r)"
                  ></button>
                </div>
              </div>
              @if (beds() === null) {
                <ui-skeleton class="h-24" />
              } @else {
                <ul class="divide-y divide-border" aria-label="Beds">
                  @for (b of beds(); track b.bed_no) {
                    <li class="flex items-center gap-3 py-2" [attr.data-testid]="'bed-' + b.bed_no">
                      <span
                        class="flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold"
                        [class]="
                          b.student_id ? 'bg-primary-600 text-white' : 'bg-surface-2 text-fg-muted'
                        "
                        >{{ b.bed_no }}</span
                      >
                      @if (b.student_id) {
                        <div class="min-w-0 flex-1">
                          <a
                            class="block truncate text-sm font-medium text-fg hover:underline"
                            [routerLink]="['/students', b.student_id]"
                            >{{ b.student_name }}</a
                          >
                          <span class="text-xs text-fg-muted">{{ b.class_name }}</span>
                        </div>
                        @if (stayOf(b); as s) {
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            *hasPermission="allocatePerm"
                            [attr.aria-label]="'Check out ' + b.student_name"
                            (click)="checkOut(s)"
                          >
                            Check out
                          </button>
                        }
                      } @else {
                        <span class="flex-1 text-sm text-fg-subtle">Free</span>
                        @if (r.active && h.active) {
                          <button
                            uiButton
                            variant="outline"
                            size="sm"
                            *hasPermission="allocatePerm"
                            [attr.aria-label]="'Place a student in bed ' + b.bed_no"
                            (click)="place(h, r, b.bed_no)"
                          >
                            Place
                          </button>
                        }
                      }
                    </li>
                  }
                </ul>
              }
            } @else {
              <div class="flex flex-col items-center gap-2 py-8 text-center text-sm text-fg-muted">
                <ui-icon name="home" [size]="20" />
                Pick a room to see who sleeps where.
              </div>
            }
          </ui-card>
        </div>
      }
    } @else {
      <ui-page-header title="Hostel" />
      <ui-skeleton class="h-48" />
    }
  `,
})
export class HostelPage {
  readonly id = input.required<string>();
  private readonly api = inject(HostelApi);
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly allocatePerm = ALLOCATE;
  protected readonly typeName = typeLabel;
  protected readonly hostel = signal<Hostel | null>(null);
  protected readonly error = signal<string | null>(null);
  private readonly selectedId = signal<string | null>(null);
  protected readonly selected = computed(
    () => this.hostel()?.room_list?.find((r) => r.id === this.selectedId()) ?? null,
  );
  protected readonly beds = signal<Bed[] | null>(null);
  private readonly stays = signal<Allocation[]>([]);
  protected readonly canManage = computed(() => this.auth.canAny(MANAGE));

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.selectedId.set(null);
        void this.load();
      });
    });
  }

  protected range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  protected stayOf(b: Bed): Allocation | undefined {
    return this.stays().find((s) => s.id === b.allocation_id);
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const h = await firstValueFrom(this.api.get(this.id()));
      this.hostel.set(h);
      const room = this.selected();
      if (room) await this.loadBeds(room);
    } catch (e) {
      this.error.set(hsError(e));
    }
  }

  protected pick(r: Room): void {
    this.selectedId.set(r.id);
    void this.loadBeds(r);
  }

  private async loadBeds(r: Room): Promise<void> {
    this.beds.set(null);
    try {
      const [beds, stays] = await Promise.all([
        firstValueFrom(this.api.beds(r.id)),
        firstValueFrom(
          this.api.allocations(
            { hostel_id: r.hostel_id, active_on: todayIso() },
            this.ctx.academicYearId(),
          ),
        ),
      ]);
      if (this.selectedId() !== r.id) return;
      this.stays.set(stays);
      this.beds.set(beds);
    } catch (e) {
      this.toast.error('Couldn’t load the beds', hsError(e));
      this.beds.set([]);
    }
  }

  protected edit(h: Hostel): void {
    this.drawer
      .open<Hostel, HostelFormData>(HostelDrawer, {
        hostel: h,
        branches: [],
        branchId: h.branch_id,
        save: (input) => firstValueFrom(this.api.update(h.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Hostel saved');
        void this.load();
      });
  }

  protected room(h: Hostel, r?: Room): void {
    this.drawer
      .open<Room, RoomFormData>(RoomDrawer, {
        hostelName: h.name,
        room: r,
        save: (input) =>
          firstValueFrom(r ? this.api.updateRoom(r.id, input) : this.api.addRoom(h.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(r ? 'Room saved' : 'Room added', 'Room ' + saved.room_no);
        if (!r) this.selectedId.set(saved.id);
        void this.load();
      });
  }

  protected async deleteRoom(r: Room): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete room ${r.room_no}?`,
      message: 'Only a room nobody has stayed in can be deleted; otherwise archive it.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeRoom(r.id));
      this.toast.success('Room deleted');
      this.selectedId.set(null);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete the room', hsError(e));
    }
  }

  protected place(h: Hostel, r: Room, bed: number): void {
    const yearId = this.ctx.academicYearId();
    this.drawer
      .open<Allocation, AllocateFormData>(AllocateDrawer, {
        hostels: [h],
        yearId,
        roomId: r.id,
        bedNo: bed,
        from: todayIso(),
        save: (input) =>
          firstValueFrom(this.api.allocate({ ...input, academic_year_id: yearId ?? '' })),
      })
      .closed.subscribe((a) => {
        if (!a) return;
        this.toast.success(
          'Student placed',
          `${a.student_name} · Room ${a.room_no}, bed ${a.bed_no}`,
        );
        void this.load();
      });
  }

  protected checkOut(s: Allocation): void {
    this.drawer
      .open<Allocation, EndStayData>(EndStayDrawer, {
        stay: s,
        today: todayIso(),
        save: (to) => firstValueFrom(this.api.end(s.id, to)),
      })
      .closed.subscribe((a) => {
        if (!a) return;
        this.toast.success('Checked out', a.student_name);
        void this.load();
      });
  }
}
