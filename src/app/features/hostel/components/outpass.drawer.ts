import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCombobox, type ComboOption } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiFormField, UiInput } from '../../../shared/ui/form-field/form-field';
import { HostelApi } from '../data-access/hostel.api';
import {
  hsError,
  localInput,
  nextHour,
  type Outpass,
  type OutpassInput,
} from '../data-access/hostel.models';
import { HsError } from './error-alert';

export interface OutpassFormData {
  /** A family asking for their own child; staff search for a resident instead. */
  child?: { id: string; name: string };
  yearId: string | null;
  save: (input: OutpassInput) => Promise<Outpass>;
}

/** Issue an out-pass (staff) or ask for one (family). */
@Component({
  selector: 'app-outpass-drawer',
  imports: [FormsModule, HsError, UiButton, UiCombobox, UiDrawerShell, UiFormField, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="child ? 'Ask for an out-pass' : 'Issue an out-pass'"
      [description]="
        child
          ? 'For ' +
            child.name +
            '. The hostel approves it and you’ll be told when they leave and return.'
          : 'Staff passes are approved at once; the family is told when the student leaves and returns.'
      "
    >
      <app-hs-error [message]="error()" />
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
        @if (!child) {
          <ui-form-field label="Student" for="op-student" required>
            <ui-combobox
              id="op-student"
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
        <ui-form-field label="Reason" for="op-reason" required>
          <input uiInput id="op-reason" name="reason" maxlength="300" [(ngModel)]="reason" />
        </ui-form-field>
        <div class="grid grid-cols-2 gap-3">
          <ui-form-field label="Leaves" for="op-out" required>
            <input uiInput id="op-out" name="out" type="datetime-local" [(ngModel)]="outAt" />
          </ui-form-field>
          <ui-form-field label="Back by" for="op-in" required>
            <input uiInput id="op-in" name="in" type="datetime-local" [(ngModel)]="inAt" />
          </ui-form-field>
        </div>
        <ui-form-field label="Picked up by" for="op-escort" hint="Who collects them, if anyone.">
          <input uiInput id="op-escort" name="escort" maxlength="100" [(ngModel)]="escort" />
        </ui-form-field>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="save()">
          {{ child ? 'Send request' : 'Issue' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class OutpassDrawer {
  protected readonly data = inject<OutpassFormData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Outpass>>(DialogRef);
  private readonly api = inject(HostelApi);
  protected readonly child = this.data.child;
  protected studentId: string | null = this.child?.id ?? null;
  protected reason = '';
  protected outAt = localInput(nextHour());
  protected inAt = localInput(nextHour(4));
  protected escort = '';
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
      const list = await firstValueFrom(this.api.findStudents(q.trim(), this.data.yearId));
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
    if (!this.studentId) return this.error.set('Choose a student.');
    if (!this.reason.trim()) return this.error.set('Say why they are going out.');
    if (!this.outAt || !this.inAt) return this.error.set('Choose when they leave and return.');
    const out = new Date(this.outAt);
    const back = new Date(this.inAt);
    if (back <= out) return this.error.set('The return must be after leaving.');
    if (this.saving()) return;
    this.saving.set(true);
    try {
      this.ref.close(
        await this.data.save({
          student_id: this.studentId,
          reason: this.reason.trim(),
          out_at: out.toISOString(),
          expected_in_at: back.toISOString(),
          escort_name: this.escort.trim() || undefined,
        }),
      );
    } catch (e) {
      this.error.set(hsError(e, 'Couldn’t save the out-pass.'));
    } finally {
      this.saving.set(false);
    }
  }
}
