import { ChangeDetectionStrategy, Component, booleanAttribute, input, model } from '@angular/core';
import { UiButton, UiSelect } from '../../../shared/ui';
import type { BranchSummary } from '../../../core/auth/auth.models';
import type { Assignment, Role } from '../data-access/iam.models';

/**
 * Edits a list of role assignments: each row is a role + branch scope ("All branches" = null).
 *   <app-role-assignments [roles]="roles" [branches]="branches" [(value)]="assignments" />
 */
@Component({
  selector: 'app-role-assignments',
  imports: [UiButton, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-2' },
  template: `
    @for (a of value(); track $index; let i = $index) {
      <div class="flex items-center gap-2">
        <select
          uiSelect
          class="min-w-0 flex-1"
          [attr.aria-label]="'Role ' + (i + 1)"
          [value]="a.role_id"
          [disabled]="disabled()"
          (change)="patch(i, { role_id: $any($event.target).value })"
        >
          <option value="" disabled>Choose a role…</option>
          @for (r of assignable(); track r.id) {
            <option [value]="r.id" [selected]="r.id === a.role_id">{{ r.name }}</option>
          }
        </select>
        <select
          uiSelect
          class="min-w-0 flex-1"
          [attr.aria-label]="'Branch for role ' + (i + 1)"
          [disabled]="disabled()"
          (change)="patch(i, { branch_id: $any($event.target).value || null })"
        >
          <option value="" [selected]="!a.branch_id">All branches</option>
          @for (b of branches(); track b.id) {
            <option [value]="b.id" [selected]="b.id === a.branch_id">{{ b.name }}</option>
          }
        </select>
        <button
          uiButton
          type="button"
          variant="ghost"
          size="icon"
          icon="trash"
          [attr.aria-label]="'Remove role ' + (i + 1)"
          [disabled]="disabled() || value().length === 1"
          (click)="remove(i)"
        ></button>
      </div>
    }
    @if (!disabled()) {
      <div>
        <button uiButton type="button" variant="ghost" size="sm" icon="plus" (click)="add()">
          Add another role
        </button>
      </div>
    }
  `,
})
export class RoleAssignments {
  readonly roles = input<Role[]>([]);
  readonly branches = input<BranchSummary[]>([]);
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly value = model<Assignment[]>([{ role_id: '', branch_id: null }]);

  /** The Owner role is never handed out from here (ownership transfer is a separate flow). */
  protected assignable(): Role[] {
    return this.roles().filter((r) => !r.locked);
  }

  protected patch(i: number, change: Partial<Assignment>): void {
    this.value.update((v) => v.map((a, j) => (j === i ? { ...a, ...change } : a)));
  }

  protected add(): void {
    this.value.update((v) => [...v, { role_id: '', branch_id: null }]);
  }

  protected remove(i: number): void {
    this.value.update((v) => v.filter((_, j) => j !== i));
  }
}

/** Drops empty rows and exact duplicates; null when nothing valid is left. */
export function cleanAssignments(list: Assignment[]): Assignment[] | null {
  const seen = new Set<string>();
  const out = list.filter((a) => {
    const k = `${a.role_id}|${a.branch_id ?? ''}`;
    if (!a.role_id || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return out.length ? out : null;
}
