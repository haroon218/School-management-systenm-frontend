import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect } from '../../../shared/ui';
import type { Employee, StaffRole } from '../data-access/staff.models';

export interface LoginDrawerData {
  employee: Employee;
  roles: () => Promise<StaffRole[]>;
  invite: (roleId: string) => Promise<void>;
}

/** Roles a staff login can start with (portal and owner roles are given elsewhere). */
const HIDDEN = new Set(['owner', 'parent', 'student']);

const ERRORS: Record<string, string> = {
  employee_email_required: 'Add an email address to this profile first: the invite is sent there.',
  employee_has_login: 'This staff member already has a login.',
  already_member: 'This email already belongs to a member of your school.',
  privilege_escalation: 'You can only give roles whose permissions you have yourself.',
};

/** Invites a staff member to sign in with one role and links the login to their profile (D089). */
@Component({
  selector: 'app-login-drawer',
  imports: [FormsModule, UiButton, UiDrawerShell, UiFormField, UiIcon, UiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell title="Give login" [description]="data.employee.full_name">
      @if (error(); as err) {
        <div
          role="alert"
          class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
        </div>
      }
      <div class="flex flex-col gap-4">
        <p class="text-sm text-fg-muted">
          We email an invite to
          <b class="font-medium text-fg">{{ data.employee.email }}</b>. Once they set a password,
          they sign in to their own day: lessons, registers, leave and payslips.
        </p>
        <ui-form-field
          label="Role"
          for="lg-role"
          required
          hint="You can add more roles later under Users & roles."
        >
          <select uiSelect id="lg-role" [(ngModel)]="roleId" [disabled]="!roles().length">
            <option value="">{{ roles().length ? 'Choose a role…' : 'Loading roles…' }}</option>
            @for (r of roles(); track r.id) {
              <option [value]="r.id">{{ r.name }}</option>
            }
          </select>
        </ui-form-field>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          uiButton
          type="button"
          icon="send"
          [loading]="saving()"
          [disabled]="!roleId()"
          (click)="submit()"
        >
          Send invite
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class LoginDrawer {
  protected readonly data = inject<LoginDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  protected readonly roleId = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly all = signal<StaffRole[]>([]);
  protected readonly roles = computed(() => this.all().filter((r) => !HIDDEN.has(r.code)));

  constructor() {
    this.data
      .roles()
      .then((list) => {
        this.all.set(list);
        const suggested = this.data.employee.is_teaching ? 'teacher' : '';
        const match = list.find((r) => r.code === suggested);
        if (match) this.roleId.set(match.id);
      })
      .catch(() => this.error.set('Couldn’t load roles. Close and try again.'));
  }

  protected async submit(): Promise<void> {
    if (!this.roleId() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.invite(this.roleId());
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(ERRORS[p.code] ?? p.detail ?? 'Couldn’t send the invite.');
    } finally {
      this.saving.set(false);
    }
  }
}
