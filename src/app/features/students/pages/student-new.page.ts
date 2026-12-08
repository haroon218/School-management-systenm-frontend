import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { applyCustomErrors, useCustomFields } from '../../../shared/custom-fields';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiStepper,
  formatDate,
  type Step,
} from '../../../shared/ui';
import { GuardianDrawer, type GuardianDrawerData } from '../components/guardian.drawer';
import {
  ProfileFields,
  applyProfileError,
  profileForm,
  profileValue,
} from '../components/profile-fields';
import { AdmissionStore } from '../data-access/admission.store';
import {
  RELATIONSHIP_LABEL,
  STUDENT_ERRORS,
  checkGuardians,
  guardianName,
  toCreateRequest,
  type GuardianDraft,
} from '../data-access/students.models';

/** /students/new — admission wizard: student → guardians → class → review. */
@Component({
  selector: 'app-student-new-page',
  imports: [
    ProfileFields,
    ReactiveFormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiStepper,
  ],
  providers: [AdmissionStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Admit a student"
      [description]="(ctx.branch()?.name ?? '') + ' · ' + (ctx.academicYear()?.name ?? '')"
      [breadcrumbs]="[{ label: 'Students', link: '/students' }, { label: 'New' }]"
    />
    <ui-stepper class="mb-5" [steps]="steps" [(active)]="step" navigable label="Admission steps" />

    @if (error(); as err) {
      <div
        role="alert"
        class="mb-4 flex gap-2 rounded-md bg-danger-soft px-4 py-3 text-sm text-danger"
      >
        <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ err }}
      </div>
    }

    <ui-card class="max-w-3xl">
      @switch (step()) {
        @case (0) {
          <h2 class="mb-4 text-base font-semibold text-fg">Student details</h2>
          <app-profile-fields [form]="profile" [admission]="true" [custom]="custom" />
        }
        @case (1) {
          <div class="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 class="text-base font-semibold text-fg">Parents & guardians</h2>
              <p class="text-sm text-fg-muted">
                Search by phone first so siblings share the same family record.
              </p>
            </div>
            <button uiButton variant="outline" icon="user-plus" (click)="addGuardian()">Add</button>
          </div>
          <ul class="flex flex-col gap-2">
            @for (g of guardians(); track $index; let i = $index) {
              <li
                class="flex flex-wrap items-center gap-3 rounded-lg border border-border px-4 py-3"
              >
                <div class="min-w-0 flex-1">
                  <p class="font-medium text-fg">
                    {{ name(g) }}
                    <span class="font-normal text-fg-muted">· {{ relLabel[g.relationship] }}</span>
                  </p>
                  <p class="text-sm text-fg-muted">
                    {{ g.kind === 'existing' ? g.guardian.phone : g.fields.phone }}
                    @if (g.kind === 'existing') {
                      · on file{{
                        g.guardian.student_count
                          ? ' with ' + g.guardian.student_count + ' child(ren)'
                          : ''
                      }}
                    } @else {
                      · new
                    }
                  </p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @if (g.is_primary_contact) {
                    <ui-badge tone="primary">Primary</ui-badge>
                  }
                  @if (g.is_fee_payer) {
                    <ui-badge tone="success">Pays fees</ui-badge>
                  }
                </div>
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="pencil"
                  [attr.aria-label]="'Edit ' + name(g)"
                  (click)="editGuardian(i)"
                ></button>
                <button
                  uiButton
                  variant="ghost"
                  size="icon"
                  icon="trash"
                  [attr.aria-label]="'Remove ' + name(g)"
                  (click)="removeGuardian(i)"
                ></button>
              </li>
            } @empty {
              <li
                class="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-fg-muted"
              >
                No guardians yet.
                <button
                  type="button"
                  class="font-medium text-primary-600 hover:underline"
                  (click)="addGuardian()"
                >
                  Add a parent or guardian
                </button>
              </li>
            }
          </ul>
        }
        @case (2) {
          <h2 class="mb-1 text-base font-semibold text-fg">
            Class for {{ ctx.academicYear()?.name }}
          </h2>
          <p class="mb-4 text-sm text-fg-muted">
            You can also enroll the student later from their profile.
          </p>
          @if (store.lookupsError()) {
            <p class="mb-4 text-sm text-warning">
              Couldn’t load classes. You can admit now and enroll later.
            </p>
          }
          <form [formGroup]="placement" class="flex flex-col gap-4">
            <ui-form-field label="Class" for="ad-class">
              <select uiSelect id="ad-class" formControlName="class_id">
                <option value="">Don’t enroll yet</option>
                @for (c of store.classes(); track c.id) {
                  <option [value]="c.id">{{ c.name }}</option>
                }
              </select>
            </ui-form-field>
            <div class="grid gap-4 sm:grid-cols-2">
              <ui-form-field label="Section" for="ad-section">
                <select uiSelect id="ad-section" formControlName="section_id">
                  <option value="">No section yet</option>
                  @for (s of sections(); track s.id) {
                    <option [value]="s.id">
                      Section {{ s.name }}{{ s.capacity ? ' · ' + s.capacity + ' seats' : '' }}
                    </option>
                  }
                </select>
              </ui-form-field>
              <ui-form-field label="Roll number" for="ad-roll" hint="Optional; needs a section.">
                <input uiInput id="ad-roll" formControlName="roll_no" />
              </ui-form-field>
            </div>
          </form>
        }
        @case (3) {
          @let p = review();
          <h2 class="mb-4 text-base font-semibold text-fg">Review</h2>
          <dl class="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
            <dt class="text-fg-muted">Student</dt>
            <dd class="font-medium text-fg">{{ p.first_name }} {{ p.last_name }}</dd>
            <dt class="text-fg-muted">Born</dt>
            <dd class="text-fg">{{ p.dob ? fmt(p.dob) : '—' }} · {{ p.gender }}</dd>
            <dt class="text-fg-muted">Admission no.</dt>
            <dd class="text-fg">{{ p.admission_no || 'Next number (automatic)' }}</dd>
            <dt class="text-fg-muted">Guardians</dt>
            <dd class="text-fg">
              @for (g of guardians(); track $index) {
                <p>
                  {{ name(g) }} ({{ relLabel[g.relationship] }}){{
                    g.is_primary_contact ? ' · primary' : ''
                  }}{{ g.is_fee_payer ? ' · pays fees' : '' }}
                </p>
              }
            </dd>
            <dt class="text-fg-muted">Class</dt>
            <dd class="text-fg">{{ placementLabel() }}</dd>
          </dl>
        }
      }

      <div class="mt-6 flex items-center justify-between gap-2 border-t border-border pt-4">
        <button uiButton variant="ghost" (click)="back()">
          {{ step() === 0 ? 'Cancel' : 'Back' }}
        </button>
        @if (step() < 3) {
          <button uiButton iconRight="arrow-right" (click)="nextStep()">Continue</button>
        } @else {
          <button uiButton icon="check" [loading]="saving()" (click)="submit()">
            Admit student
          </button>
        }
      </div>
    </ui-card>
  `,
})
export class StudentNewPage {
  protected readonly store = inject(AdmissionStore);
  protected readonly ctx = inject(TenantContext);
  private readonly drawers = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly steps: Step[] = [
    { label: 'Student', description: 'Name, birth, details' },
    { label: 'Guardians', description: 'Parents & contacts' },
    { label: 'Class', description: 'Enrollment' },
    { label: 'Review', description: 'Confirm & admit' },
  ];
  protected readonly relLabel = RELATIONSHIP_LABEL;
  protected readonly name = guardianName;
  protected readonly fmt = formatDate;

  protected readonly step = signal(0);
  protected readonly guardians = signal<GuardianDraft[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly profile = profileForm(this.fb);
  protected readonly custom = useCustomFields('student');
  protected readonly placement = this.fb.group({
    class_id: [''],
    section_id: [''],
    roll_no: ['', Validators.maxLength(20)],
  });
  private readonly placementValue = toSignal(this.placement.valueChanges, {
    initialValue: this.placement.getRawValue(),
  });
  protected readonly sections = computed(() =>
    this.store.sections().filter((s) => s.class_id === this.placementValue().class_id),
  );
  protected readonly review = signal(profileValue(this.profile));

  constructor() {
    this.placement.controls.class_id.valueChanges.subscribe(() =>
      this.placement.patchValue({ section_id: '', roll_no: '' }, { emitEvent: true }),
    );
  }

  protected placementLabel(): string {
    const v = this.placement.getRawValue();
    const c = this.store.classes().find((x) => x.id === v.class_id);
    if (!c) return 'Not enrolled yet';
    const s = this.store.sections().find((x) => x.id === v.section_id);
    return `${c.name}${s ? ', section ' + s.name : ''}${v.roll_no ? ', roll ' + v.roll_no : ''} · ${this.ctx.academicYear()?.name ?? ''}`;
  }

  /** Validates the current step; returns false (and shows why) if the user can't move on. */
  private validStep(i: number): boolean {
    this.error.set(null);
    if (i === 0) {
      this.profile.markAllAsTouched();
      const customOk = this.custom.check();
      return this.profile.valid && customOk;
    }
    if (i === 1) {
      const problem = checkGuardians(this.guardians());
      this.error.set(problem);
      return !problem;
    }
    if (i === 2) {
      const v = this.placement.getRawValue();
      if (v.roll_no.trim() && !v.section_id) {
        this.error.set('A roll number needs a section.');
        return false;
      }
    }
    return true;
  }

  protected nextStep(): void {
    if (!this.validStep(this.step())) return;
    if (this.step() === 2) this.review.set(profileValue(this.profile));
    this.step.update((s) => s + 1);
  }

  protected back(): void {
    this.error.set(null);
    if (this.step() === 0) void this.router.navigate(['/students']);
    else this.step.update((s) => s - 1);
  }

  private openGuardian(index: number | null): void {
    const list = this.guardians();
    const current = index === null ? null : list[index];
    const data: GuardianDrawerData = {
      exclude: list.flatMap((g, i) =>
        g.kind === 'existing' && i !== index ? [g.guardian.id] : [],
      ),
      first: list.length === 0 || (index === 0 && list.length === 1),
    };
    if (current) {
      // Editing: only the relationship flags change; the person stays as picked/typed.
      data.link = {
        guardian_id: current.kind === 'existing' ? current.guardian.id : '',
        full_name: guardianName(current),
        phone: current.kind === 'existing' ? current.guardian.phone : current.fields.phone,
        email:
          current.kind === 'existing' ? current.guardian.email : (current.fields.email ?? null),
        user_id: null,
        ...flagsOf(current),
      };
    }
    this.drawers
      .open<GuardianDraft, GuardianDrawerData, GuardianDrawer>(GuardianDrawer, data)
      .closed.subscribe((draft) => {
        if (!draft) return;
        let rows = [...this.guardians()];
        const keep = index ?? rows.length;
        rows[keep] = current ? ({ ...current, ...flagsOf(draft) } as GuardianDraft) : draft;
        if (draft.is_primary_contact) {
          rows = rows.map((g, i) => (i === keep ? g : { ...g, is_primary_contact: false }));
        }
        this.guardians.set(rows);
        this.error.set(null);
      });
  }

  protected addGuardian(): void {
    this.openGuardian(null);
  }

  protected editGuardian(i: number): void {
    this.openGuardian(i);
  }

  protected removeGuardian(i: number): void {
    const rows = this.guardians().filter((_, j) => j !== i);
    if (rows.length && !rows.some((g) => g.is_primary_contact))
      rows[0] = { ...rows[0], is_primary_contact: true };
    this.guardians.set(rows);
  }

  protected async submit(): Promise<void> {
    if (![0, 1, 2].every((i) => this.validStep(i))) return;
    const branch = this.ctx.branchId();
    if (!branch) return;
    const v = this.placement.getRawValue();
    const req = toCreateRequest(
      branch,
      profileValue(this.profile),
      this.guardians(),
      v.class_id && this.ctx.academicYearId()
        ? { academic_year_id: this.ctx.academicYearId()!, ...v }
        : null,
    );
    req.custom_fields = this.custom.value();
    this.saving.set(true);
    this.error.set(null);
    try {
      const s = await this.store.admit(req);
      this.toast.success(`${s.full_name} admitted`, `Admission no. ${s.admission_no}`);
      void this.router.navigate(['/students', s.id]);
    } catch (e) {
      const p = applyCustomErrors(this.custom.group(), toProblem(e));
      const banner = applyProfileError(this.profile, p);
      if (this.custom.group().invalid && !p.errors?.length) {
        this.step.set(0);
        this.error.set('Check the highlighted details.');
      } else if (
        p.code === 'admission_no_taken' ||
        (p.errors?.length && !banner && this.profile.invalid)
      ) {
        this.step.set(0);
        this.error.set(p.detail ?? 'Check the student details.');
      } else if (['section_full', 'roll_no_taken'].includes(p.code)) {
        this.step.set(2);
        this.error.set(STUDENT_ERRORS[p.code]);
      } else {
        this.error.set(
          banner ?? STUDENT_ERRORS[p.code] ?? p.detail ?? 'Could not admit the student.',
        );
      }
    } finally {
      this.saving.set(false);
    }
  }
}

function flagsOf(g: GuardianDraft) {
  return {
    relationship: g.relationship,
    is_primary_contact: g.is_primary_contact,
    is_fee_payer: g.is_fee_payer,
    can_pickup: g.can_pickup,
    lives_with: g.lives_with,
  };
}
