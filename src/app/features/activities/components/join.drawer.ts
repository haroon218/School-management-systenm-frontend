import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiCheckbox, UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { ActivitiesApi } from '../data-access/activities.api';
import { aError, type Activity, type JoinInput } from '../data-access/activities.models';
import { ErrorAlert } from './error-alert';

export interface JoinFormData {
  activity: Activity;
  canWaive: boolean;
  save: (input: JoinInput) => Promise<{ added: number; billed: number }>;
}

/** Add one or more students to an activity. */
@Component({
  selector: 'app-join-drawer',
  imports: [
    ErrorAlert,
    FormsModule,
    MoneyPipe,
    UiButton,
    UiCheckbox,
    UiCombobox,
    UiDrawerShell,
    UiFormField,
    UiInput,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Add members" [description]="data.activity.name">
      <app-error-alert [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        <ui-form-field label="Student" for="jn-student" hint="Pick each student to add.">
          <ui-combobox
            id="jn-student"
            name="student"
            remote
            placeholder="Name or admission number"
            emptyText="Type at least 2 characters"
            [ngModel]="chosen()"
            (ngModelChange)="pick($event)"
            [options]="found()"
            [loading]="searching()"
            (search)="search($event)"
          />
        </ui-form-field>
        @if (picked().length) {
          <ul class="divide-y divide-border rounded-md border border-border text-sm">
            @for (p of picked(); track p.value) {
              <li class="flex items-center gap-2 px-3 py-2" [attr.data-testid]="'pick-' + p.label">
                <span class="flex-1">{{ p.label }}</span>
                <span class="text-xs text-fg-muted">{{ p.hint }}</span>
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
        <ui-form-field label="Role" for="jn-role" hint="Optional, like Captain or Secretary.">
          <input uiInput id="jn-role" name="role" maxlength="50" [(ngModel)]="role" />
        </ui-form-field>
        @if (data.activity.fee_minor > 0) {
          <p class="text-sm text-fg-muted">
            Each new member is billed {{ data.activity.fee_minor | money }} once.
          </p>
          @if (data.canWaive) {
            <label class="flex items-center gap-2 text-sm">
              <input type="checkbox" uiCheckbox name="waive" [(ngModel)]="waive" />
              Don't bill these students
            </label>
          }
        }
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">Add members</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class JoinDrawer {
  protected readonly data = inject<JoinFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<{ added: number; billed: number }>>(DialogRef);
  private readonly api = inject(ActivitiesApi);
  protected role = '';
  protected waive = false;
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly picked = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  protected readonly chosen = signal<string | null>(null);

  protected pick(id: string | null): void {
    this.chosen.set(id);
    // Clear the box so the next student can be picked.
    queueMicrotask(() => this.chosen.set(null));
    const o = this.found().find((x) => x.value === id);
    if (o && !this.picked().some((p) => p.value === o.value))
      this.picked.set([...this.picked(), o]);
  }

  protected unpick(id: string): void {
    this.picked.set(this.picked().filter((p) => p.value !== id));
  }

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
    if (!this.picked().length) return this.error.set('Choose at least one student.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_ids: this.picked().map((p) => p.value),
          role: this.role.trim() || null,
          waive_fee: this.waive,
        }),
      );
    } catch (e) {
      this.error.set(aError(e, 'Couldn’t add the members.'));
    } finally {
      this.saving.set(false);
    }
  }
}
