import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  model,
} from '@angular/core';
import { UiCheckbox } from '../../../shared/ui';
import type { PermissionGroup } from '../data-access/iam.models';

/** Friendly names for catalog modules (backend `rbac.Catalog` Module field). */
export const MODULE_LABEL: Record<string, string> = {
  iam: 'Users & roles',
  school: 'School setup',
  academics: 'Academics',
  students: 'Students',
  admissions: 'Admissions',
  hr: 'Staff',
  fees: 'Fees & billing',
  attendance: 'Attendance',
  timetable: 'Timetable',
  exams: 'Exams & results',
  learning: 'Homework',
  comms: 'Communication',
  payroll: 'Payroll',
  accounts: 'Accounts',
  reports: 'Reports',
  files: 'Files',
};

/**
 * Permission checklist grouped by module, with a tri-state "select all" per module.
 *   <app-permission-matrix [catalog]="groups" [(value)]="permissions" [readonly]="role.locked" />
 */
@Component({
  selector: 'app-permission-matrix',
  imports: [UiCheckbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid gap-3 lg:grid-cols-2' },
  template: `
    @for (g of catalog(); track g.module) {
      @let n = countIn(g);
      <fieldset class="rounded-lg border border-border">
        <legend class="sr-only">{{ label(g.module) }}</legend>
        <label
          class="flex cursor-pointer items-center gap-3 border-b border-border bg-surface-2 px-3 py-2.5"
        >
          <input
            type="checkbox"
            uiCheckbox
            [checked]="n === g.permissions.length"
            [indeterminate]="n > 0 && n < g.permissions.length"
            [disabled]="readonly()"
            (change)="toggleGroup(g, $any($event.target).checked)"
          />
          <span class="flex-1 text-sm font-medium text-fg">{{ label(g.module) }}</span>
          <span class="text-xs text-fg-muted tabular-nums">{{ n }}/{{ g.permissions.length }}</span>
        </label>
        <ul class="divide-y divide-border">
          @for (p of g.permissions; track p.code) {
            <li>
              <label class="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-surface-2">
                <input
                  type="checkbox"
                  uiCheckbox
                  class="mt-0.5"
                  [checked]="selected().has(p.code)"
                  [disabled]="readonly()"
                  (change)="toggle(p.code, $any($event.target).checked)"
                />
                <span class="min-w-0">
                  <span class="block text-sm text-fg">{{ p.description }}</span>
                  <span class="block text-xs text-fg-subtle">{{ p.code }}</span>
                </span>
              </label>
            </li>
          }
        </ul>
      </fieldset>
    }
  `,
})
export class PermissionMatrix {
  readonly catalog = input<PermissionGroup[]>([]);
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly value = model<string[]>([]);

  protected readonly selected = computed(() => new Set(this.value()));

  protected label(module: string): string {
    return MODULE_LABEL[module] ?? module.charAt(0).toUpperCase() + module.slice(1);
  }

  protected countIn(g: PermissionGroup): number {
    const s = this.selected();
    return g.permissions.filter((p) => s.has(p.code)).length;
  }

  protected toggle(code: string, on: boolean): void {
    this.value.set(togglePermissions(this.value(), [code], on));
  }

  protected toggleGroup(g: PermissionGroup, on: boolean): void {
    this.value.set(
      togglePermissions(
        this.value(),
        g.permissions.map((p) => p.code),
        on,
      ),
    );
  }
}

/** Adds or removes codes, keeping the list sorted and unique. */
export function togglePermissions(current: string[], codes: string[], on: boolean): string[] {
  const s = new Set(current);
  for (const c of codes) {
    if (on) s.add(c);
    else s.delete(c);
  }
  return [...s].sort();
}
