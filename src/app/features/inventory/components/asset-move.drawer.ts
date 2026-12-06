import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { toMinor } from '../../../shared/utils/money';
import { InventoryApi } from '../data-access/inventory.api';
import {
  MOVE_STATUSES,
  ivError,
  type Asset,
  type DisposeInput,
  type MoveInput,
  type RoomOption,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface AssetMoveData {
  asset: Asset;
  mode: 'move' | 'dispose';
  rooms: RoomOption[];
  move: (input: MoveInput) => Promise<Asset>;
  dispose: (input: DisposeInput) => Promise<Asset>;
}

/** Move an asset (status, room, holder) or dispose of it. */
@Component({
  selector: 'app-asset-move-drawer',
  imports: [
    FormsModule,
    IvError,
    UiButton,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="(dispose ? 'Dispose of ' : 'Move ') + a.asset_tag"
      [description]="
        dispose
          ? 'Depreciation stops from the disposal month. Book any gain or loss with a journal in Accounts.'
          : 'The change is kept in the asset’s history.'
      "
    >
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field [label]="dispose ? 'Disposed on' : 'Date'" for="am-date" required>
          <input
            uiInput
            id="am-date"
            name="date"
            type="date"
            [min]="a.purchase_date"
            [max]="today"
            [(ngModel)]="date"
          />
        </ui-form-field>
        @if (dispose) {
          <ui-form-field
            label="Sold or scrapped for"
            for="am-value"
            hint="Leave blank if it was written off."
          >
            <input uiInput id="am-value" name="value" inputmode="decimal" [(ngModel)]="value" />
          </ui-form-field>
        } @else {
          <ui-form-field label="Status" for="am-status">
            <select uiSelect id="am-status" name="status" [(ngModel)]="status">
              @for (s of statuses; track s[0]) {
                <option [value]="s[0]">{{ s[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Room" for="am-room">
            <select uiSelect id="am-room" name="room" [(ngModel)]="roomId">
              <option [ngValue]="null">—</option>
              @for (r of rooms; track r.id) {
                <option [ngValue]="r.id">{{ r.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="With" for="am-emp" hint="A staff member who holds it.">
            <ui-combobox
              id="am-emp"
              name="emp"
              remote
              placeholder="Name or employee code"
              emptyText="Type at least 2 characters"
              [(ngModel)]="employeeId"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
        }
        <ui-form-field label="Note" for="am-note">
          <input uiInput id="am-note" name="note" maxlength="300" [(ngModel)]="note" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          [variant]="dispose ? 'danger' : 'primary'"
          [loading]="saving()"
          (click)="save()"
        >
          {{ dispose ? 'Dispose' : 'Save move' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AssetMoveDrawer {
  protected readonly data = inject<AssetMoveData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Asset>>(DialogRef);
  private readonly api = inject(InventoryApi);
  protected readonly a = this.data.asset;
  protected readonly dispose = this.data.mode === 'dispose';
  protected readonly rooms = this.data.rooms.filter((r) => r.branch_id === this.a.branch_id);
  protected readonly statuses = MOVE_STATUSES;
  protected readonly today = todayIso();
  protected date = this.today;
  protected value = '';
  protected note = '';
  protected status: MoveInput['status'] = this.a.status === 'disposed' ? 'in_use' : this.a.status;
  protected roomId: string | null = this.a.room_id;
  protected employeeId: string | null = this.a.employee_id;
  protected readonly found = signal<ComboOption[]>(
    this.a.employee_id ? [{ value: this.a.employee_id, label: this.a.employee_name }] : [],
  );
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findEmployees(q.trim()));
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
    if (!this.date) return this.error.set('Choose the date.');
    if (this.date > this.today || this.date < this.a.purchase_date)
      return this.error.set('The date must be after the purchase and not in the future.');
    let value: number | null = null;
    if (this.dispose && this.value.trim()) {
      value = toMinor(this.value);
      if (value === null) return this.error.set('Enter the amount it went for, or leave it blank.');
    }
    if (this.saving()) return;
    this.saving.set(true);
    const note = this.note.trim() || null;
    try {
      this.ref.close(
        this.dispose
          ? await this.data.dispose({ disposed_on: this.date, disposal_value_minor: value, note })
          : await this.data.move({
              moved_on: this.date,
              status: this.status,
              room_id: this.roomId,
              employee_id: this.employeeId,
              note,
            }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save.'));
    } finally {
      this.saving.set(false);
    }
  }
}
