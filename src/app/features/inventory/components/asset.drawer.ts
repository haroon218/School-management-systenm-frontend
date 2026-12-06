import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { InventoryApi } from '../data-access/inventory.api';
import {
  MOVE_STATUSES,
  ivError,
  type Asset,
  type AssetInput,
  type DeprMethod,
  type RoomOption,
  type Vendor,
} from '../data-access/inventory.models';
import { IvError } from './error-alert';

export interface AssetFormData {
  asset?: Asset;
  branches: { id: string; name: string }[];
  branchId: string | null;
  rooms: RoomOption[];
  vendors: Vendor[];
  categories: string[];
  save: (input: AssetInput) => Promise<Asset>;
}

/** Register or edit a fixed asset. Cost, salvage, life and purchase date lock once depreciation is posted. */
@Component({
  selector: 'app-asset-drawer',
  imports: [
    FormsModule,
    IvError,
    MoneyPipe,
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
      [title]="a ? 'Edit ' + a.asset_tag : 'Register asset'"
      [description]="
        locked
          ? 'Depreciation has been posted, so the cost, salvage, life and purchase date are fixed.'
          : 'Straight-line depreciation starts the month after purchase.'
      "
    >
      <app-iv-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Name" for="as-name" required>
          <input uiInput id="as-name" name="name" maxlength="120" [(ngModel)]="name" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Category" for="as-cat" required>
            <input
              uiInput
              id="as-cat"
              name="cat"
              maxlength="60"
              list="as-cats"
              placeholder="e.g. IT equipment"
              [(ngModel)]="category"
            />
            <datalist id="as-cats">
              @for (c of data.categories; track c) {
                <option [value]="c"></option>
              }
            </datalist>
          </ui-form-field>
          <ui-form-field label="Serial number" for="as-serial">
            <input uiInput id="as-serial" name="serial" maxlength="80" [(ngModel)]="serial" />
          </ui-form-field>
        </div>
        @if (!a && data.branches.length > 1) {
          <ui-form-field label="Branch" for="as-branch" required>
            <select
              uiSelect
              id="as-branch"
              name="branch"
              [ngModel]="branchId()"
              (ngModelChange)="branchId.set($event); roomId = null"
            >
              @for (b of data.branches; track b.id) {
                <option [value]="b.id">{{ b.name }}</option>
              }
            </select>
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Purchase date" for="as-date" required>
            <input
              uiInput
              id="as-date"
              name="date"
              type="date"
              [max]="today"
              [disabled]="locked"
              [(ngModel)]="date"
            />
          </ui-form-field>
          <ui-form-field label="Vendor" for="as-vendor">
            <select uiSelect id="as-vendor" name="vendor" [(ngModel)]="vendorId">
              <option [ngValue]="null">—</option>
              @for (v of data.vendors; track v.id) {
                <option [ngValue]="v.id">{{ v.name }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Cost" for="as-cost" required>
            <input
              uiInput
              id="as-cost"
              name="cost"
              inputmode="decimal"
              [disabled]="locked"
              [ngModel]="cost()"
              (ngModelChange)="cost.set($event)"
            />
          </ui-form-field>
          <ui-form-field
            label="Salvage value"
            for="as-salvage"
            hint="What it'll be worth at the end."
          >
            <input
              uiInput
              id="as-salvage"
              name="salvage"
              inputmode="decimal"
              [disabled]="locked"
              [ngModel]="salvage()"
              (ngModelChange)="salvage.set($event)"
            />
          </ui-form-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Depreciation" for="as-method">
            <select
              uiSelect
              id="as-method"
              name="method"
              [disabled]="locked"
              [ngModel]="method()"
              (ngModelChange)="method.set($event)"
            >
              <option value="straight_line">Straight line</option>
              <option value="none">None</option>
            </select>
          </ui-form-field>
          @if (method() === 'straight_line') {
            <ui-form-field label="Useful life (months)" for="as-life" required>
              <input
                uiInput
                id="as-life"
                name="life"
                type="number"
                min="1"
                max="600"
                [disabled]="locked"
                [ngModel]="life()"
                (ngModelChange)="life.set($event)"
              />
            </ui-form-field>
          }
        </div>
        @if (monthly() !== null) {
          <p class="text-sm text-fg-muted" data-testid="as-monthly">
            About {{ monthly()! | money }} a month.
          </p>
        }
        @if (!a) {
          <div class="grid grid-cols-2 gap-3">
            <ui-form-field label="Room" for="as-room">
              <select uiSelect id="as-room" name="room" [(ngModel)]="roomId">
                <option [ngValue]="null">—</option>
                @for (r of rooms(); track r.id) {
                  <option [ngValue]="r.id">{{ r.name }}</option>
                }
              </select>
            </ui-form-field>
            <ui-form-field label="Status" for="as-status">
              <select uiSelect id="as-status" name="status" [(ngModel)]="status">
                @for (s of statuses; track s[0]) {
                  <option [value]="s[0]">{{ s[1] }}</option>
                }
              </select>
            </ui-form-field>
          </div>
          <ui-form-field label="With" for="as-emp" hint="A staff member who holds it.">
            <ui-combobox
              id="as-emp"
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
        <ui-form-field label="Notes" for="as-notes">
          <textarea
            uiInput
            id="as-notes"
            name="notes"
            rows="2"
            maxlength="500"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ a ? 'Save' : 'Register' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AssetDrawer {
  protected readonly data = inject<AssetFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Asset>>(DialogRef);
  private readonly api = inject(InventoryApi);
  protected readonly a = this.data.asset;
  protected readonly locked = !!this.a?.depreciated_through;
  protected readonly today = todayIso();
  protected readonly statuses = MOVE_STATUSES;
  protected name = this.a?.name ?? '';
  protected category = this.a?.category ?? '';
  protected serial = this.a?.serial_no ?? '';
  protected date = this.a?.purchase_date ?? this.today;
  protected vendorId: string | null = this.a?.vendor_id ?? null;
  protected notes = this.a?.notes ?? '';
  protected roomId: string | null = null;
  protected employeeId: string | null = null;
  protected status: 'in_use' | 'in_store' | 'under_repair' = 'in_use';
  protected readonly branchId = signal(
    this.a?.branch_id ?? this.data.branchId ?? this.data.branches[0]?.id ?? '',
  );
  protected readonly cost = signal(this.a ? fromMinor(this.a.cost_minor) : '');
  protected readonly salvage = signal(this.a ? fromMinor(this.a.salvage_minor) : '0');
  protected readonly method = signal<DeprMethod>(this.a?.depreciation_method ?? 'straight_line');
  protected readonly life = signal<number | null>(this.a?.useful_life_months ?? 36);
  protected readonly rooms = computed(() =>
    this.data.rooms.filter((r) => r.branch_id === this.branchId()),
  );
  protected readonly monthly = computed(() => {
    const c = toMinor(String(this.cost()));
    const s = toMinor(String(this.salvage() || '0'));
    const l = Number(this.life());
    if (this.method() !== 'straight_line' || c === null || s === null || !l || s > c) return null;
    return Math.floor((c - s) / l);
  });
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
    if (!this.name.trim()) return this.error.set('Give the asset a name.');
    if (!this.category.trim()) return this.error.set('Give it a category.');
    if (!this.date) return this.error.set('Choose the purchase date.');
    if (this.date > this.today) return this.error.set('The purchase date can’t be in the future.');
    const cost = toMinor(String(this.cost()));
    if (!cost) return this.error.set('Enter the cost.');
    const salvage = toMinor(String(this.salvage() || '0'));
    if (salvage === null) return this.error.set('Enter the salvage value, or 0.');
    if (salvage > cost) return this.error.set('The salvage value can’t be more than the cost.');
    const sl = this.method() === 'straight_line';
    const life = Number(this.life());
    if (sl && !(Number.isInteger(life) && life >= 1 && life <= 600))
      return this.error.set('Give the useful life in whole months (1–600).');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          branch_id: this.branchId(),
          name: this.name.trim(),
          category: this.category.trim(),
          serial_no: this.serial.trim() || null,
          vendor_id: this.vendorId,
          purchase_date: this.date,
          cost_minor: cost,
          salvage_minor: salvage,
          depreciation_method: this.method(),
          useful_life_months: sl ? life : null,
          notes: this.notes.trim() || null,
          ...(this.a
            ? {}
            : { room_id: this.roomId, employee_id: this.employeeId, status: this.status }),
        }),
      );
    } catch (e) {
      this.error.set(ivError(e, 'Couldn’t save the asset.'));
    } finally {
      this.saving.set(false);
    }
  }
}
