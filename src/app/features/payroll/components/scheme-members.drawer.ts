import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { type ComboOption, UiCombobox } from '../../../shared/ui/combobox/combobox';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import { UiInput } from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import type { Scheme, SchemeMember } from '../data-access/payroll.models';

export interface SchemeMembersDrawerData {
  scheme: Scheme;
  members: SchemeMember[];
  /** Staff who can be added (from the salary register). */
  employees: ComboOption[];
  save: (members: { employee_id: string; member_number: string }[]) => Promise<unknown>;
}

interface Row {
  employee_id: string;
  label: string;
  hint: string;
  member_number: string;
}

/** A scheme's members and their member numbers (P3, D107). */
@Component({
  selector: 'app-scheme-members-drawer',
  imports: [FormsModule, UiButton, UiCombobox, UiDrawerShell, UiIcon, UiInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.scheme.name + ' members'"
      [description]="
        data.scheme.membership === 'enrolled'
          ? 'Only these staff contribute.'
          : 'Everyone on the payroll contributes; list staff here to record their member numbers.'
      "
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="mb-4 flex items-end gap-2">
        <label class="flex flex-1 flex-col gap-1.5 text-xs font-medium text-fg" for="sm-add">
          Add a staff member
          <ui-combobox
            id="sm-add"
            placeholder="Name or code"
            [options]="available()"
            [ngModel]="pick()"
            (ngModelChange)="add($event)"
          />
        </label>
      </div>
      @if (!rows().length) {
        <p class="rounded-md bg-surface-2 px-3 py-6 text-center text-sm text-fg-muted">
          No members yet.
        </p>
      } @else {
        <ul class="divide-y divide-border rounded-md border border-border" aria-label="Members">
          @for (r of rows(); track r.employee_id) {
            <li class="flex flex-wrap items-center gap-3 px-3 py-2">
              <span class="min-w-32 flex-1">
                <span class="block text-sm font-medium text-fg">{{ r.label }}</span>
                <span class="block text-xs text-fg-muted">{{ r.hint }}</span>
              </span>
              <input
                uiInput
                class="h-8! w-36 text-xs"
                maxlength="40"
                placeholder="Member number"
                [attr.aria-label]="'Member number for ' + r.label"
                [value]="r.member_number"
                (input)="setNumber(r.employee_id, $any($event.target).value)"
              />
              <button
                uiButton
                variant="ghost"
                size="sm"
                icon="trash"
                type="button"
                [attr.aria-label]="'Remove ' + r.label"
                (click)="remove(r.employee_id)"
              ></button>
            </li>
          }
        </ul>
        <p class="mt-2 text-xs text-fg-muted">{{ rows().length }} members</p>
      }
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save members</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class SchemeMembersDrawer {
  protected readonly data = inject<SchemeMembersDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly rows = signal<Row[]>(
    this.data.members.map((m) => ({
      employee_id: m.employee_id,
      label: m.employee_name,
      hint: [m.employee_code, m.branch_name].filter(Boolean).join(' · '),
      member_number: m.member_number ?? '',
    })),
  );
  protected readonly pick = signal<string | null>(null);
  protected readonly available = computed(() => {
    const taken = new Set(this.rows().map((r) => r.employee_id));
    return this.data.employees.filter((e) => !taken.has(e.value));
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected add(id: string | null): void {
    const e = this.data.employees.find((x) => x.value === id);
    if (!e) return;
    this.rows.update((rs) => [
      ...rs,
      { employee_id: e.value, label: e.label, hint: e.hint ?? '', member_number: '' },
    ]);
    this.pick.set(null);
  }

  protected remove(id: string): void {
    this.rows.update((rs) => rs.filter((r) => r.employee_id !== id));
  }

  protected setNumber(id: string, v: string): void {
    this.rows.update((rs) =>
      rs.map((r) => (r.employee_id === id ? { ...r, member_number: v } : r)),
    );
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(
        this.rows().map((r) => ({
          employee_id: r.employee_id,
          member_number: r.member_number.trim(),
        })),
      );
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(p.errors?.[0]?.message ?? p.detail ?? 'Couldn’t save.');
    } finally {
      this.saving.set(false);
    }
  }
}
