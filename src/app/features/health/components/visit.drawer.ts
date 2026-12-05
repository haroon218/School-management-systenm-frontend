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
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { HealthApi } from '../data-access/health.api';
import {
  OUTCOMES,
  hError,
  parseTemperature,
  type Health,
  type Outcome,
  type Visit,
  type VisitInput,
} from '../data-access/health.models';
import { AlertBanner } from './alert-banner';

export interface VisitFormData {
  visit?: Visit;
  /** Pre-picked student (from their health record). */
  student?: { id: string; name: string };
  save: (input: VisitInput) => Promise<Visit>;
}

/** Record (or correct) an infirmary visit. The student's allergies show as soon as they're picked. */
@Component({
  selector: 'app-visit-drawer',
  imports: [
    AlertBanner,
    FormsModule,
    UiButton,
    UiCheckbox,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="v ? 'Edit visit' : 'Record a visit'"
      [description]="v ? v.student_name : 'The time is recorded now.'"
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
        @if (!fixed) {
          <ui-form-field label="Student" for="iv-student" required>
            <ui-combobox
              id="iv-student"
              name="student"
              remote
              placeholder="Name or admission no."
              emptyText="Type at least 2 characters"
              [ngModel]="studentId()"
              (ngModelChange)="pick($event)"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
        }
        @if (studentId() && health() === null && !healthFailed()) {
          <ui-skeleton class="h-12" />
        } @else if (health(); as h) {
          <app-alert-banner
            [allergies]="h.allergies"
            [conditions]="h.conditions"
            [medications]="h.medications"
          />
        }
        <ui-form-field label="Why did they come?" for="iv-complaint" required>
          <input
            uiInput
            id="iv-complaint"
            name="complaint"
            maxlength="300"
            [(ngModel)]="complaint"
          />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Temperature (°C)" for="iv-temp" hint="e.g. 37.4">
            <input
              uiInput
              id="iv-temp"
              name="temp"
              inputmode="decimal"
              maxlength="4"
              [(ngModel)]="temp"
            />
          </ui-form-field>
          <ui-form-field label="Outcome" for="iv-outcome" required>
            <select uiSelect id="iv-outcome" name="outcome" [(ngModel)]="outcome">
              @for (o of outcomes; track o[0]) {
                <option [value]="o[0]">{{ o[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Treatment" for="iv-treatment">
          <input
            uiInput
            id="iv-treatment"
            name="treatment"
            maxlength="500"
            [(ngModel)]="treatment"
          />
        </ui-form-field>
        <ui-form-field label="Medication given" for="iv-med" hint="Name and dose, if any.">
          <input uiInput id="iv-med" name="med" maxlength="300" [(ngModel)]="medication" />
        </ui-form-field>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" uiCheckbox name="informed" [(ngModel)]="informed" />
          A guardian has been informed
        </label>
        @if (outcome === 'sent_home' && !informed) {
          <p class="text-sm text-warning">Inform a guardian before sending a student home.</p>
        }
        <ui-form-field label="Staff notes" for="iv-notes" hint="Not shown to the family.">
          <textarea
            uiInput
            id="iv-notes"
            name="notes"
            rows="3"
            maxlength="2000"
            [(ngModel)]="notes"
          ></textarea>
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ v ? 'Save' : 'Record visit' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class VisitDrawer {
  protected readonly data = inject<VisitFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Visit>>(DialogRef);
  private readonly api = inject(HealthApi);
  protected readonly outcomes = OUTCOMES;
  protected readonly v = this.data.visit;
  protected readonly fixed = !!(this.v || this.data.student);
  protected readonly studentId = signal<string | null>(
    this.v?.student_id ?? this.data.student?.id ?? null,
  );
  protected readonly found = signal<ComboOption<string>[]>([]);
  protected readonly searching = signal(false);
  protected readonly health = signal<Health | null>(null);
  protected readonly healthFailed = signal(false);
  protected complaint = this.v?.complaint ?? '';
  protected temp = this.v?.temperature_dc != null ? (this.v.temperature_dc / 10).toFixed(1) : '';
  protected outcome: Outcome = this.v?.outcome ?? 'returned_to_class';
  protected treatment = this.v?.treatment ?? '';
  protected medication = this.v?.medication_given ?? '';
  protected informed = this.v?.guardian_informed ?? false;
  protected notes = this.v?.notes ?? '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    const id = this.studentId();
    if (id) void this.loadHealth(id);
  }

  protected async search(q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return this.found.set([]);
    this.searching.set(true);
    try {
      const list = await firstValueFrom(this.api.findStudents(q.trim()));
      if (mine === this.seq)
        this.found.set(
          list.map((s) => ({
            value: s.id,
            label: s.name,
            hint: [s.code, s.detail].filter(Boolean).join(' · '),
          })),
        );
    } catch {
      if (mine === this.seq) this.found.set([]);
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected pick(id: string | null): void {
    this.studentId.set(id);
    this.health.set(null);
    this.healthFailed.set(false);
    if (id) void this.loadHealth(id);
  }

  private async loadHealth(id: string): Promise<void> {
    try {
      const h = await firstValueFrom(this.api.health(id));
      if (this.studentId() === id) this.health.set(h);
    } catch {
      // The nurse may record visits without health-record access; the backend flags alerts on the log.
      if (this.studentId() === id) this.healthFailed.set(true);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const studentId = this.studentId();
    if (!studentId) return this.error.set('Choose a student.');
    if (!this.complaint.trim()) return this.error.set('Enter why the student came.');
    const dc = parseTemperature(String(this.temp ?? ''));
    if (Number.isNaN(dc) || (dc !== null && (dc < 300 || dc > 450)))
      return this.error.set('Enter the temperature in °C, e.g. 37.4.');
    if (this.outcome === 'sent_home' && !this.informed)
      return this.error.set('Inform a guardian before sending a student home.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => s.trim() || null;
    try {
      this.ref.close(
        await this.data.save({
          student_id: studentId,
          complaint: this.complaint.trim(),
          temperature_dc: dc,
          treatment: opt(this.treatment),
          medication_given: opt(this.medication),
          outcome: this.outcome,
          guardian_informed: this.informed,
          notes: opt(this.notes),
        }),
      );
    } catch (e) {
      this.error.set(hError(e, 'Couldn’t save the visit.'));
    } finally {
      this.saving.set(false);
    }
  }
}
