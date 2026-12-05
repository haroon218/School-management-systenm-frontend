import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { DESIGN, DocumentsNav, ISSUE } from '../components/documents-nav';
import { IssueDrawer, type IssueDrawerData } from '../components/issue.drawer';
import { DocumentsApi } from '../data-access/documents.api';
import {
  type DocTemplate,
  fieldLabel,
  type Issued,
  TYPE_LABEL,
  TYPE_TONE,
} from '../data-access/documents.models';

/** `/documents/templates` — certificate designs; designers edit them, issuers start from one. */
@Component({
  selector: 'app-templates-page',
  imports: [
    DocumentsNav,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Certificates" [description]="headerText">
      <button
        *hasPermission="design"
        uiButton
        variant="outline"
        icon="sparkles"
        [loading]="installing()"
        (click)="installStarters()"
      >
        Add starter templates
      </button>
      <a *hasPermission="design" uiButton icon="plus" routerLink="/documents/templates/new"
        >New template</a
      >
    </ui-page-header>
    <app-documents-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load templates" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!items()) {
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        @for (i of [1, 2, 3]; track i) {
          <ui-card><ui-skeleton class="h-36 w-full" /></ui-card>
        }
      </div>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="award"
          title="No templates yet"
          description="Start from ready-made bonafide, character and school-leaving certificates, or design your own."
        >
          <button
            *hasPermission="design"
            uiButton
            [loading]="installing()"
            (click)="installStarters()"
          >
            Add starter templates
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Templates">
        @for (t of items(); track t.id) {
          <li>
            <ui-card class="flex h-full flex-col">
              <div class="mb-2 flex items-start justify-between gap-2">
                <h2 class="text-sm font-semibold text-fg">{{ t.name }}</h2>
                <div class="flex shrink-0 gap-1">
                  @if (!t.is_active) {
                    <ui-badge tone="neutral">Off</ui-badge>
                  }
                  <ui-badge [tone]="tone[t.type]">{{ typeLabel[t.type] }}</ui-badge>
                </div>
              </div>
              <p class="line-clamp-3 flex-1 text-xs text-fg-muted">{{ t.body }}</p>
              <p class="mt-3 text-xs text-fg-subtle">
                {{ t.page_size }} {{ t.orientation }}
                @if (t.custom_fields.length) {
                  · asks for {{ fields(t) }}
                }
              </p>
              <div class="mt-3 flex gap-2 border-t border-border pt-3">
                @if (t.is_active) {
                  <button *hasPermission="issue" uiButton size="sm" (click)="issueFrom(t)">
                    Issue
                  </button>
                }
                <a
                  *hasPermission="design"
                  uiButton
                  variant="outline"
                  size="sm"
                  [routerLink]="['/documents/templates', t.id]"
                  [attr.aria-label]="'Edit ' + t.name"
                  >Edit</a
                >
              </div>
            </ui-card>
          </li>
        }
      </ul>
    }
  `,
})
export class TemplatesPage {
  private readonly api = inject(DocumentsApi);
  private readonly auth = inject(AuthService);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly design = DESIGN;
  protected readonly issue = ISSUE;
  protected readonly headerText =
    'Templates are plain text with placeholders like {{student.name}}, filled in for each student.';
  protected readonly typeLabel: Record<string, string> = TYPE_LABEL;
  protected readonly tone: Record<string, (typeof TYPE_TONE)['custom']> = TYPE_TONE;
  protected readonly items = signal<DocTemplate[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly installing = signal(false);

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  protected fields(t: DocTemplate): string {
    return t.custom_fields.map((f) => fieldLabel(f).toLowerCase()).join(', ');
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.templates(this.auth.canAny(DESIGN))));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async installStarters(): Promise<void> {
    this.installing.set(true);
    try {
      this.items.set(await firstValueFrom(this.api.installStarters()));
      this.toast.success('Starter templates added');
    } catch (e) {
      this.toast.error("Couldn't add the templates", toProblem(e).detail);
    } finally {
      this.installing.set(false);
    }
  }

  protected async issueFrom(t: DocTemplate): Promise<void> {
    const templates = (this.items() ?? []).filter((x) => x.is_active);
    const ref = this.drawer.open<Issued[], IssueDrawerData, IssueDrawer>(
      IssueDrawer,
      { branchId: this.ctx.branchId()!, templates, templateId: t.id },
      '40rem',
    );
    const issued = await firstValueFrom(ref.closed);
    if (!issued?.length) return;
    this.toast.success(
      issued.length === 1
        ? `Certificate ${issued[0].serial_no} issued`
        : `${issued.length} certificates issued`,
    );
    void this.router.navigate(
      issued.length === 1 ? ['/documents/issued', issued[0].id] : ['/documents/issued'],
    );
  }
}
