import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiCheckbox, UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError } from '../data-access/activities.models';
import type { ParticipantsInput, SectionOption } from '../data-access/events.models';
import { ErrorAlert } from './error-alert';

export interface ParticipantsFormData {
  title: string;
  sections: SectionOption[];
  save: (input: ParticipantsInput) => Promise<{ added: number; skipped: number }>;
}

/** Add students (by name or whole sections) and staff to an event. */
@Component({
  selector: 'app-participants-drawer',
  imports: [
    ErrorAlert,
    FormsModule,
    UiButton,
    UiCheckbox,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Add participants" [description]="data.title">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (data.sections.length) {
          <fieldset>
            <legend class="mb-2 text-sm font-medium text-fg">Whole sections</legend>
            <div class="grid grid-cols-2 gap-2">
              @for (s of data.sections; track s.id) {
                <label class="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    uiCheckbox
                    [name]="'sec-' + s.id"
                    [ngModel]="sections().has(s.id)"
                    (ngModelChange)="toggleSection(s.id)"
                  />
                  {{ s.name }}
                </label>
              }
            </div>
          </fieldset>
        }
        <ui-form-field label="Students" for="pt-student" hint="Pick each student to add.">
          <ui-combobox
            id="pt-student"
            name="student"
            remote
            placeholder="Name or admission number"
            emptyText="Type at least 2 characters"
            [ngModel]="chosen()"
            (ngModelChange)="pick('student', $event)"
            [options]="students()"
            [loading]="searching()"
            (search)="search('student', $event)"
          />
        </ui-form-field>
        <ui-form-field label="Staff" for="pt-staff">
          <ui-combobox
            id="pt-staff"
            name="staff"
            remote
            placeholder="Name or employee code"
            emptyText="Type at least 2 characters"
            [ngModel]="chosen()"
            (ngModelChange)="pick('staff', $event)"
            [options]="staff()"
            [loading]="searching()"
            (search)="search('staff', $event)"
          />
        </ui-form-field>
        @if (picked().length) {
          <ul class="divide-y divide-border rounded-md border border-border text-sm">
            @for (p of picked(); track p.value) {
              <li class="flex items-center gap-2 px-3 py-2" [attr.data-testid]="'pick-' + p.label">
                <span class="flex-1">{{ p.label }}</span>
                <span class="text-xs text-fg-muted">{{
                  p.kind === 'staff' ? 'Staff' : p.hint
                }}</span>
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="x"
                  type="button"
                  [attr.aria-label]="'Remove ' + p.label"
                  (click)="unpick(p.value)"
                ></button>
              </li>
            }
          </ul>
        }
        <ui-form-field label="Role" for="pt-role" hint="Optional, like Runner or Volunteer.">
          <input uiInput id="pt-role" name="role" maxlength="50" [(ngModel)]="role" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Add</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class ParticipantsDrawer {
  protected readonly data = inject<ParticipantsFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<{ added: number; skipped: number }>>(DialogRef);
  private readonly api = inject(ActivitiesApi);
  protected role = '';
  protected readonly sections = signal(new Set<string>());
  protected readonly students = signal<ComboOption[]>([]);
  protected readonly staff = signal<ComboOption[]>([]);
  protected readonly picked = signal<(ComboOption & { kind: 'student' | 'staff' })[]>([]);
  protected readonly chosen = signal<string | null>(null);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected toggleSection(id: string): void {
    const next = new Set(this.sections());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.sections.set(next);
  }

  protected pick(kind: 'student' | 'staff', id: string | null): void {
    this.chosen.set(id);
    queueMicrotask(() => this.chosen.set(null));
    const o = (kind === 'student' ? this.students() : this.staff()).find((x) => x.value === id);
    if (o && !this.picked().some((p) => p.value === o.value))
      this.picked.set([...this.picked(), { ...o, kind }]);
  }

  protected unpick(id: string): void {
    this.picked.set(this.picked().filter((p) => p.value !== id));
  }

  protected async search(kind: 'student' | 'staff', q: string): Promise<void> {
    const mine = ++this.seq;
    if (q.trim().length < 2) return;
    this.searching.set(true);
    try {
      const list = await firstValueFrom(
        kind === 'student' ? this.api.findStudents(q.trim()) : this.api.findEmployees(q.trim()),
      );
      if (mine !== this.seq) return;
      const opts = list.map((p) => ({
        value: p.id,
        label: p.name,
        hint: [p.code, p.detail].filter(Boolean).join(' · '),
      }));
      (kind === 'student' ? this.students : this.staff).set(opts);
    } catch {
      /* keep the old options */
    } finally {
      if (mine === this.seq) this.searching.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    const picked = this.picked();
    if (!picked.length && !this.sections().size)
      return this.error.set('Choose sections, students or staff to add.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_ids: picked.filter((p) => p.kind === 'student').map((p) => p.value),
          section_ids: [...this.sections()],
          employee_ids: picked.filter((p) => p.kind === 'staff').map((p) => p.value),
          role: this.role.trim() || null,
        }),
      );
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t add them.'));
    } finally {
      this.saving.set(false);
    }
  }
}
