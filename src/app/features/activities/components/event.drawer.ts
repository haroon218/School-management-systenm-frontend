import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError } from '../data-access/activities.models';
import {
  EVENT_TYPES,
  fromLocalInput,
  toLocalInput,
  type EventInput,
  type EventType,
  type SchoolEvent,
} from '../data-access/events.models';
import { ErrorAlert } from './error-alert';

export interface EventFormData {
  event?: SchoolEvent;
  yearId: string | null;
  save: (input: EventInput) => Promise<SchoolEvent>;
}

/** Plan or edit an event: when and where, who organises it, the budget and whether families must consent. */
@Component({
  selector: 'app-event-drawer',
  imports: [
    ErrorAlert,
    FormsModule,
    UiButton,
    UiCheckbox,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="e ? 'Edit event' : 'New event'"
      description="Sports days, functions, trips and competitions."
    >
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-3 gap-3">
          <ui-form-field label="Title" for="ev-title" required class="col-span-2">
            <input uiInput id="ev-title" name="title" maxlength="150" [(ngModel)]="title" />
          </ui-form-field>
          <ui-form-field label="Type" for="ev-type" required>
            <select uiSelect id="ev-type" name="type" [(ngModel)]="type">
              @for (t of types; track t[0]) {
                <option [value]="t[0]">{{ t[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Starts" for="ev-start" required>
            <input uiInput id="ev-start" name="start" type="datetime-local" [(ngModel)]="starts" />
          </ui-form-field>
          <ui-form-field label="Ends" for="ev-end" required>
            <input uiInput id="ev-end" name="end" type="datetime-local" [(ngModel)]="ends" />
          </ui-form-field>
        </div>
        <ui-form-field label="Venue" for="ev-venue">
          <input uiInput id="ev-venue" name="venue" maxlength="150" [(ngModel)]="venue" />
        </ui-form-field>
        <ui-form-field label="Organiser" for="ev-org" hint="This teacher can run the event.">
          <ui-combobox
            id="ev-org"
            name="organiser"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [(ngModel)]="organiser"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        <ui-form-field label="Budget" for="ev-budget" hint="Leave empty for no budget.">
          <input
            uiInput
            id="ev-budget"
            name="budget"
            inputmode="decimal"
            placeholder="50000"
            [(ngModel)]="budget"
          />
        </ui-form-field>
        <label class="flex items-center gap-2 text-sm font-medium text-fg">
          <input type="checkbox" uiCheckbox name="consent" [(ngModel)]="consent" />
          Families must give consent
        </label>
        @if (consent) {
          <ui-form-field
            label="Consent due"
            for="ev-due"
            hint="Optional. Families can answer until the event starts."
          >
            <input uiInput id="ev-due" name="due" type="date" [(ngModel)]="due" />
          </ui-form-field>
          <ui-form-field label="Note for families" for="ev-note">
            <textarea
              uiInput
              id="ev-note"
              name="note"
              rows="2"
              maxlength="2000"
              [(ngModel)]="note"
            ></textarea>
          </ui-form-field>
        }
        <ui-form-field label="Description" for="ev-desc">
          <textarea
            uiInput
            id="ev-desc"
            name="desc"
            rows="3"
            maxlength="4000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ e ? 'Save' : 'Create event' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class EventDrawer {
  protected readonly data = inject<EventFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<SchoolEvent>>(DialogRef);
  private readonly api = inject(ActivitiesApi);
  protected readonly e = this.data.event;
  protected readonly types = EVENT_TYPES;
  protected title = this.e?.title ?? '';
  protected type: EventType = this.e?.type ?? 'cultural';
  protected starts = this.e ? toLocalInput(this.e.starts_at) : '';
  protected ends = this.e ? toLocalInput(this.e.ends_at) : '';
  protected venue = this.e?.venue ?? '';
  protected organiser: string | null = this.e?.organiser_employee_id ?? null;
  protected budget = this.e?.budget_minor != null ? fromMinor(this.e.budget_minor) : '';
  protected consent = this.e?.requires_consent ?? false;
  protected due = this.e?.consent_due ?? '';
  protected note = this.e?.consent_note ?? '';
  protected description = this.e?.description ?? '';
  protected readonly found = signal<ComboOption[]>(
    this.e?.organiser_employee_id
      ? [{ value: this.e.organiser_employee_id, label: this.e.organiser_name }]
      : [],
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
    if (!this.title.trim()) return this.error.set('Enter a title.');
    const starts = fromLocalInput(this.starts);
    const ends = fromLocalInput(this.ends);
    if (!starts || !ends) return this.error.set('Give the start and end date and time.');
    if (ends < starts) return this.error.set('The event must end after it starts.');
    const budgetText = this.budget.toString().trim();
    const budget = budgetText ? toMinor(budgetText) : null;
    if (budgetText && budget === null)
      return this.error.set('Enter the budget as an amount, like 50000.');
    if (this.consent && this.due && this.due > starts.slice(0, 10))
      return this.error.set('Consent must be due before the event starts.');
    const yearId = this.e?.academic_year_id ?? this.data.yearId;
    if (!yearId) return this.error.set('Choose an academic year first.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          academic_year_id: yearId,
          title: this.title.trim(),
          type: this.type,
          description: this.description.trim() || null,
          venue: this.venue.trim() || null,
          starts_at: starts,
          ends_at: ends,
          organiser_employee_id: this.organiser,
          budget_minor: budget,
          requires_consent: this.consent,
          consent_note: this.consent ? this.note.trim() || null : null,
          consent_due: this.consent && this.due ? this.due : null,
        }),
      );
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t save the event.'));
    } finally {
      this.saving.set(false);
    }
  }
}
