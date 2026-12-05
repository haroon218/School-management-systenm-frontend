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
import { BehaviourApi } from '../data-access/behaviour.api';
import {
  CATEGORIES,
  SEVERITIES,
  bError,
  type Incident,
  type IncidentInput,
  type Severity,
} from '../data-access/behaviour.models';
import { ErrorAlert } from './error-alert';

export interface IncidentFormData {
  incident?: Incident;
  /** Managers may tell the family straight away. */
  canNotify: boolean;
  save: (input: IncidentInput) => Promise<Incident>;
}

/** Report (or correct) a discipline incident. */
@Component({
  selector: 'app-incident-drawer',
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
      [title]="i ? 'Edit incident' : 'Report an incident'"
      [description]="i ? i.student_name : 'The time is recorded now.'"
    >
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!i) {
          <ui-form-field label="Student" for="di-student" required>
            <ui-combobox
              id="di-student"
              name="student"
              remote
              placeholder="Name or admission no."
              emptyText="Type at least 2 characters"
              [ngModel]="studentId()"
              (ngModelChange)="studentId.set($event)"
              [options]="found()"
              [loading]="searching()"
              (search)="search($event)"
            />
          </ui-form-field>
        }
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Category" for="di-cat" required>
            <select uiSelect id="di-cat" name="category" [(ngModel)]="category">
              @for (c of categories; track c[0]) {
                <option [value]="c[0]">{{ c[1] }}</option>
              }
            </select>
          </ui-form-field>
          <ui-form-field label="Severity" for="di-sev" required>
            <select uiSelect id="di-sev" name="severity" [(ngModel)]="severity">
              @for (s of severities; track s[0]) {
                <option [value]="s[0]">{{ s[1] }}</option>
              }
            </select>
          </ui-form-field>
        </div>
        <ui-form-field label="Where" for="di-loc">
          <input uiInput id="di-loc" name="location" maxlength="100" [(ngModel)]="location" />
        </ui-form-field>
        <ui-form-field label="What happened" for="di-desc" required>
          <textarea
            uiInput
            id="di-desc"
            name="description"
            rows="4"
            maxlength="2000"
            [(ngModel)]="description"
          ></textarea>
        </ui-form-field>
        <ui-form-field label="Witnesses" for="di-wit" hint="Not shown to the family.">
          <input uiInput id="di-wit" name="witnesses" maxlength="500" [(ngModel)]="witnesses" />
        </ui-form-field>
        @if (!i && data.canNotify) {
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" uiCheckbox name="notify" [(ngModel)]="notify" />
            Tell the guardians now
          </label>
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ i ? 'Save' : 'Report incident' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class IncidentDrawer {
  protected readonly data = inject<IncidentFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Incident>>(DialogRef);
  private readonly api = inject(BehaviourApi);
  protected readonly categories = CATEGORIES;
  protected readonly severities = SEVERITIES;
  protected readonly i = this.data.incident;
  protected readonly studentId = signal<string | null>(this.i?.student_id ?? null);
  protected readonly found = signal<ComboOption<string>[]>([]);
  protected readonly searching = signal(false);
  protected category = this.i?.category ?? 'disruption';
  protected severity: Severity = this.i?.severity ?? 'minor';
  protected location = this.i?.location ?? '';
  protected description = this.i?.description ?? '';
  protected witnesses = this.i?.witnesses ?? '';
  protected notify = false;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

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

  protected async save(): Promise<void> {
    this.error.set(null);
    const studentId = this.studentId();
    if (!studentId) return this.error.set('Choose a student.');
    if (!this.description.trim()) return this.error.set('Describe what happened.');
    if (this.saving()) return;
    this.saving.set(true);
    const opt = (s: string) => s.trim() || null;
    try {
      this.ref.close(
        await this.data.save({
          student_id: studentId,
          category: this.category,
          severity: this.severity,
          location: opt(this.location),
          description: this.description.trim(),
          witnesses: opt(this.witnesses),
          ...(this.notify ? { notify_guardian: true } : {}),
        }),
      );
    } catch (e) {
      this.error.set(bError(e, 'Couldn’t save the incident.'));
    } finally {
      this.saving.set(false);
    }
  }
}
