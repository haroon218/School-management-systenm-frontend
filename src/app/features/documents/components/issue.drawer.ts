import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  UiButton,
  UiDatePicker,
  UiDrawerShell,
  UiFormField,
  UiIcon,
  UiInput,
  UiSelect,
  UiSpinner,
  todayIso,
} from '../../../shared/ui';
import { DocumentsApi } from '../data-access/documents.api';
import {
  customErrors,
  DOC_ERRORS,
  type DocTemplate,
  fieldLabel,
  type Issued,
  type StudentPick,
} from '../data-access/documents.models';
import { CertFrame } from './cert-frame';
import { problemMessage } from '../../../core/http/problem';

export interface IssueDrawerData {
  branchId: string;
  templates: DocTemplate[];
  templateId?: string;
}

/** Issue a certificate to one or more students; closes with the issued certificates. */
@Component({
  selector: 'app-issue-drawer',
  imports: [
    FormsModule,
    CertFrame,
    UiButton,
    UiDatePicker,
    UiDrawerShell,
    UiFormField,
    UiIcon,
    UiInput,
    UiSelect,
    UiSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell
      title="Issue certificates"
      description="Each student gets their own serial number and a QR code anyone can verify."
    >
      @if (tried() && problems().length) {
        <ul
          role="alert"
          class="mb-4 space-y-1 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
        >
          @for (e of problems(); track e) {
            <li class="flex gap-2">
              <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />{{ e }}
            </li>
          }
        </ul>
      }
      <div class="flex flex-col gap-5">
        <ui-form-field label="Certificate" for="is-tpl" required>
          <select
            uiSelect
            id="is-tpl"
            name="template"
            [ngModel]="templateId()"
            (ngModelChange)="pickTemplate($event)"
          >
            @for (t of data.templates; track t.id) {
              <option [value]="t.id">{{ t.name }}</option>
            }
          </select>
        </ui-form-field>

        <section aria-labelledby="is-students">
          <h3 id="is-students" class="mb-2 text-sm font-medium text-fg">
            Students <span class="text-fg-muted">({{ chosen().length }} picked)</span>
          </h3>
          @if (chosen().length) {
            <ul class="mb-3 flex flex-wrap gap-1.5" aria-label="Picked students">
              @for (s of chosen(); track s.id) {
                <li
                  class="inline-flex items-center gap-1 rounded-full bg-primary-50 py-0.5 pr-1 pl-2.5 text-xs text-primary-700"
                >
                  {{ s.full_name }}
                  <button
                    type="button"
                    class="rounded-full p-0.5 hover:bg-primary-100"
                    [attr.aria-label]="'Remove ' + s.full_name"
                    (click)="remove(s.id)"
                  >
                    <ui-icon name="x" [size]="12" />
                  </button>
                </li>
              }
            </ul>
          }
          <input
            uiInput
            type="search"
            aria-label="Find students"
            placeholder="Search name, admission number or class (e.g. Class 6)"
            [ngModel]="q()"
            (ngModelChange)="search($event)"
          />
          <div class="mt-2 max-h-56 overflow-y-auto rounded-md border border-border">
            @if (loading()) {
              <div class="flex justify-center py-6"><ui-spinner /></div>
            } @else if (searchError()) {
              <p class="px-3 py-4 text-sm text-danger">{{ searchError() }}</p>
            } @else if (!results().length) {
              <p class="px-3 py-4 text-sm text-fg-muted">No students match.</p>
            } @else {
              <div class="flex items-center justify-between border-b border-border px-3 py-1.5">
                <span class="text-xs text-fg-muted">{{ results().length }} found</span>
                <button uiButton variant="link" size="sm" type="button" (click)="addAll()">
                  Add all
                </button>
              </div>
              <ul>
                @for (s of results(); track s.id) {
                  <li
                    class="flex items-center gap-3 border-b border-border px-3 py-2 last:border-0"
                  >
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm text-fg">{{ s.full_name }}</span>
                      <span class="block text-xs text-fg-muted"
                        >{{ s.admission_no }} · {{ s.class_name }}
                        {{ s.section_name ? '· ' + s.section_name : '' }}</span
                      >
                    </span>
                    @if (isChosen(s.id)) {
                      <span class="text-xs text-success">Added</span>
                    } @else {
                      <button
                        uiButton
                        variant="outline"
                        size="sm"
                        type="button"
                        [attr.aria-label]="'Add ' + s.full_name"
                        (click)="add(s)"
                      >
                        Add
                      </button>
                    }
                  </li>
                }
              </ul>
            }
          </div>
        </section>

        @if (fields().length) {
          <fieldset class="flex flex-col gap-4">
            <legend class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">
              Details for this certificate
            </legend>
            @for (f of fields(); track f) {
              <ui-form-field [label]="label(f)" [for]="'is-f-' + f" required>
                <input
                  uiInput
                  [id]="'is-f-' + f"
                  [name]="f"
                  maxlength="500"
                  [ngModel]="custom()[f] ?? ''"
                  (ngModelChange)="setCustom(f, $event)"
                />
              </ui-form-field>
            }
          </fieldset>
        }

        <ui-form-field label="Issue date" for="is-date" hint="Printed on the certificate.">
          <ui-date-picker
            id="is-date"
            name="issue_date"
            [ngModel]="date()"
            (ngModelChange)="date.set($event ?? today)"
          />
        </ui-form-field>

        <section aria-label="Preview">
          <div class="mb-2 flex items-center justify-between">
            <h3 class="text-sm font-medium text-fg">Preview</h3>
            <button
              uiButton
              variant="ghost"
              size="sm"
              type="button"
              icon="eye"
              [loading]="previewing()"
              (click)="preview()"
            >
              {{ previewHtml() ? 'Refresh' : 'Show preview' }}
            </button>
          </div>
          @if (previewHtml(); as html) {
            <app-cert-frame
              [html]="html"
              [pageSize]="template()?.page_size ?? 'A4'"
              [orientation]="template()?.orientation ?? 'portrait'"
            />
          } @else {
            <p class="text-xs text-fg-muted">
              Shows the first picked student (or sample values) with the details above.
            </p>
          }
        </section>
      </div>
      <div drawer-footer>
        <button uiButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button uiButton type="button" [loading]="saving()" (click)="submit()">
          {{
            chosen().length > 1 ? 'Issue ' + chosen().length + ' certificates' : 'Issue certificate'
          }}
        </button>
      </div>
    </ui-drawer-shell>
  `,
})
export class IssueDrawer {
  protected readonly data = inject<IssueDrawerData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Issued[]>>(DialogRef);
  private readonly api = inject(DocumentsApi);
  protected readonly today = todayIso();
  protected readonly label = fieldLabel;

  protected readonly templateId = signal(this.data.templateId ?? this.data.templates[0]?.id ?? '');
  protected readonly template = computed(() =>
    this.data.templates.find((t) => t.id === this.templateId()),
  );
  protected readonly fields = computed(() => this.template()?.custom_fields ?? []);
  protected readonly custom = signal<Record<string, string>>({});
  protected readonly date = signal(this.today);
  protected readonly q = signal('');
  protected readonly results = signal<StudentPick[]>([]);
  protected readonly loading = signal(true);
  protected readonly searchError = signal<string | null>(null);
  protected readonly chosen = signal<StudentPick[]>([]);
  protected readonly previewHtml = signal<string | null>(null);
  protected readonly previewing = signal(false);
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  private readonly serverError = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  protected readonly problems = computed(() => [
    ...(this.template() ? [] : ['Pick a certificate.']),
    ...(this.chosen().length ? [] : ['Pick at least one student.']),
    ...(this.chosen().length > 200 ? ['Issue at most 200 certificates at a time.'] : []),
    ...customErrors(this.fields(), this.custom()),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  constructor() {
    void this.load('');
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected pickTemplate(id: string): void {
    this.templateId.set(id);
    this.previewHtml.set(null);
    this.serverError.set(null);
  }

  protected setCustom(k: string, v: string): void {
    this.custom.update((c) => ({ ...c, [k]: v }));
    this.serverError.set(null);
  }

  protected search(q: string): void {
    this.q.set(q);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(q), 250);
  }

  private async load(q: string): Promise<void> {
    const mine = ++this.seq;
    this.loading.set(true);
    this.searchError.set(null);
    try {
      const r = await firstValueFrom(this.api.students(this.data.branchId, q));
      if (mine === this.seq) this.results.set(r);
    } catch (e) {
      if (mine === this.seq) {
        const p = toProblem(e);
        this.searchError.set(
          p.status === 403 ? "You can't list students." : (p.detail ?? "Couldn't load students."),
        );
      }
    } finally {
      if (mine === this.seq) this.loading.set(false);
    }
  }

  protected isChosen(id: string): boolean {
    return this.chosen().some((s) => s.id === id);
  }

  protected add(s: StudentPick): void {
    if (!this.isChosen(s.id)) this.chosen.update((c) => [...c, s]);
    this.serverError.set(null);
  }

  protected addAll(): void {
    for (const s of this.results()) this.add(s);
  }

  protected remove(id: string): void {
    this.chosen.update((c) => c.filter((s) => s.id !== id));
  }

  protected async preview(): Promise<void> {
    const t = this.template();
    if (!t) return;
    this.previewing.set(true);
    try {
      this.previewHtml.set(
        await firstValueFrom(
          this.api.preview({
            template_id: t.id,
            branch_id: this.data.branchId,
            student_id: this.chosen()[0]?.id ?? null,
            custom: this.custom(),
          }),
        ),
      );
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(p.detail ?? "Couldn't render the preview.");
      this.tried.set(true);
    } finally {
      this.previewing.set(false);
    }
  }

  protected async submit(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      const custom: Record<string, string> = {};
      for (const f of this.fields()) custom[f] = this.custom()[f].trim();
      this.ref.close(
        await firstValueFrom(
          this.api.issue({
            template_id: this.templateId(),
            branch_id: this.data.branchId,
            student_ids: this.chosen().map((s) => s.id),
            custom,
            issue_date: this.date(),
          }),
        ),
      );
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        problemMessage(p, { codes: DOC_ERRORS, fallback: 'Something went wrong.' }),
      );
    } finally {
      this.saving.set(false);
    }
  }
}
