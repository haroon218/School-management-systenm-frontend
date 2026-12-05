import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError } from '../data-access/activities.models';
import {
  CATEGORIES,
  LEVELS,
  type Achievement,
  type AchievementCategory,
  type AchievementInput,
  type AchievementLevel,
} from '../data-access/honours.models';
import { ErrorAlert } from './error-alert';

export interface AchievementFormData {
  yearId: string | null;
  achievement?: Achievement;
  /** Events of the year to link to (optional). */
  events: { id: string; title: string }[];
  save: (input: AchievementInput, eventTitle: string) => Promise<Achievement>;
}

/** Record or edit a student's achievement. */
@Component({
  selector: 'app-achievement-drawer',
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
      [title]="data.achievement ? 'Edit achievement' : 'Record achievement'"
      [description]="data.achievement?.student_name ?? 'Awards, prizes and competition results.'"
    >
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!data.achievement) {
          <ui-form-field label="Student" for="ac-student" required>
            <ui-combobox
              id="ac-student"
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
        <ui-form-field label="Achievement" for="ac-title" required>
          <input
            uiInput
            id="ac-title"
            name="title"
            maxlength="150"
            placeholder="Inter-school debate"
            [(ngModel)]="title"
          />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Category" for="ac-category" required>
            <select uiSelect id="ac-category" name="category" [(ngModel)]="category">
              @for (c of categories; track c[0]) {
                <option [value]="c[0]">{{ c[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Level" for="ac-level" required>
            <select uiSelect id="ac-level" name="level" [(ngModel)]="level">
              @for (l of levels; track l[0]) {
                <option [value]="l[0]">{{ l[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Position" for="ac-position" hint="Like 1st or Runner-up.">
            <input uiInput id="ac-position" name="position" maxlength="50" [(ngModel)]="position" />
          </ui-form-field>
          <ui-form-field label="Date" for="ac-date" required>
            <input uiInput id="ac-date" name="date" type="date" [max]="today" [(ngModel)]="date" />
          </ui-form-field>
        </div>
        @if (data.events.length) {
          <ui-form-field label="School event" for="ac-event" hint="Optional.">
            <select uiSelect id="ac-event" name="event" [(ngModel)]="eventId">
              <option value="">None</option>
              @for (e of data.events; track e.id) {
                <option [value]="e.id">{{ e.title }}</option>
              }
            </select>
          </ui-form-field>
        }
        <ui-form-field label="Notes" for="ac-notes">
          <textarea
            uiInput
            id="ac-notes"
            name="notes"
            rows="3"
            maxlength="2000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" uiCheckbox name="report" [(ngModel)]="showOnReport" />
          Print on the report card
        </label>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AchievementDrawer {
  protected readonly data = inject<AchievementFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Achievement>>(DialogRef);
  private readonly api = inject(ActivitiesApi);
  protected readonly categories = CATEGORIES;
  protected readonly levels = LEVELS;
  protected readonly today = todayIso();
  private readonly a = this.data.achievement;
  protected studentId: string | null = this.a?.student_id ?? null;
  protected title = this.a?.title ?? '';
  protected category: AchievementCategory = this.a?.category ?? 'academic';
  protected level: AchievementLevel = this.a?.level ?? 'school';
  protected position = this.a?.position ?? '';
  protected date = this.a?.achieved_on ?? todayIso();
  protected eventId = this.a?.event_id ?? '';
  protected description = this.a?.description ?? '';
  protected showOnReport = this.a?.show_on_report ?? true;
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
    const yearId = this.a?.academic_year_id ?? this.data.yearId;
    if (!this.studentId) return this.error.set('Choose the student.');
    if (!yearId) return this.error.set('Choose an academic year first.');
    if (!this.title.trim()) return this.error.set('Say what the achievement was.');
    if (!this.date) return this.error.set('Choose the date.');
    if (this.date > this.today) return this.error.set("The date can't be in the future.");
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save(
          {
            student_id: this.studentId,
            academic_year_id: yearId,
            title: this.title.trim(),
            category: this.category,
            level: this.level,
            position: this.position.trim() || undefined,
            achieved_on: this.date,
            event_id: this.eventId || undefined,
            description: this.description.trim() || undefined,
            show_on_report: this.showOnReport,
          },
          this.data.events.find((e) => e.id === this.eventId)?.title ?? '',
        ),
      );
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t save it.'));
    } finally {
      this.saving.set(false);
    }
  }
}
