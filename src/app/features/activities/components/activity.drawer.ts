import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { ActivitiesApi } from '../data-access/activities.api';
import {
  TYPES,
  WEEKDAYS,
  aError,
  scheduleError,
  type Activity,
  type ActivityInput,
  type ActivityType,
  type Slot,
} from '../data-access/activities.models';
import { ErrorAlert } from './error-alert';

export interface ActivityFormData {
  activity?: Activity;
  yearId: string | null;
  save: (input: ActivityInput) => Promise<Activity>;
}

/** Add or edit a club: what it is, who runs it, when it meets, how many can join and the fee. */
@Component({
  selector: 'app-activity-drawer',
  imports: [
    ErrorAlert,
    FormsModule,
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
      [title]="a ? 'Edit activity' : 'New activity'"
      description="Clubs, teams and societies students can join."
    >
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-3 gap-3">
          <ui-form-field label="Name" for="ac-name" required class="col-span-2">
            <input uiInput id="ac-name" name="name" maxlength="100" [(ngModel)]="name" />
          </ui-form-field>
          <ui-form-field label="Type" for="ac-type" required>
            <select uiSelect id="ac-type" name="type" [(ngModel)]="type">
              @for (t of types; track t[0]) {
                <option [value]="t[0]">{{ t[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="In charge" for="ac-emp" hint="This teacher can manage the members.">
          <ui-combobox
            id="ac-emp"
            name="incharge"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [(ngModel)]="incharge"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <ui-form-field label="Venue" for="ac-venue">
          <input uiInput id="ac-venue" name="venue" maxlength="100" [(ngModel)]="venue" />
        </ui-form-field>
        <fieldset>
          <div class="mb-2 flex items-center justify-between">
            <legend class="text-sm font-medium text-fg">When it meets</legend>
            <button
              uiButton
              variant="ghost"
              size="sm"
              icon="plus"
              type="button"
              (click)="addSlot()"
            >
              Add day
            </button>
          </div>
          @if (!slots().length) {
            <p class="text-sm text-fg-muted">No fixed meetings.</p>
          }
          <div class="flex flex-col gap-2">
            @for (s of slots(); track $index; let i = $index) {
              <div class="flex items-center gap-2">
                <select
                  uiSelect
                  class="w-24"
                  [name]="'day-' + i"
                  [attr.aria-label]="'Day ' + (i + 1)"
                  [(ngModel)]="s.weekday"
                >
                  @for (d of weekdays; track d; let n = $index) {
                    <option [ngValue]="n + 1">{{ d }}</option>
                  }
                </select>
                <input
                  uiInput
                  type="time"
                  [name]="'start-' + i"
                  [attr.aria-label]="'Starts ' + (i + 1)"
                  [(ngModel)]="s.start"
                />
                <input
                  uiInput
                  type="time"
                  [name]="'end-' + i"
                  [attr.aria-label]="'Ends ' + (i + 1)"
                  [(ngModel)]="s.end"
                />
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  type="button"
                  [attr.aria-label]="'Remove day ' + (i + 1)"
                  (click)="removeSlot(i)"
                ></button>
              </div>
            }
          </div>
        </fieldset>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Capacity" for="ac-cap" hint="Leave empty for no limit.">
            <input uiInput id="ac-cap" name="cap" inputmode="numeric" [(ngModel)]="capacity" />
          </ui-form-field>
          <ui-form-field label="Fee" for="ac-fee" hint="Billed once when a student joins.">
            <input
              uiInput
              id="ac-fee"
              name="fee"
              inputmode="decimal"
              placeholder="0"
              [(ngModel)]="fee"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Description" for="ac-desc">
          <textarea
            uiInput
            id="ac-desc"
            name="desc"
            rows="3"
            maxlength="2000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ a ? 'Save' : 'Create activity' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ActivityDrawer {
  protected readonly data = inject<ActivityFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Activity>>(DialogRef);
  private readonly api = inject(ActivitiesApi);
  protected readonly a = this.data.activity;
  protected readonly types = TYPES;
  protected readonly weekdays = WEEKDAYS;
  protected name = this.a?.name ?? '';
  protected type: ActivityType = this.a?.type ?? 'club';
  protected incharge: string | null = this.a?.incharge_employee_id ?? null;
  protected venue = this.a?.venue ?? '';
  protected capacity = this.a?.capacity?.toString() ?? '';
  protected fee = this.a ? fromMinor(this.a.fee_minor) : '';
  protected description = this.a?.description ?? '';
  protected readonly slots = signal<Slot[]>((this.a?.schedule ?? []).map((s) => ({ ...s })));
  protected readonly found = signal<ComboOption[]>(
    this.a?.incharge_employee_id
      ? [{ value: this.a.incharge_employee_id, label: this.a.incharge_name }]
      : [],
  );
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected addSlot(): void {
    const last = this.slots().at(-1);
    this.slots.set([
      ...this.slots(),
      {
        weekday: last ? Math.min(last.weekday + 1, 7) : 1,
        start: last?.start ?? '15:00',
        end: last?.end ?? '16:00',
      },
    ]);
  }

  protected removeSlot(i: number): void {
    this.slots.set(this.slots().filter((_, n) => n !== i));
  }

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
    if (!this.name.trim()) return this.error.set('Enter a name.');
    const capText = this.capacity.toString().trim();
    const capacity = capText ? Number(capText) : null;
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000))
      return this.error.set('Capacity must be a whole number from 1 to 1000.');
    const fee = this.fee.toString().trim() ? toMinor(this.fee.toString()) : 0;
    if (fee === null) return this.error.set('Enter the fee as an amount, like 1500.');
    const slots = this.slots().map((s) => ({ ...s, weekday: Number(s.weekday) }));
    const bad = scheduleError(slots);
    if (bad) return this.error.set(bad);
    const yearId = this.a?.academic_year_id ?? this.data.yearId;
    if (!yearId) return this.error.set('Choose an academic year first.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          academic_year_id: yearId,
          name: this.name.trim(),
          type: this.type,
          description: this.description.trim() || null,
          incharge_employee_id: this.incharge,
          venue: this.venue.trim() || null,
          schedule: slots,
          capacity,
          fee_minor: fee,
        }),
      );
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t save the activity.'));
    } finally {
      this.saving.set(false);
    }
  }
}
