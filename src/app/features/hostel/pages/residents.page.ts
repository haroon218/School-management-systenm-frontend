import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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
import { UiCheckbox, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { AllocateDrawer, type AllocateFormData } from '../components/allocate.drawer';
import { EndStayDrawer, type EndStayData } from '../components/end-stay.drawer';
import { HostelNav } from '../components/hostel-nav';
import { HostelApi } from '../data-access/hostel.api';
import { hsError, type Allocation, type Hostel } from '../data-access/hostel.models';
import { ALLOCATE } from '../data-access/hostel.perms';

/** `/hostel/residents` — who stays where this year; place, move and check out boarders. */
@Component({
  selector: 'app-residents-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    HostelNav,
    MoneyPipe,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Hostel" description="Boarding houses, rooms and beds.">
      <button uiButton icon="plus" *hasPermission="allocatePerm" (click)="place()">
        Place a student
      </button>
    </ui-page-header>
    <app-hostel-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="relative min-w-56 flex-1">
        <ui-icon
          name="search"
          [size]="16"
          class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted"
        />
        <input
          uiInput
          class="pl-9!"
          type="search"
          aria-label="Search residents"
          placeholder="Name or admission number"
          [ngModel]="q()"
          (ngModelChange)="typed($event)"
        />
      </div>
      <label class="sr-only" for="rs-hostel">Hostel</label>
      <select
        uiSelect
        id="rs-hostel"
        class="w-44"
        [ngModel]="hostelId()"
        (ngModelChange)="hostelId.set($event)"
      >
        <option value="">All hostels</option>
        @for (h of hostels(); track h.id) {
          <option [value]="h.id">{{ h.name }}</option>
        }
      </select>
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input
          type="checkbox"
          uiCheckbox
          [ngModel]="current()"
          (ngModelChange)="current.set($event)"
        />
        Staying today
      </label>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load residents" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No residents"
          [description]="
            q() || hostelId()
              ? 'Nothing matches your filters.'
              : 'Nobody is placed in a hostel yet.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-border text-left text-xs text-fg-muted">
              <tr>
                <th class="px-4 py-2 font-medium">Student</th>
                <th class="px-4 py-2 font-medium">Hostel · room · bed</th>
                <th class="px-4 py-2 font-medium">Stay</th>
                <th class="px-4 py-2 text-right font-medium">Monthly</th>
                <th class="px-4 py-2"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (a of items(); track a.id) {
                <tr [attr.data-testid]="'resident-' + a.student_name">
                  <td class="px-4 py-2.5">
                    <a
                      class="font-medium text-fg hover:underline"
                      [routerLink]="['/students', a.student_id]"
                      >{{ a.student_name }}</a
                    >
                    <div class="text-xs text-fg-muted">
                      {{ a.admission_no }} · {{ a.class_name }}
                    </div>
                  </td>
                  <td class="px-4 py-2.5">
                    {{ a.hostel_name }} · {{ a.room_no }} · bed {{ a.bed_no }}
                  </td>
                  <td class="px-4 py-2.5 whitespace-nowrap">
                    {{ a.from_date | date: 'd MMM' }} –
                    {{ a.to_date ? (a.to_date | date: 'd MMM y') : 'year end' }}
                    @if (a.active) {
                      <ui-badge tone="success" class="ml-1">Staying</ui-badge>
                    } @else if (a.from_date > today) {
                      <ui-badge tone="info" class="ml-1">Upcoming</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-2.5 text-right tabular-nums">{{ a.fee_minor | money }}</td>
                  <td class="px-4 py-2.5 text-right whitespace-nowrap">
                    <ng-container *hasPermission="allocatePerm">
                      @if (!a.to_date || a.to_date >= today) {
                        @if (a.from_date > today) {
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            [attr.aria-label]="'Cancel the stay of ' + a.student_name"
                            (click)="undo(a)"
                          >
                            Cancel
                          </button>
                        } @else {
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            [attr.aria-label]="'Move ' + a.student_name"
                            (click)="move(a)"
                          >
                            Move
                          </button>
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            [attr.aria-label]="'Check out ' + a.student_name"
                            (click)="checkOut(a)"
                          >
                            Check out
                          </button>
                        }
                      }
                    </ng-container>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class ResidentsPage implements OnDestroy {
  private readonly api = inject(HostelApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly allocatePerm = ALLOCATE;
  protected readonly today = todayIso();
  protected readonly q = signal('');
  protected readonly hostelId = signal('');
  protected readonly current = signal(true);
  protected readonly hostels = signal<Hostel[]>([]);
  protected readonly items = signal<Allocation[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    firstValueFrom(this.api.list())
      .then((l) => this.hostels.set(l))
      .catch(() => this.hostels.set([]));
    effect(() => {
      this.q();
      this.hostelId();
      this.current();
      this.ctx.academicYearId();
      untracked(() => void this.load());
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  protected typed(v: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.q.set(v.trim()), 300);
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(
        this.api.allocations(
          {
            q: this.q() || undefined,
            hostel_id: this.hostelId() || undefined,
            active_on: this.current() ? this.today : undefined,
          },
          this.ctx.academicYearId(),
        ),
      );
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(hsError(e));
    }
  }

  /** Hostels with their rooms, for the room picker. */
  private async withRooms(): Promise<Hostel[]> {
    const list = this.hostels().length ? this.hostels() : await firstValueFrom(this.api.list());
    return Promise.all(list.map((h) => firstValueFrom(this.api.get(h.id))));
  }

  protected async place(): Promise<void> {
    const yearId = this.ctx.academicYearId();
    let hostels: Hostel[];
    try {
      hostels = await this.withRooms();
    } catch (e) {
      return void this.toast.error('Couldn’t load the rooms', hsError(e));
    }
    this.drawer
      .open<Allocation, AllocateFormData>(AllocateDrawer, {
        hostels,
        yearId,
        from: this.today,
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

  protected async move(s: Allocation): Promise<void> {
    let hostels: Hostel[];
    try {
      hostels = await this.withRooms();
    } catch (e) {
      return void this.toast.error('Couldn’t load the rooms', hsError(e));
    }
    const tomorrow = new Date(this.today + 'T00:00:00Z');
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    this.drawer
      .open<Allocation, AllocateFormData>(AllocateDrawer, {
        hostels,
        yearId: this.ctx.academicYearId(),
        stay: s,
        from: tomorrow.toISOString().slice(0, 10),
        save: (input) =>
          firstValueFrom(
            this.api.move(s.id, {
              room_id: input.room_id,
              bed_no: input.bed_no,
              from_date: input.from_date,
            }),
          ),
      })
      .closed.subscribe((a) => {
        if (!a) return;
        this.toast.success('Moved', `${a.student_name} · Room ${a.room_no}, bed ${a.bed_no}`);
        void this.load();
      });
  }

  protected checkOut(s: Allocation): void {
    this.drawer
      .open<Allocation, EndStayData>(EndStayDrawer, {
        stay: s,
        today: this.today,
        save: (to) => firstValueFrom(this.api.end(s.id, to)),
      })
      .closed.subscribe((a) => {
        if (!a) return;
        this.toast.success('Checked out', a.student_name);
        void this.load();
      });
  }

  protected async undo(s: Allocation): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Cancel ${s.student_name}’s stay?`,
      message: 'The stay hasn’t started, so it is removed.',
      confirmText: 'Cancel stay',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.unallocate(s.id));
      this.toast.success('Stay cancelled');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t cancel it', hsError(e));
    }
  }
}
