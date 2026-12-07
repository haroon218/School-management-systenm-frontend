import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import type { BranchSummary } from '../../../core/auth/auth.models';
import { toProblem } from '../../../core/http/api.models';
import { toE164 } from '../../../shared/utils/phone';
import {
  UiAvatar,
  UiBadge,
  UiButton,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  statusTone,
} from '../../../shared/ui';
import {
  STATUS_LABEL,
  TYPE_LABEL,
  type Assignment,
  type InvitableType,
  type InviteRequest,
  type Member,
  type Role,
} from '../data-access/iam.models';
import { RoleAssignments, cleanAssignments } from './role-assignments';

export interface MemberDrawerData {
  /** null = invite a new person. */
  member: Member | null;
  roles: Role[];
  branches: BranchSummary[];
  invite: (req: InviteRequest) => Promise<unknown>;
  setRoles: (memberId: string, roles: Assignment[]) => Promise<unknown>;
}

/** Problem codes that explain themselves better than the generic detail. */
const MESSAGES: Record<string, string> = {
  privilege_escalation: 'You can only give roles whose permissions you hold yourself.',
  branch_scope: 'You can only assign roles in branches you manage.',
  last_owner: 'The school must keep at least one owner.',
};

/** Invite drawer (role + branch scope) and, for an existing member, the role editor. */
@Component({
  selector: 'app-member-drawer',
  imports: [
    ReactiveFormsModule,
    RoleAssignments,
    UiAvatar,
    UiBadge,
    UiButton,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.member ? 'Manage access' : 'Invite user'"
      [description]="
        data.member
          ? 'Roles decide what this person can see and do.'
          : 'They get an email with a link to join your school.'
      "
    >
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
          <span>{{ err }}</span>
        </div>
      }

      @if (data.member; as m) {
        <div class="mb-5 flex items-center gap-3 rounded-lg border border-border p-3">
          <ui-avatar [name]="m.full_name" [size]="40" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-fg">{{ m.full_name }}</p>
            <p class="truncate text-sm text-fg-muted">{{ m.email ?? m.phone ?? '—' }}</p>
          </div>
          <ui-badge [tone]="tone(m.status)" dot>{{ statusLabel[m.status] }}</ui-badge>
        </div>
      } @else {
        <form [formGroup]="form" class="mb-5 flex flex-col gap-4" (ngSubmit)="submit()" novalidate>
          <ui-form-field label="Full name" for="inv-name" required [error]="err('full_name')">
            <input uiInput id="inv-name" formControlName="full_name" autocomplete="off" />
          </ui-form-field>
          <ui-form-field label="Email" for="inv-email" required [error]="err('email')">
            <input uiInput id="inv-email" type="email" formControlName="email" autocomplete="off" />
          </ui-form-field>
          <div class="grid gap-4 sm:grid-cols-2">
            <ui-form-field
              label="Phone"
              for="inv-phone"
              hint="Optional, e.g. 0300 1234567"
              [error]="err('phone')"
            >
              <input
                uiInput
                id="inv-phone"
                type="tel"
                formControlName="phone"
                (blur)="form.controls.phone.setValue(toE164(form.controls.phone.value))"
              />
            </ui-form-field>
            <ui-form-field label="Type" for="inv-type">
              <select uiSelect id="inv-type" formControlName="user_type">
                @for (t of types; track t) {
                  <option [value]="t">{{ typeLabel[t] }}</option>
                }
              </select>
            </ui-form-field>
          </div>
          <button type="submit" class="hidden" aria-hidden="true" tabindex="-1"></button>
        </form>
      }

      <fieldset>
        <legend class="mb-1 text-sm font-medium text-fg">Roles</legend>
        <p class="mb-3 text-xs text-fg-muted">
          Scope a role to one branch, or leave it on “All branches”.
        </p>
        <app-role-assignments
          [roles]="data.roles"
          [branches]="data.branches"
          [value]="assignments()"
          (valueChange)="assignments.set($event)"
        />
        @if (rolesError()) {
          <p class="mt-2 text-xs text-danger">{{ rolesError() }}</p>
        }
      </fieldset>

      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.member ? 'Save roles' : 'Send invite' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class MemberDrawer {
  protected readonly data = inject<MemberDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);

  protected readonly types: InvitableType[] = ['staff', 'guardian', 'student'];
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly tone = statusTone;

  protected readonly toE164 = toE164;
  protected readonly form = inject(NonNullableFormBuilder).group({
    full_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.pattern(/^\+[1-9]\d{6,14}$/)],
    user_type: ['staff' as InvitableType],
  });

  protected readonly assignments = signal<Assignment[]>(
    this.data.member?.roles.map((r) => ({ role_id: r.role_id, branch_id: r.branch_id })) ?? [
      { role_id: '', branch_id: null },
    ],
  );
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rolesError = signal<string | null>(null);

  protected err(name: 'full_name' | 'email' | 'phone'): string | null {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    if (c.hasError('required')) return 'Required.';
    if (c.hasError('email')) return 'Enter a valid email address.';
    if (c.hasError('pattern')) return 'Enter a mobile number, e.g. 0300 1234567 or +923001234567.';
    if (c.hasError('minlength')) return 'Too short.';
    return 'Too long.';
  }

  protected async submit(): Promise<void> {
    const roles = cleanAssignments(this.assignments());
    this.rolesError.set(roles ? null : 'Pick at least one role.');
    if (!this.data.member) this.form.markAllAsTouched();
    if (!roles || (!this.data.member && this.form.invalid)) return;

    this.saving.set(true);
    this.error.set(null);
    try {
      if (this.data.member) {
        await this.data.setRoles(this.data.member.id, roles);
      } else {
        const v = this.form.getRawValue();
        await this.data.invite({
          full_name: v.full_name.trim(),
          email: v.email.trim(),
          ...(v.phone ? { phone: v.phone } : {}),
          user_type: v.user_type,
          roles,
        });
      }
      this.ref.close(true);
    } catch (e) {
      this.showError(e);
    } finally {
      this.saving.set(false);
    }
  }

  private showError(e: unknown): void {
    const p = toProblem(e);
    if (p.code === 'already_member' || p.code === 'already_invited') {
      this.form.controls.email.setErrors({ server: p.detail });
      this.form.controls.email.markAsTouched();
      return;
    }
    let unmapped = false;
    for (const fe of p.errors ?? []) {
      const c = this.form.get(fe.field.split('.')[0]);
      if (c && fe.field !== 'roles') {
        c.setErrors({ server: fe.message });
        c.markAsTouched();
      } else unmapped = true;
    }
    if (!p.errors?.length || unmapped) {
      this.error.set(MESSAGES[p.code] ?? p.detail ?? 'Something went wrong. Please try again.');
    }
  }
}
