import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, type Observable } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { DecideDrawer, type DecideData } from '../components/decide.drawer';
import { HostelNav } from '../components/hostel-nav';
import { OutpassDrawer, type OutpassFormData } from '../components/outpass.drawer';
import { HostelApi } from '../data-access/hostel.api';
import {
  OUTPASS_STATUS,
  canCancel,
  hsError,
  outpassTone,
  type Hostel,
  type Outpass,
} from '../data-access/hostel.models';
import { OUTPASSES } from '../data-access/hostel.perms';

/** `/hostel/outpasses` — requests to decide, who is out and who is late back. */
@Component({
  selector: 'app-outpasses-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    HostelNav,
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
    <ui-page-header title="Hostel" description="Boarding houses, rooms and beds.">
      <button uiButton icon="plus" *hasPermission="outpassPerm" (click)="issue()">
        Issue an out-pass
      </button>
    </ui-page-header>
    <app-hostel-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="sr-only" for="op-hostel">Hostel</label>
      <select
        uiSelect
        id="op-hostel"
        class="w-44"
        [ngModel]="hostelId()"
        (ngModelChange)="hostelId.set($event)"
      >
        <option value="">All hostels</option>
        @for (h of hostels(); track h.id) {
          <option [value]="h.id">{{ h.name }}</option>
        }
      </select>
      <label class="sr-only" for="op-status">Status</label>
      <select
        uiSelect
        id="op-status"
        class="w-40"
        [ngModel]="status()"
        (ngModelChange)="status.set($event)"
      >
        <option value="open">Open</option>
        <option value="">All</option>
        @for (s of statuses; track s[0]) {
          <option [value]="s[0]">{{ s[1] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load out-passes" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="calendar"
          title="No out-passes"
          [description]="
            status() === 'open'
              ? 'Nobody is asking to go out or away right now.'
              : 'Nothing matches.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <ul class="divide-y divide-border">
          @for (o of items(); track o.id) {
            <li
              class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
              [attr.data-testid]="'outpass-' + o.student_name"
            >
              <div class="min-w-0 flex-1">
                <div class="font-medium text-fg">
                  {{ o.student_name }}
                  <span class="text-sm font-normal text-fg-muted">· {{ o.hostel_name }}</span>
                </div>
                <div class="text-sm text-fg-muted">
                  {{ o.reason }}
                  @if (o.escort_name) {
                    · with {{ o.escort_name }}
                  }
                  @if (o.by_family) {
                    · asked by {{ o.requested_by_name || 'the family' }}
                  }
                </div>
                <div class="text-xs text-fg-muted">
                  {{ o.out_at | date: 'EEE d MMM, h:mm a' }} →
                  {{ o.expected_in_at | date: 'EEE d MMM, h:mm a' }}
                  @if (o.returned_at) {
                    · back {{ o.returned_at | date: 'EEE d MMM, h:mm a' }}
                  }
                </div>
              </div>
              <ui-badge data-testid="outpass-status" [tone]="tone(o)">
                {{ o.overdue ? 'Late back' : statusLabel[o.status] }}
              </ui-badge>
              <div class="flex gap-2" *hasPermission="outpassPerm">
                @if (o.status === 'requested') {
                  <button
                    uiButton
                    size="sm"
                    [attr.aria-label]="'Decide the out-pass for ' + o.student_name"
                    (click)="decide(o)"
                  >
                    Decide
                  </button>
                } @else if (o.status === 'approved') {
                  <button
                    uiButton
                    size="sm"
                    [loading]="busy() === o.id"
                    [attr.aria-label]="o.student_name + ' left'"
                    (click)="run(o, api.outpassLeft(o.id), 'Marked as out')"
                  >
                    Left
                  </button>
                } @else if (o.status === 'out') {
                  <button
                    uiButton
                    size="sm"
                    [loading]="busy() === o.id"
                    [attr.aria-label]="o.student_name + ' is back'"
                    (click)="run(o, api.outpassBack(o.id), 'Marked as back')"
                  >
                    Back
                  </button>
                }
                @if (canCancel(o)) {
                  <button
                    uiButton
                    variant="ghost"
                    size="sm"
                    [attr.aria-label]="'Cancel the out-pass for ' + o.student_name"
                    (click)="cancel(o)"
                  >
                    Cancel
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      </ui-card>
    }
  `,
})
export class OutpassesPage {
  protected readonly api = inject(HostelApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly outpassPerm = OUTPASSES;
  protected readonly statuses = Object.entries(OUTPASS_STATUS);
  protected readonly statusLabel = OUTPASS_STATUS;
  protected readonly tone = outpassTone;
  protected readonly canCancel = canCancel;
  protected readonly hostels = signal<Hostel[]>([]);
  protected readonly hostelId = signal('');
  protected readonly status = signal('open');
  protected readonly items = signal<Outpass[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  private seq = 0;

  constructor() {
    firstValueFrom(this.api.list()).then(
      (l) => this.hostels.set(l),
      () => undefined,
    );
    effect(() => {
      this.hostelId();
      this.status();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(
        this.api.outpasses({
          hostel_id: this.hostelId() || undefined,
          status: this.status() || undefined,
        }),
      );
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(hsError(e));
    }
  }

  protected issue(): void {
    this.drawer
      .open<Outpass, OutpassFormData>(OutpassDrawer, {
        yearId: this.tenant.academicYearId(),
        save: (input) => firstValueFrom(this.api.issueOutpass(input)),
      })
      .closed.subscribe((o) => {
        if (!o) return;
        this.toast.success('Out-pass issued', o.student_name);
        void this.load();
      });
  }

  protected decide(o: Outpass): void {
    this.drawer
      .open<Outpass, DecideData>(DecideDrawer, {
        pass: o,
        mode: 'decide',
        save: (approve, note) => firstValueFrom(this.api.decideOutpass(o.id, approve, note)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(r.status === 'approved' ? 'Out-pass approved' : 'Out-pass turned down');
        void this.load();
      });
  }

  protected cancel(o: Outpass): void {
    this.drawer
      .open<Outpass, DecideData>(DecideDrawer, {
        pass: o,
        mode: 'cancel',
        save: (_, note) => firstValueFrom(this.api.cancelOutpass(o.id, note)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success('Out-pass cancelled');
        void this.load();
      });
  }

  protected async run(o: Outpass, call: Observable<Outpass>, done: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(o.id);
    try {
      await firstValueFrom(call);
      this.toast.success(done, o.student_name);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t update the out-pass', hsError(e));
    } finally {
      this.busy.set(null);
    }
  }
}
