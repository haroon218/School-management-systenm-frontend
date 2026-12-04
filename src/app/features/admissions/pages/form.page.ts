import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  ToastService,
  UiButton,
  UiCard,
  UiCheckbox,
  UiDatePicker,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSwitch,
  todayIso,
} from '../../../shared/ui';
import { fromMinor, toMinor } from '../../../shared/utils/money';
import { AdmissionsNav } from '../components/admissions-nav';
import { AdmProblems } from '../components/problems';
import { AdmissionsApi } from '../data-access/admissions.api';
import {
  ADM_ERRORS,
  applyPath,
  FIELD_TYPE_LABEL,
  type FieldType,
  type FormField,
  type FormInput,
  formErrors,
  keyFor,
  type Named,
} from '../data-access/admissions.models';

interface Question extends FormField {
  /** Options as typed, one per line. */
  optionsText: string;
  /** Whether the key was typed by hand (otherwise it follows the label). */
  keyEdited: boolean;
}

/** `/admissions/form` — the branch's online application form: open/close, classes, fee and extra questions. */
@Component({
  selector: 'app-admission-form-page',
  imports: [
    FormsModule,
    RouterLink,
    AdmissionsNav,
    AdmProblems,
    UiButton,
    UiCard,
    UiCheckbox,
    UiDatePicker,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Admissions" description="The online application form families fill in.">
      @if (loaded()) {
        <button uiButton icon="check" [loading]="saving()" (click)="save()">Save form</button>
      }
    </ui-page-header>
    <app-admissions-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the form" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!loaded()) {
      <ui-card><ui-skeleton class="h-80 w-full" /></ui-card>
    } @else {
      <app-adm-problems [items]="tried() ? problems() : []" />
      <div class="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div class="flex flex-col gap-5">
          <ui-card>
            <ui-switch
              [checked]="isOpen()"
              (checkedChange)="isOpen.set($event)"
              [description]="
                isOpen()
                  ? 'Families can apply at the link on the right.'
                  : 'The form shows that admissions are closed.'
              "
              >Accept online applications</ui-switch
            >
            <div class="mt-5 grid gap-4 sm:grid-cols-2">
              <ui-form-field label="Academic year" for="af-year" required>
                <select
                  uiSelect
                  id="af-year"
                  [ngModel]="yearId() ?? ''"
                  (ngModelChange)="yearId.set($event || null)"
                >
                  <option value="">Select…</option>
                  @for (y of years(); track y.id) {
                    <option [value]="y.id">{{ y.name }}</option>
                  }
                </select>
              </ui-form-field>
              <ui-form-field
                label="Closes on"
                for="af-closes"
                hint="Optional: the form closes after this date."
              >
                <ui-date-picker
                  id="af-closes"
                  [min]="today"
                  [ngModel]="closesOn()"
                  (ngModelChange)="closesOn.set($event)"
                />
              </ui-form-field>
              <ui-form-field
                label="Application fee"
                for="af-fee"
                hint="Paid at the school; record it on the application."
              >
                <input
                  uiInput
                  id="af-fee"
                  inputmode="decimal"
                  [ngModel]="fee()"
                  (ngModelChange)="fee.set($event)"
                />
              </ui-form-field>
            </div>
            <fieldset class="mt-5">
              <legend class="mb-2 text-sm font-medium text-fg">Classes taking applications</legend>
              @if (!classes().length) {
                <p class="text-sm text-fg-muted">
                  No classes yet.
                  <a routerLink="/academics" class="text-primary-700 underline">Add classes</a>.
                </p>
              }
              <div class="flex flex-wrap gap-x-5 gap-y-2">
                @for (c of classes(); track c.id) {
                  <label class="flex items-center gap-2 text-sm text-fg" [for]="'af-c-' + c.id">
                    <input
                      type="checkbox"
                      uiCheckbox
                      [id]="'af-c-' + c.id"
                      [checked]="classIds().has(c.id)"
                      (change)="toggleClass(c.id)"
                    />
                    {{ c.name }}
                  </label>
                }
              </div>
            </fieldset>
            <ui-form-field
              label="Introduction"
              for="af-intro"
              class="mt-5"
              hint="Shown at the top of the form."
            >
              <textarea
                uiInput
                id="af-intro"
                rows="3"
                maxlength="4000"
                [ngModel]="intro()"
                (ngModelChange)="intro.set($event)"
              ></textarea>
            </ui-form-field>
          </ui-card>

          <ui-card>
            <div class="mb-1 flex items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-fg">Extra questions</h2>
              <button
                uiButton
                size="sm"
                variant="outline"
                icon="plus"
                [disabled]="questions().length >= 20"
                (click)="add()"
              >
                Add question
              </button>
            </div>
            <p class="mb-4 text-xs text-fg-muted">
              The form always asks for the child's name, date of birth, gender, class and the
              parent's contact details. Add up to 20 more questions.
            </p>
            @if (!questions().length) {
              <p
                class="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-fg-muted"
              >
                No extra questions.
              </p>
            }
            <ol class="flex flex-col gap-3">
              @for (q of questions(); track $index; let i = $index; let last = $last) {
                <li class="rounded-lg border border-border p-3">
                  <div class="grid gap-3 sm:grid-cols-[1fr_10rem]">
                    <ui-form-field [label]="'Question ' + (i + 1)" [for]="'af-q-' + i">
                      <input
                        uiInput
                        [id]="'af-q-' + i"
                        maxlength="200"
                        [ngModel]="q.label"
                        (ngModelChange)="setLabel(i, $event)"
                      />
                    </ui-form-field>
                    <ui-form-field label="Type" [for]="'af-t-' + i">
                      <select
                        uiSelect
                        [id]="'af-t-' + i"
                        [ngModel]="q.type"
                        (ngModelChange)="patch(i, { type: $event })"
                      >
                        @for (t of types; track t) {
                          <option [value]="t">{{ typeLabel[t] }}</option>
                        }
                      </select>
                    </ui-form-field>
                    @if (q.type === 'select') {
                      <ui-form-field
                        label="Options, one per line"
                        [for]="'af-o-' + i"
                        class="sm:col-span-2"
                      >
                        <textarea
                          uiInput
                          [id]="'af-o-' + i"
                          rows="3"
                          [ngModel]="q.optionsText"
                          (ngModelChange)="patch(i, { optionsText: $event })"
                        ></textarea>
                      </ui-form-field>
                    }
                  </div>
                  <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <label class="flex items-center gap-2 text-sm text-fg" [for]="'af-r-' + i">
                      <input
                        type="checkbox"
                        uiCheckbox
                        [id]="'af-r-' + i"
                        [checked]="q.required"
                        (change)="patch(i, { required: !q.required })"
                      />
                      Required
                    </label>
                    <label
                      class="flex items-center gap-1.5 text-xs text-fg-muted"
                      [for]="'af-k-' + i"
                    >
                      Key
                      <input
                        [id]="'af-k-' + i"
                        class="w-40 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-xs text-fg"
                        maxlength="40"
                        [ngModel]="q.key"
                        (ngModelChange)="patch(i, { key: $event, keyEdited: true })"
                      />
                    </label>
                    <span class="ml-auto flex gap-1">
                      <button
                        uiButton
                        size="icon"
                        variant="ghost"
                        icon="arrow-up"
                        [disabled]="i === 0"
                        [attr.aria-label]="'Move question ' + (i + 1) + ' up'"
                        (click)="move(i, -1)"
                      ></button>
                      <button
                        uiButton
                        size="icon"
                        variant="ghost"
                        icon="arrow-down"
                        [disabled]="last"
                        [attr.aria-label]="'Move question ' + (i + 1) + ' down'"
                        (click)="move(i, 1)"
                      ></button>
                      <button
                        uiButton
                        size="icon"
                        variant="ghost"
                        icon="trash"
                        [attr.aria-label]="'Remove question ' + (i + 1)"
                        (click)="remove(i)"
                      ></button>
                    </span>
                  </div>
                </li>
              }
            </ol>
          </ui-card>
        </div>

        <ui-card class="self-start">
          <h2 class="mb-1 text-sm font-semibold text-fg">Share the form</h2>
          <p class="mb-3 text-xs text-fg-muted">Put this link on your website or social pages.</p>
          <p class="rounded-md bg-surface-2 px-3 py-2 font-mono text-xs break-all text-fg">
            {{ link() }}
          </p>
          <div class="mt-3 flex gap-2">
            <button uiButton size="sm" variant="outline" icon="copy" (click)="copy()">
              Copy link
            </button>
            <a
              uiButton
              size="sm"
              variant="ghost"
              icon="eye"
              [href]="path()"
              target="_blank"
              rel="noopener"
              >Preview</a
            >
          </div>
          <p class="mt-4 flex items-start gap-2 text-xs text-fg-muted">
            <ui-icon name="info" [size]="14" class="mt-0.5 shrink-0" />
            Save before previewing: the link always shows the saved form.
          </p>
        </ui-card>
      </div>
    }
  `,
})
export class AdmissionFormPage {
  private readonly api = inject(AdmissionsApi);
  private readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);
  protected readonly today = todayIso();
  protected readonly typeLabel = FIELD_TYPE_LABEL;
  protected readonly types = Object.keys(FIELD_TYPE_LABEL) as FieldType[];
  protected readonly loaded = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly classes = signal<Named[]>([]);
  private readonly code = signal('');

  protected readonly isOpen = signal(false);
  protected readonly yearId = signal<string | null>(null);
  protected readonly closesOn = signal<string | null>(null);
  protected readonly fee = signal('0');
  protected readonly intro = signal('');
  protected readonly classIds = signal(new Set<string>());
  protected readonly questions = signal<Question[]>([]);
  private seq = 0;

  protected readonly years = computed(() =>
    this.ctx.yearsForBranch().filter((y) => y.status !== 'closed'),
  );
  protected readonly path = computed(() => applyPath(this.ctx.tenant()?.slug ?? '', this.code()));
  protected readonly link = computed(() => `${location.origin}${this.path()}`);

  private readonly input = computed<FormInput>(() => ({
    is_open: this.isOpen(),
    academic_year_id: this.yearId(),
    closes_on: this.closesOn(),
    application_fee_minor: toMinor(this.fee() || '0') ?? -1,
    intro: this.intro().trim(),
    class_ids: [...this.classIds()],
    fields: this.questions().map((q) => ({
      key: q.key,
      label: q.label.trim(),
      type: q.type,
      required: q.required,
      ...(q.type === 'select'
        ? {
            options: q.optionsText
              .split('\n')
              .map((o) => o.trim())
              .filter(Boolean),
          }
        : {}),
    })),
  }));
  protected readonly problems = computed(() => [
    ...(toMinor(this.fee() || '0') == null ? ['Enter the fee as an amount, e.g. 1500.'] : []),
    ...formErrors(this.input()),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    const branch = this.ctx.branchId();
    if (!branch) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.loaded.set(false);
    try {
      const [f, l] = await Promise.all([
        firstValueFrom(this.api.form(branch)),
        firstValueFrom(this.api.lookups(branch)),
      ]);
      if (mine !== this.seq) return;
      this.classes.set(l.classes);
      this.code.set(f.branch_code);
      this.isOpen.set(f.is_open);
      this.yearId.set(f.academic_year_id);
      this.closesOn.set(f.closes_on);
      this.fee.set(fromMinor(f.application_fee_minor));
      this.intro.set(f.intro);
      this.classIds.set(new Set(f.class_ids));
      this.questions.set(
        f.fields.map((q) => ({ ...q, optionsText: (q.options ?? []).join('\n'), keyEdited: true })),
      );
      this.tried.set(false);
      this.loaded.set(true);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected toggleClass(id: string): void {
    this.classIds.update((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  protected add(): void {
    this.questions.update((qs) => [
      ...qs,
      { key: '', label: '', type: 'text', required: false, optionsText: '', keyEdited: false },
    ]);
  }

  protected patch(i: number, p: Partial<Question>): void {
    this.serverError.set(null);
    this.questions.update((qs) => qs.map((q, j) => (j === i ? { ...q, ...p } : q)));
  }

  protected setLabel(i: number, label: string): void {
    const q = this.questions()[i];
    this.patch(i, q.keyEdited ? { label } : { label, key: keyFor(label) });
  }

  protected move(i: number, by: number): void {
    this.questions.update((qs) => {
      const n = [...qs];
      [n[i], n[i + by]] = [n[i + by], n[i]];
      return n;
    });
  }

  protected remove(i: number): void {
    this.questions.update((qs) => qs.filter((_, j) => j !== i));
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link());
      this.toast.success('Link copied');
    } catch {
      this.toast.error("Couldn't copy", this.link());
    }
  }

  protected async save(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.saveForm(this.ctx.branchId()!, this.input()));
      this.tried.set(false);
      this.questions.update((qs) => qs.map((q) => ({ ...q, keyEdited: true })));
      this.toast.success(this.isOpen() ? 'Form saved and open' : 'Form saved');
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        ADM_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
