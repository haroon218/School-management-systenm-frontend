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
import { HostelApi } from '../data-access/hostel.api';
import { hsError, type Allocation, type Hostel } from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface AllocateFormData {
  /** Hostels with their rooms to choose from. */
  hostels: Hostel[];
  yearId: string | null;
  roomId?: string;
  bedNo?: number;
  /** A stay to move: the drawer then moves it from a day instead of placing someone new. */
  stay?: Allocation;
  from: string;
  save: (input: {
    student_id: string;
    room_id: string;
    bed_no?: number;
    from_date: string;
    to_date?: string;
  }) => Promise<Allocation>;
}

/** Place a student in a hostel bed, or move a resident to another room or bed. */
@Component({
  selector: 'app-allocate-drawer',
  imports: [
    FormsModule,
    HsError,
    MoneyPipe,
    UiButton,
    UiCombobox,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="stay ? 'Move ' + stay.student_name : 'Place a student'"
      [description]="
        stay
          ? 'The current stay ends the day before; the new one starts on the date you pick.'
          : 'The room’s monthly fee goes on the student’s invoices for the months they stay.'
      "
    >
      <app-hs-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!stay) {
          <ui-form-field label="Student" for="al-student" required>
            <ui-combobox
              id="al-student"
              name="student"
              remote
              placeholder="Name or admission number"
              emptyText="Type at least 2 characters"
              [(ngModel)]="studentId"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
        }
        <ui-form-field label="Room" for="al-room" required>
          <select
            uiSelect
            id="al-room"
            name="room"
            [ngModel]="roomId()"
            (ngModelChange)="roomId.set($event); bed = null"
          >
            <option [ngValue]="null" disabled>Choose a room</option>
            @for (h of data.hostels; track h.id) {
              <optgroup [label]="h.name">
                @for (r of h.room_list ?? []; track r.id) {
                  @if (r.active) {
                    <option [ngValue]="r.id">
                      Room {{ r.room_no }} · {{ r.capacity - r.occupied }} of {{ r.capacity }} free
                      · {{ r.fee_minor | money }}/month
                    </option>
                  }
                }
              </optgroup>
            }
          </select>
        </ui-form-field>
        <ui-form-field
          label="Bed"
          for="al-bed"
          hint="Leave on “Any free bed” to take the first one."
        >
          <select uiSelect id="al-bed" name="bed" [(ngModel)]="bed" [disabled]="!room()">
            <option [ngValue]="null">Any free bed</option>
            @for (n of beds(); track n) {
              <option [ngValue]="n">Bed {{ n }}</option>
            }
          </select>
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field [label]="stay ? 'Moves on' : 'From'" for="al-from" required>
            <ui-date-picker id="al-from" name="from" [(ngModel)]="from" />
          </ui-form-field>
          @if (!stay) {
            <ui-form-field label="Until" for="al-to" hint="Blank = rest of the year">
              <ui-date-picker id="al-to" name="to" [(ngModel)]="to" />
            </ui-form-field>
          }
        </div>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ stay ? 'Move' : 'Place' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AllocateDrawer {
  protected readonly data = inject<AllocateFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Allocation>>(DialogRef);
  private readonly api = inject(HostelApi);
  protected readonly stay = this.data.stay;
  protected studentId: string | null = this.stay?.student_id ?? null;
  protected readonly roomId = signal<string | null>(this.data.roomId ?? null);
  protected bed: number | null = this.data.bedNo ?? null;
  protected from: string | null = this.data.from;
  protected to: string | null = null;
  protected readonly room = computed(() =>
    this.data.hostels.flatMap((h) => h.room_list ?? []).find((r) => r.id === this.roomId()),
  );
  protected readonly beds = computed(() =>
    Array.from({ length: this.room()?.capacity ?? 0 }, (_, i) => i + 1),
  );
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim(), this.data.yearId));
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
    const room = this.roomId();
    if (!this.studentId) return this.error.set('Choose a student.');
    if (!room) return this.error.set('Choose a room.');
    if (!this.from) return this.error.set('Choose the first night.');
    if (this.to && this.to < this.from)
      return this.error.set('The stay can’t end before it starts.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_id: this.studentId,
          room_id: room,
          bed_no: this.bed ?? undefined,
          from_date: this.from,
          to_date: this.to || undefined,
        }),
      );
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
