import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDatePicker } from '../../../shared/ui/date-picker/date-picker';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { TransportApi } from '../data-access/transport.api';
import {
  DIRECTION,
  trError,
  type Assignment,
  type Direction,
  type Route,
  type Stop,
} from '../data-access/transport.models';

export interface AssignFormData {
  /** Routes to choose from (running ones). */
  routes: Route[];
  routeId?: string;
  academicYearId: string;
  /** Ride to move: the drawer then changes its stop from a day instead of assigning. */
  ride?: Assignment;
  from: string;
  save: (input: {
    student_id: string;
    stop_id: string;
    direction: Direction;
    from_date: string;
    to_date: string | null;
  }) => Promise<Assignment>;
}

/** Put a student on a route from a stop, or move a rider to another stop from a day. */
@Component({
  selector: 'app-assign-drawer',
  imports: [
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCombobox,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="ride ? 'Change stop — ' + ride.student_name : 'Assign transport'"
      [description]="
        ride
          ? 'The current ride ends the day before; the new one starts on the date you pick.'
          : 'The stop’s monthly fee goes on the student’s invoices for the months they ride.'
      "
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!ride) {
          <ui-form-field label="Student" for="as-student" required>
            <ui-combobox
              id="as-student"
              name="student"
              remote
              placeholder="Name or admission no."
              emptyText="Type at least 2 characters"
              [(ngModel)]="studentId"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
        }
        <ui-form-field label="Route" for="as-route" required>
          <select
            uiSelect
            id="as-route"
            name="route"
            [ngModel]="routeId()"
            (ngModelChange)="pickRoute($event)"
          >
            <option [ngValue]="null" disabled>Choose a route</option>
            @for (r of data.routes; track r.id) {
              <option [ngValue]="r.id">
                {{ r.name }}{{ r.capacity ? ' · ' + r.riders + '/' + r.capacity + ' seats' : '' }}
              </option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Stop" for="as-stop" required [hint]="stopHint()">
          <select
            uiSelect
            id="as-stop"
            name="stop"
            [(ngModel)]="stopId"
            [disabled]="!stops().length"
          >
            <option [ngValue]="null" disabled>
              {{ loadingStops() ? 'Loading stops…' : 'Choose a stop' }}
            </option>
            @for (s of stops(); track s.id) {
              <option [ngValue]="s.id">{{ s.name }} · {{ s.fee_minor | money }}/month</option>
            }
          </select>
        </ui-form-field>
        <ui-form-field label="Rides" for="as-dir">
          <select uiSelect id="as-dir" name="dir" [(ngModel)]="direction">
            @for (d of directions; track d[0]) {
              <option [value]="d[0]">{{ d[1] }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field [label]="ride ? 'New stop from' : 'From'" for="as-from" required>
            <ui-date-picker id="as-from" name="from" [(ngModel)]="from" />
          </ui-form-field>
          @if (!ride) {
            <ui-form-field label="Until" for="as-to" hint="Blank = rest of the year">
              <ui-date-picker id="as-to" name="to" [(ngModel)]="to" />
            </ui-form-field>
          }
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ ride ? 'Change stop' : 'Assign' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AssignDrawer {
  protected readonly data = inject<AssignFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Assignment>>(DialogRef);
  private readonly api = inject(TransportApi);
  protected readonly ride = this.data.ride;
  protected readonly directions = Object.entries(DIRECTION) as [Direction, string][];
  protected studentId: string | null = this.ride?.student_id ?? null;
  protected readonly routeId = signal<string | null>(
    this.data.routeId ?? this.ride?.route_id ?? null,
  );
  protected stopId: string | null = null;
  protected direction: Direction = this.ride?.direction ?? 'both';
  protected from: string | null = this.data.from;
  protected to: string | null = null;
  protected readonly stops = signal<Stop[]>([]);
  protected readonly loadingStops = signal(false);
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly route = computed(() => this.data.routes.find((r) => r.id === this.routeId()));
  protected readonly stopHint = computed(() => {
    const r = this.route();
    if (r && !r.stop_count) return 'This route has no stops yet.';
    return r?.capacity && r.riders >= r.capacity ? 'The vehicle is full today.' : undefined;
  });
  private seq = 0;

  constructor() {
    const id = this.routeId();
    if (id) void this.pickRoute(id);
  }

  protected async pickRoute(id: string): Promise<void> {
    this.routeId.set(id);
    this.stopId = null;
    this.stops.set([]);
    this.loadingStops.set(true);
    try {
      const r = await firstValueFrom(this.api.route(id));
      if (this.routeId() !== id) return;
      this.stops.set(r.stops ?? []);
      if (this.stops().length === 1) this.stopId = this.stops()[0].id;
    } catch (e) {
      this.error.set(trError(e, 'Couldn’t load the stops.'));
    } finally {
      this.loadingStops.set(false);
    }
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return this.found.set([]);
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim(), this.data.academicYearId));
      if (mine === this.seq)
        this.found.set(
          list.map((p) => ({
            value: p.id,
            label: p.name,
            hint: [p.code, p.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    if (!this.studentId) return this.error.set('Choose a student.');
    if (!this.stopId) return this.error.set('Choose a route and a stop.');
    if (!this.from) return this.error.set('Choose the first day.');
    if (this.to && this.to < this.from)
      return this.error.set('Transport can’t end before it starts.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_id: this.studentId,
          stop_id: this.stopId,
          direction: this.direction,
          from_date: this.from,
          to_date: this.to || null,
        }),
      );
    } catch (e) {
      this.error.set(trError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
