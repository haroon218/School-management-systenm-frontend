import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { toProblem } from '../../../core/http/api.models';
import { UiButton } from '../../../shared/ui/button/button';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { UiDrawerShell } from '../../../shared/ui/drawer/drawer';
import {
  UiCheckbox,
  UiFormField,
  UiInput,
  UiSelect,
} from '../../../shared/ui/form-field/form-field';
import { UiIcon } from '../../../shared/ui/icon/icon';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import {
  ACCOUNT_ERRORS,
  ACCOUNT_TYPE_LABEL,
  ACCOUNT_TYPES,
  type Account,
  type AccountInput,
  type AccountType,
} from '../data-access/accounts.models';
import { problemMessage } from '../../../core/http/problem';

export interface AccountDrawerData {
  chart: Account[];
  /** Editing this account; absent to add one. */
  account?: Account;
  /** Pre-selected parent when adding. */
  parentId?: string;
  save: (input: AccountInput) => Promise<unknown>;
  remove: () => Promise<unknown>;
}

/** Add or edit an account. Its type follows the group it sits under. */
@Component({
  selector: 'app-account-drawer',
  imports: [
    FormsModule,
    UiButton,
    UiCheckbox,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      [title]="data.account ? 'Edit account' : 'New account'"
      [description]="
        data.account?.system_key
          ? 'A built-in account: automatic postings use it, so it stays active.'
          : 'Post to accounts; groups only total the accounts under them.'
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
      <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); submit()">
        <ui-form-field label="Under" for="ac-parent">
          <select
            uiSelect
            id="ac-parent"
            name="parent"
            [ngModel]="parentId()"
            (ngModelChange)="parentId.set($event)"
          >
            <option value="">Top level</option>
            @for (g of groups(); track g.id) {
              <option [value]="g.id">{{ indent(g.depth) }}{{ g.code }} · {{ g.name }}</option>
            }
          </select>
        </ui-form-field>
        @if (!parentId()) {
          <ui-form-field
            label="Type"
            for="ac-type"
            required
            [error]="tried() && !type() ? 'Choose a type.' : null"
          >
            <select
              uiSelect
              id="ac-type"
              name="type"
              [ngModel]="type()"
              (ngModelChange)="type.set($event)"
            >
              <option value="" disabled>Choose…</option>
              @for (t of types; track t) {
                <option [value]="t">{{ typeLabel[t] }}</option>
              }
            </select>
          </ui-form-field>
        } @else {
          <p class="text-sm text-fg-muted">Type: {{ typeLabel[parentType()!] }} (from the group)</p>
        }
        <div class="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <ui-form-field
            label="Code"
            for="ac-code"
            required
            [error]="tried() && !code().trim() ? 'Enter a code.' : null"
          >
            <input
              uiInput
              id="ac-code"
              name="code"
              maxlength="20"
              [ngModel]="code()"
              (ngModelChange)="code.set($event)"
            />
          </ui-form-field>
          <ui-form-field
            label="Name"
            for="ac-name"
            required
            [error]="tried() && !name().trim() ? 'Enter a name.' : null"
          >
            <input
              uiInput
              id="ac-name"
              name="name"
              maxlength="120"
              [ngModel]="name()"
              (ngModelChange)="name.set($event)"
            />
          </ui-form-field>
        </div>
        <ui-form-field label="Description" for="ac-desc">
          <input
            uiInput
            id="ac-desc"
            name="description"
            maxlength="300"
            [(ngModel)]="description"
          />
        </ui-form-field>
        @if (!data.account) {
          <label class="flex items-center gap-2 text-sm text-fg">
            <input type="checkbox" uiCheckbox name="group" [(ngModel)]="isGroup" />
            Group (holds other accounts, takes no postings)
          </label>
        } @else if (!data.account.system_key) {
          <ui-switch [(checked)]="active" description="Inactive accounts take no new postings"
            >Active</ui-switch
          >
        }
        <button type="submit" hidden></button>
      </form>
      <div drawer-footer>
        @if (data.account && !data.account.system_key && !data.account.used) {
          <button
            uiButton
            variant="ghost"
            type="button"
            class="mr-auto text-danger"
            [loading]="removing()"
            (click)="remove()"
          >
            Delete
          </button>
        }
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">Save</button>
      </div>
    </ui-drawer-shell>
  `,
})
export class AccountDrawer {
  protected readonly data = inject<AccountDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly dialogs = inject(DialogService);
  protected readonly types = ACCOUNT_TYPES;
  protected readonly typeLabel = ACCOUNT_TYPE_LABEL;
  private readonly a = this.data.account;
  protected readonly parentId = signal(
    this.a ? (this.a.parent_id ?? '') : (this.data.parentId ?? ''),
  );
  protected readonly type = signal<AccountType | ''>(this.a?.type ?? '');
  protected readonly code = signal(this.a?.code ?? '');
  protected readonly name = signal(this.a?.name ?? '');
  protected description = this.a?.description ?? '';
  protected isGroup = false;
  protected readonly active = signal(this.a?.is_active ?? true);
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly removing = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Groups it may sit under: not itself or anything below it. */
  protected readonly groups = computed(() => {
    const own = this.a?.id;
    const below = new Set<string>();
    if (own)
      for (const acc of this.data.chart)
        if (acc.parent_id && (acc.parent_id === own || below.has(acc.parent_id))) below.add(acc.id);
    return this.data.chart.filter((g) => g.is_group && g.id !== own && !below.has(g.id));
  });
  protected readonly parentType = computed(
    () => this.data.chart.find((g) => g.id === this.parentId())?.type ?? null,
  );

  protected indent(depth: number): string {
    return '  '.repeat(depth);
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    if (
      !this.code().trim() ||
      !this.name().trim() ||
      (!this.parentId() && !this.type()) ||
      this.saving()
    )
      return;
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save({
        parent_id: this.parentId() || null,
        code: this.code().trim(),
        name: this.name().trim(),
        type: this.parentId() ? undefined : (this.type() as AccountType),
        is_group: this.a ? this.a.is_group : this.isGroup,
        is_active: this.active(),
        description: this.description.trim() || undefined,
      });
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(
        problemMessage(p, { codes: ACCOUNT_ERRORS, fallback: 'Couldn’t save. Try again.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this account?',
      message: `${this.a!.code} ${this.a!.name} is removed from the chart.`,
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    this.removing.set(true);
    try {
      await this.data.remove();
      this.ref.close(true);
    } catch (e) {
      const p = toProblem(e);
      this.error.set(ACCOUNT_ERRORS[p.code] ?? p.detail ?? 'Couldn’t delete.');
    } finally {
      this.removing.set(false);
    }
  }
}
