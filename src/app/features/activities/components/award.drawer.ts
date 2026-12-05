import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError } from '../data-access/activities.models';
import type { AwardInput, HouseStanding } from '../data-access/honours.models';
import { ErrorAlert } from './error-alert';

export interface AwardFormData {
  yearId: string;
  houses: HouseStanding[];
  houseId?: string;
  save: (input: AwardInput) => Promise<unknown>;
}

/** Give (or take away) house points. */
@Component({
  selector: 'app-award-drawer',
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
      title="Award house points"
      description="Use a minus number to take points away."
    >
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="House" for="aw-house" required>
            <select uiSelect id="aw-house" name="house" [(ngModel)]="houseId">
              <option value="">Choose…</option>
              @for (h of data.houses; track h.house_id) {
                <option [value]="h.house_id">{{ h.name }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Points" for="aw-points" required>
            <input
              uiInput
              id="aw-points"
              name="points"
              type="number"
              min="-1000"
              max="1000"
              [(ngModel)]="points"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Reason" for="aw-reason" required>
          <input
            uiInput
            id="aw-reason"
            name="reason"
            maxlength="200"
            placeholder="Won the inter-house quiz"
            [(ngModel)]="reason"
          />
        </ui-form-field>
        <ui-form-field
          label="Student"
          for="aw-student"
          hint="Optional. The student must be in this house."
        >
          <ui-combobox
            id="aw-student"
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
        <ui-form-field label="Date" for="aw-date">
          <input uiInput id="aw-date" name="date" type="date" [max]="today" [(ngModel)]="date" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Award</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AwardDrawer {
  protected readonly data = inject<AwardFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(ActivitiesApi);
  protected readonly today = todayIso();
  protected houseId = this.data.houseId ?? '';
  protected points: number | null = 5;
  protected reason = '';
  protected studentId: string | null = null;
  protected date = todayIso();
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
      const list = await firstValueFrom(this.api.findStudents(q.trim()));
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
    const pts = Number(this.points);
    if (!this.houseId) return this.error.set('Choose the house.');
    if (!Number.isInteger(pts) || !pts || Math.abs(pts) > 1000)
      return this.error.set('Give a whole number of points between -1000 and 1000, not 0.');
    if (!this.reason.trim()) return this.error.set('Say what the points are for.');
    if (this.date && this.date > this.today)
      return this.error.set("The date can't be in the future.");
    if (this.saving()) return;
    this.saving.set(true);
    try {
      await this.data.save({
        academic_year_id: this.data.yearId,
        house_id: this.houseId,
        points: pts,
        reason: this.reason.trim(),
        awarded_on: this.date || undefined,
        student_id: this.studentId || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t award the points.'));
    } finally {
      this.saving.set(false);
    }
  }
}
