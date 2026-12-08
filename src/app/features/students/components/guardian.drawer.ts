import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import { toE164 } from '../../../shared/utils/phone';
import {
  CustomFieldsEditor,
  applyCustomErrors,
  useCustomFields,
} from '../../../shared/custom-fields';
import {
  UiButton,
  UiCombobox,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSwitch,
  type ComboOption,
} from '../../../shared/ui';
import { StudentsApi } from '../data-access/students.api';
import {
  RELATIONSHIPS,
  STUDENT_ERRORS,
  type GuardianDraft,
  type GuardianLink,
  type GuardianSummary,
  type Relationship,
} from '../data-access/students.models';

export interface GuardianDrawerData {
  /** Set when editing how an already-linked guardian relates to the student. */
  link?: GuardianLink;
  /** Guardian IDs already on the student (hidden from search). */
  exclude: string[];
  /** First guardian of a student: primary + fee payer by default. */
  first: boolean;
  /** Detail page: persists the draft. Wizard: omitted, the drawer just returns the draft. */
  save?: (draft: GuardianDraft) => Promise<unknown>;
}

/** Add a parent/guardian (find an existing one by phone or name — siblings share guardians — or create one). */
@Component({
  selector: 'app-guardian-drawer',
  imports: [
    CustomFieldsEditor,
    ReactiveFormsModule,
    UiButton,
    UiCombobox,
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
      [title]="data.link ? data.link.full_name : 'Add parent or guardian'"
      [description]="
        data.link ? data.link.phone : 'Search first — a sibling’s parent is already on file.'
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
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-4" novalidate>
        @if (!data.link) {
          <div
            class="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1"
            role="radiogroup"
            aria-label="Guardian"
          >
            @for (m of modes; track m.value) {
              <button
                type="button"
                role="radio"
                class="rounded-md px-3 py-1.5 text-sm font-medium transition"
                [class]="
                  mode() === m.value
                    ? 'bg-surface text-fg shadow-xs'
                    : 'text-fg-muted hover:text-fg'
                "
                [attr.aria-checked]="mode() === m.value"
                (click)="mode.set(m.value)"
              >
                {{ m.label }}
              </button>
            }
          </div>

          @if (mode() === 'existing') {
            <ui-form-field
              label="Find by phone or name"
              for="gd-find"
              required
              [error]="findError()"
            >
              <ui-combobox
                id="gd-find"
                remote
                formControlName="existing"
                placeholder="0300… or name"
                emptyText="Type at least 3 characters"
                [options]="found()"
                [loading]="searching()"
                (search)="search($event)"
              />
            </ui-form-field>
          } @else {
            <ui-form-field label="Full name" for="gd-name" required [error]="err('full_name')">
              <input uiInput id="gd-name" formControlName="full_name" autocomplete="off" />
            </ui-form-field>
            <div class="grid gap-4 sm:grid-cols-2">
              <ui-form-field
                label="Mobile"
                for="gd-phone"
                required
                [error]="err('phone')"
                hint="Used for SMS and to find siblings"
              >
                <input
                  uiInput
                  id="gd-phone"
                  type="tel"
                  formControlName="phone"
                  placeholder="0300-1234567"
                />
              </ui-form-field>
              <ui-form-field label="Other phone" for="gd-alt">
                <input uiInput id="gd-alt" type="tel" formControlName="alt_phone" />
              </ui-form-field>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <ui-form-field label="Email" for="gd-email" [error]="err('email')">
                <input uiInput id="gd-email" type="email" formControlName="email" />
              </ui-form-field>
              <ui-form-field label="Occupation" for="gd-occ">
                <input uiInput id="gd-occ" formControlName="occupation" />
              </ui-form-field>
            </div>
            <app-custom-fields-editor
              idPrefix="g-"
              [fields]="custom.fields()"
              [group]="custom.group()"
            />
          }
        }

        <ui-form-field label="Relationship" for="gd-rel">
          <select uiSelect id="gd-rel" formControlName="relationship">
            @for (r of relationships; track r.value) {
              <option [value]="r.value">{{ r.label }}</option>
            }
          </select>
        </ui-form-field>
        <div class="flex flex-col gap-3 rounded-lg border border-border p-4">
          <ui-switch
            formControlName="is_primary_contact"
            description="Gets school calls and messages first."
          >
            Primary contact
          </ui-switch>
          <ui-switch
            formControlName="is_fee_payer"
            description="Invoices and receipts are addressed to them."
          >
            Pays fees
          </ui-switch>
          <ui-switch formControlName="can_pickup">Can pick up from school</ui-switch>
          <ui-switch formControlName="lives_with">Lives with the student</ui-switch>
        </div>
        <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
      </form>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{ data.link ? 'Save' : 'Add guardian' }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class GuardianDrawer {
  protected readonly data = inject<GuardianDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<GuardianDraft>>(DialogRef);
  private readonly api = inject(StudentsApi);
  private readonly l = this.data.link;

  protected readonly modes = [
    { value: 'existing' as const, label: 'Find existing' },
    { value: 'new' as const, label: 'New guardian' },
  ];
  protected readonly relationships = RELATIONSHIPS;
  protected readonly mode = signal<'existing' | 'new'>('existing');
  protected readonly found = signal<ComboOption[]>([]);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly findError = signal<string | null>(null);
  private hits = new Map<string, GuardianSummary>();
  /** The school's custom guardian fields, for a new guardian. */
  protected readonly custom = useCustomFields('guardian');

  protected readonly form = inject(NonNullableFormBuilder).group({
    existing: [''],
    full_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    phone: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(30)]],
    alt_phone: [''],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    occupation: [''],
    relationship: [
      (this.l?.relationship ?? (this.data.first ? 'father' : 'mother')) as Relationship,
    ],
    is_primary_contact: [this.l?.is_primary_contact ?? this.data.first],
    is_fee_payer: [this.l?.is_fee_payer ?? this.data.first],
    can_pickup: [this.l?.can_pickup ?? true],
    lives_with: [this.l?.lives_with ?? true],
  });

  protected err(name: 'full_name' | 'phone' | 'email'): string | null {
    const c = this.form.controls[name];
    if (!c.touched || c.valid) return null;
    if (c.hasError('server')) return c.getError('server') as string;
    if (c.hasError('required')) return 'Required.';
    if (c.hasError('email')) return 'Enter a valid email address.';
    if (c.hasError('minlength')) return 'Too short.';
    return 'Too long.';
  }

  protected async search(q: string): Promise<void> {
    if (q.trim().length < 3) {
      this.found.set([]);
      return;
    }
    this.searching.set(true);
    try {
      const list = (await firstValueFrom(this.api.searchGuardians(q))).filter(
        (g) => !this.data.exclude.includes(g.id),
      );
      this.hits = new Map(list.map((g) => [g.id, g]));
      this.found.set(
        list.map((g) => ({
          value: g.id,
          label: g.full_name,
          hint: `${g.phone}${g.student_count ? ` · ${g.student_count} child${g.student_count === 1 ? '' : 'ren'}` : ''}`,
        })),
      );
    } catch {
      this.found.set([]);
    } finally {
      this.searching.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const v = this.form.getRawValue();
    const flags = {
      relationship: v.relationship,
      is_primary_contact: v.is_primary_contact,
      is_fee_payer: v.is_fee_payer,
      can_pickup: v.can_pickup,
      lives_with: v.lives_with,
    };
    let draft: GuardianDraft;
    if (this.l) {
      draft = {
        kind: 'existing',
        guardian: {
          id: this.l.guardian_id,
          full_name: this.l.full_name,
          phone: this.l.phone,
          email: this.l.email,
          user_id: this.l.user_id,
          student_count: 0,
        },
        ...flags,
      };
    } else if (this.mode() === 'existing') {
      const g = this.hits.get(v.existing);
      if (!g) {
        this.findError.set('Pick a guardian from the list, or switch to “New guardian”.');
        return;
      }
      this.findError.set(null);
      draft = { kind: 'existing', guardian: g, ...flags };
    } else {
      for (const k of ['full_name', 'phone', 'email'] as const)
        this.form.controls[k].markAsTouched();
      const customOk = this.custom.check();
      if (['full_name', 'phone', 'email'].some((k) => this.form.get(k)!.invalid) || !customOk)
        return;
      draft = {
        kind: 'new',
        fields: {
          full_name: v.full_name.trim(),
          phone: toE164(v.phone),
          alt_phone: toE164(v.alt_phone) || null,
          email: v.email.trim() || null,
          occupation: v.occupation.trim() || null,
          custom_fields: this.custom.value(),
        },
        ...flags,
      };
    }
    if (!this.data.save) {
      this.ref.close(draft);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.data.save(draft);
      this.ref.close(draft);
    } catch (e) {
      const p = applyCustomErrors(this.custom.group(), toProblem(e));
      if (p.errors?.length) {
        for (const fe of p.errors) {
          const c = this.form.get(fe.field.split('.').at(-1)!);
          if (c && this.mode() === 'new') c.setErrors({ server: fe.message });
          else this.error.set(fe.message);
        }
      } else {
        this.error.set(STUDENT_ERRORS[p.code] ?? p.detail ?? 'Could not save the guardian.');
      }
    } finally {
      this.saving.set(false);
    }
  }
}
