import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import {
  DialogService,
  ToastService,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiSpinner,
  UiSwitch,
} from '../../../shared/ui';
import { CertFrame } from '../components/cert-frame';
import { DocumentsNav } from '../components/documents-nav';
import { DocumentsApi } from '../data-access/documents.api';
import {
  customFields,
  DOC_ERRORS,
  type DocType,
  emptyTemplate,
  fieldLabel,
  type TemplateInput,
  templateErrors,
  TYPE_LABEL,
  type Variable,
  VARIABLES,
} from '../data-access/documents.models';

const GROUPS: { label: string; prefix: string }[] = [
  { label: 'Student', prefix: 'student.' },
  { label: 'Class & family', prefix: 'class.|section.|year.|guardian.' },
  { label: 'School & certificate', prefix: 'school.|branch.|certificate.' },
];

/** `/documents/templates/:id` (or `new`) — the certificate designer with a live preview. */
@Component({
  selector: 'app-template-page',
  imports: [
    FormsModule,
    CertFrame,
    DocumentsNav,
    RouterLink,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSpinner,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="isNew() ? 'New template' : m().name || 'Template'"
      description="Write the certificate in plain text; click a placeholder to insert it where the cursor is."
    >
      @if (!isNew()) {
        <button uiButton variant="ghost" icon="trash" [loading]="deleting()" (click)="remove()">
          Delete
        </button>
      }
      <a uiButton variant="outline" routerLink="/documents/templates">Cancel</a>
      <button uiButton [loading]="saving()" [disabled]="!ready()" (click)="save()">
        Save template
      </button>
    </ui-page-header>
    <app-documents-nav />

    @if (loadError(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the template" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!ready()) {
      <div class="grid gap-5 xl:grid-cols-2">
        <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
        <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
      </div>
    } @else {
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
      <div class="grid items-start gap-5 xl:grid-cols-2">
        <ui-card>
          <form class="flex flex-col gap-4" novalidate (submit)="$event.preventDefault(); save()">
            <div class="grid gap-4 sm:grid-cols-2">
              <ui-form-field label="Template name" for="tp-name" required>
                <input
                  uiInput
                  id="tp-name"
                  name="name"
                  maxlength="120"
                  [ngModel]="m().name"
                  (ngModelChange)="set('name', $event)"
                />
              </ui-form-field>
              <ui-form-field label="Kind" for="tp-type">
                <select
                  uiSelect
                  id="tp-type"
                  name="type"
                  [ngModel]="m().type"
                  (ngModelChange)="set('type', $event)"
                >
                  @for (t of types; track t) {
                    <option [value]="t">{{ typeLabel[t] }}</option>
                  }
                </select>
              </ui-form-field>
            </div>
            <ui-form-field
              label="Heading"
              for="tp-title"
              required
              hint="Printed large above the text."
            >
              <input
                uiInput
                id="tp-title"
                name="title"
                maxlength="200"
                [ngModel]="m().title"
                (ngModelChange)="set('title', $event)"
              />
            </ui-form-field>
            <ui-form-field
              label="Certificate text"
              for="tp-body"
              required
              hint="Leave a blank line between paragraphs."
            >
              <textarea
                #body
                uiInput
                id="tp-body"
                name="body"
                rows="10"
                maxlength="10000"
                class="font-mono text-[13px] leading-relaxed"
                [ngModel]="m().body"
                (ngModelChange)="set('body', $event)"
              ></textarea>
            </ui-form-field>

            <section aria-labelledby="tp-vars" class="rounded-md border border-border p-3">
              <h3
                id="tp-vars"
                class="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase"
              >
                Insert placeholder
              </h3>
              @for (g of groups; track g.label) {
                <p class="mt-2 mb-1 text-xs text-fg-muted">{{ g.label }}</p>
                <div class="flex flex-wrap gap-1.5">
                  @for (v of inGroup(g.prefix); track v.key) {
                    <button
                      type="button"
                      class="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-xs text-fg hover:border-primary-600 hover:text-primary-600"
                      [title]="hint(v)"
                      (click)="insert(v.key)"
                    >
                      {{ v.label }}
                    </button>
                  }
                </div>
              }
              <div class="mt-3 flex items-end gap-2">
                <ui-form-field
                  label="Custom field"
                  for="tp-custom"
                  class="flex-1"
                  hint="Filled in when issuing, e.g. reason or purpose."
                >
                  <input
                    uiInput
                    id="tp-custom"
                    name="custom"
                    maxlength="40"
                    placeholder="purpose"
                    [ngModel]="customName()"
                    (ngModelChange)="customName.set($event)"
                  />
                </ui-form-field>
                <button
                  uiButton
                  variant="outline"
                  type="button"
                  class="mb-5"
                  (click)="insertCustom()"
                >
                  Insert
                </button>
              </div>
              @if (fields().length) {
                <p class="mt-1 text-xs text-fg-muted">Asks the issuer for: {{ fieldsText() }}.</p>
              }
            </section>

            <div class="grid gap-4 sm:grid-cols-3">
              <ui-form-field label="Signed by" for="tp-sign">
                <input
                  uiInput
                  id="tp-sign"
                  name="signatory"
                  maxlength="80"
                  [ngModel]="m().signatory"
                  (ngModelChange)="set('signatory', $event)"
                />
              </ui-form-field>
              <ui-form-field label="Paper" for="tp-size">
                <select
                  uiSelect
                  id="tp-size"
                  name="page_size"
                  [ngModel]="m().page_size"
                  (ngModelChange)="set('page_size', $event)"
                >
                  <option value="A4">A4</option>
                  <option value="A5">A5</option>
                  <option value="Letter">Letter</option>
                </select>
              </ui-form-field>
              <ui-form-field label="Orientation" for="tp-orient">
                <select
                  uiSelect
                  id="tp-orient"
                  name="orientation"
                  [ngModel]="m().orientation"
                  (ngModelChange)="set('orientation', $event)"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </ui-form-field>
            </div>
            <ui-switch
              [checked]="m().is_active"
              (checkedChange)="set('is_active', $event)"
              description="Switched-off templates can't be issued; issued certificates are kept."
              >Available for issuing</ui-switch
            >
            <button type="submit" class="hidden" tabindex="-1" aria-hidden="true"></button>
          </form>
        </ui-card>

        <section aria-labelledby="tp-preview" class="xl:sticky xl:top-4">
          <div class="mb-2 flex items-center gap-2">
            <h2 id="tp-preview" class="text-sm font-semibold text-fg">Preview</h2>
            <span class="text-xs text-fg-muted">sample values</span>
            @if (previewing()) {
              <ui-spinner class="ml-auto" [size]="14" />
            }
          </div>
          @if (previewError(); as pe) {
            <ui-card
              ><p class="text-sm text-fg-muted">{{ pe }}</p></ui-card
            >
          } @else if (previewHtml(); as html) {
            <app-cert-frame
              [html]="html"
              [pageSize]="m().page_size"
              [orientation]="m().orientation"
            />
          } @else {
            <ui-card><ui-skeleton class="h-96 w-full" /></ui-card>
          }
        </section>
      </div>
    }
  `,
})
export class TemplatePage {
  readonly id = input.required<string>();
  private readonly api = inject(DocumentsApi);
  private readonly ctx = inject(TenantContext);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(DialogService);
  private readonly router = inject(Router);
  private readonly bodyEl = viewChild<ElementRef<HTMLTextAreaElement>>('body');
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly types = Object.keys(TYPE_LABEL) as DocType[];
  protected readonly groups = GROUPS;
  protected readonly isNew = computed(() => this.id() === 'new');
  protected readonly m = signal<TemplateInput>(emptyTemplate());
  protected readonly ready = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly vars = signal<Variable[]>(VARIABLES);
  protected readonly customName = signal('');
  protected readonly tried = signal(false);
  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);
  private readonly serverError = signal<string | null>(null);
  protected readonly previewHtml = signal<string | null>(null);
  protected readonly previewError = signal<string | null>(null);
  protected readonly previewing = signal(false);
  private timer?: ReturnType<typeof setTimeout>;
  private previewSeq = 0;

  protected readonly fields = computed(() => customFields(this.m().title, this.m().body));
  protected readonly fieldsText = computed(() =>
    this.fields()
      .map((f) => fieldLabel(f).toLowerCase())
      .join(', '),
  );
  protected readonly problems = computed(() => [
    ...templateErrors(this.m()),
    ...(this.serverError() ? [this.serverError()!] : []),
  ]);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
    // Live preview: re-render 400 ms after the last change while the template is valid.
    effect(() => {
      const m = this.m();
      const branch = this.ctx.branchId();
      if (!this.ready() || !branch) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => untracked(() => void this.preview(m, branch)), 400);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    firstValueFrom(this.api.variables())
      .then((v) => this.vars.set(v))
      .catch(() => undefined);
  }

  protected hint(v: Variable): string {
    return `{{${v.key}}} — e.g. ${v.sample}`;
  }

  protected inGroup(prefix: string): Variable[] {
    const ps = prefix.split('|');
    return this.vars().filter((v) => ps.some((p) => v.key.startsWith(p)));
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    this.ready.set(false);
    if (this.isNew()) {
      this.m.set({
        ...emptyTemplate(),
        name: 'New certificate',
        title: 'Certificate',
        body: 'This is to certify that {{student.name}}, {{student.son_daughter}} of {{guardian.name}}, is a student of {{class.name}} at {{school.name}}.',
      });
      this.ready.set(true);
      return;
    }
    try {
      const t = await firstValueFrom(this.api.template(this.id()));
      this.m.set({
        type: t.type,
        name: t.name,
        title: t.title,
        body: t.body,
        signatory: t.signatory,
        page_size: t.page_size,
        orientation: t.orientation,
        is_active: t.is_active,
      });
      this.ready.set(true);
    } catch (e) {
      this.loadError.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected set<K extends keyof TemplateInput>(k: K, v: TemplateInput[K]): void {
    this.m.update((m) => ({ ...m, [k]: v }));
    this.serverError.set(null);
  }

  protected insert(key: string): void {
    const el = this.bodyEl()?.nativeElement;
    const token = `{{${key}}}`;
    const body = this.m().body;
    const start = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? body.length;
    this.set('body', body.slice(0, start) + token + body.slice(end));
    if (el) {
      queueMicrotask(() => {
        el.focus();
        el.setSelectionRange(start + token.length, start + token.length);
      });
    }
  }

  protected insertCustom(): void {
    const name = this.customName()
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^[^a-z]+/, '')
      .slice(0, 40);
    if (!name) {
      this.toast.error('Name the field', 'Use letters, e.g. purpose or leaving_date.');
      return;
    }
    this.insert(`custom.${name}`);
    this.customName.set('');
  }

  private async preview(m: TemplateInput, branch: string): Promise<void> {
    if (templateErrors(m).length) {
      this.previewError.set('Fix the problems in the template to see the preview.');
      return;
    }
    const mine = ++this.previewSeq;
    this.previewing.set(true);
    try {
      const html = await firstValueFrom(this.api.preview({ template: m, branch_id: branch }));
      if (mine !== this.previewSeq) return;
      this.previewHtml.set(html);
      this.previewError.set(null);
    } catch (e) {
      if (mine === this.previewSeq) {
        const p = toProblem(e);
        this.previewError.set(p.errors?.[0]?.message ?? p.detail ?? "Couldn't render the preview.");
      }
    } finally {
      if (mine === this.previewSeq) this.previewing.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.tried.set(true);
    this.serverError.set(null);
    if (this.problems().length) return;
    this.saving.set(true);
    try {
      const t = await firstValueFrom(
        this.api.saveTemplate(this.isNew() ? null : this.id(), this.m()),
      );
      this.toast.success(`Template “${t.name}” saved`);
      void this.router.navigate(['/documents/templates']);
    } catch (e) {
      const p = toProblem(e);
      this.serverError.set(
        DOC_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail ?? 'Something went wrong.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Delete this template?',
      message:
        'Certificates already issued from it stay in the register and can still be printed and verified.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.deleteTemplate(this.id()));
      this.toast.success('Template deleted');
      void this.router.navigate(['/documents/templates']);
    } catch (e) {
      this.toast.error("Couldn't delete", toProblem(e).detail);
    } finally {
      this.deleting.set(false);
    }
  }
}
