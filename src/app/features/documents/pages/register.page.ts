import { DatePipe } from '@angular/common';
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
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DrawerService,
  type TabItem,
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiSkeleton,
  UiTabs,
} from '../../../shared/ui';
import { DESIGN, DocumentsNav, ISSUE } from '../components/documents-nav';
import { IssueDrawer, type IssueDrawerData } from '../components/issue.drawer';
import { DocumentsApi } from '../data-access/documents.api';
import {
  DOC_ERRORS,
  type DocType,
  type Issued,
  printHtml,
  TYPE_LABEL,
  TYPE_TONE,
} from '../data-access/documents.models';
import { saveBlob } from '../data-access/save-blob';

/** `/documents/issued` — every certificate issued in the branch, with search and revoked filter. */
@Component({
  selector: 'app-register-page',
  imports: [
    DatePipe,
    DocumentsNav,
    HasPermissionDirective,
    RouterLink,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Certificates"
      description="Bonafide, character and leaving certificates with serial numbers and QR verification."
    >
      <button
        *hasPermission="issue"
        uiButton
        icon="plus"
        [loading]="opening()"
        (click)="openIssue()"
      >
        Issue certificates
      </button>
    </ui-page-header>
    <app-documents-nav />

    @if (justIssued().length; as n) {
      <ui-card class="mb-4">
        <div class="flex flex-wrap items-center gap-3">
          <ui-icon name="circle-check" class="text-success" />
          <p class="flex-1 text-sm text-fg">
            {{
              n === 1
                ? 'Certificate ' + justIssued()[0].serial_no + ' issued.'
                : n +
                  ' certificates issued (' +
                  justIssued()[0].serial_no +
                  ' – ' +
                  justIssued()[n - 1].serial_no +
                  ').'
            }}
          </p>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="printer"
            [loading]="printing()"
            (click)="printIssued()"
          >
            Print
          </button>
          <button
            uiButton
            variant="outline"
            size="sm"
            icon="download"
            [loading]="downloading()"
            (click)="downloadIssued()"
          >
            Download PDF
          </button>
          <button
            uiButton
            variant="ghost"
            size="sm"
            aria-label="Dismiss"
            (click)="justIssued.set([])"
          >
            <ui-icon name="x" [size]="16" />
          </button>
        </div>
      </ui-card>
    }

    <ui-tabs [tabs]="tabs" [active]="state()" (activeChange)="setState($event)" class="mb-4" />
    <div class="mb-4 flex flex-col gap-3 sm:flex-row">
      <ui-filter-bar
        class="flex-1"
        placeholder="Search student, admission or serial number"
        [search]="q()"
        (searchChange)="setQ($event)"
      />
      <select
        uiSelect
        class="sm:w-48"
        aria-label="Certificate type"
        [value]="type()"
        (change)="setType($any($event.target).value)"
      >
        <option value="">All types</option>
        @for (t of types; track t) {
          <option [value]="t">{{ typeLabel[t] }}</option>
        }
      </select>
    </div>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load certificates" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (!items()) {
      <ui-card><ui-skeleton class="h-64 w-full" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="award"
          [title]="filtered() ? 'No certificates match' : 'No certificates issued yet'"
          [description]="
            filtered()
              ? 'Try another tab, type or search.'
              : 'Issue a bonafide, character or leaving certificate to a student; it lands here with its serial number.'
          "
        >
          @if (!filtered()) {
            <a *hasPermission="design" uiButton variant="outline" routerLink="/documents/templates"
              >Set up templates</a
            >
          }
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="items()!" clickable (rowClick)="open($event)">
          <ng-template uiCell="serial_no" let-row>
            <span class="font-medium text-fg tabular-nums">{{ row.serial_no }}</span>
          </ng-template>
          <ng-template uiCell="student_name" let-row>
            <span class="block font-medium text-fg">{{ row.student_name }}</span>
            <span class="block text-xs text-fg-muted">{{ row.admission_no }}</span>
          </ng-template>
          <ng-template uiCell="title" let-row>
            <span class="block text-fg">{{ row.title }}</span>
            <ui-badge [tone]="tone[row.type]">{{ typeLabel[row.type] }}</ui-badge>
          </ng-template>
          <ng-template uiCell="issued_at" let-row>
            <span class="block">{{ row.issued_at | date: 'MMM d, y' }}</span>
            <span class="block text-xs text-fg-muted">{{ row.issued_by_name }}</span>
          </ng-template>
          <ng-template uiCell="revoked_at" let-row>
            @if (row.revoked_at) {
              <ui-badge tone="danger" dot>Revoked</ui-badge>
            } @else {
              <ui-badge tone="success" dot>Valid</ui-badge>
            }
          </ng-template>
        </ui-data-table>
        @if (cursor()) {
          <div class="border-t border-border px-4 py-3 text-center">
            <button uiButton variant="ghost" size="sm" [loading]="more()" (click)="loadMore()">
              Load more
            </button>
          </div>
        }
      </ui-card>
    }
  `,
})
export class RegisterPage {
  private readonly api = inject(DocumentsApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly issue = ISSUE;
  protected readonly design = DESIGN;
  protected readonly typeLabel: Record<string, string> = TYPE_LABEL;
  protected readonly tone: Record<string, (typeof TYPE_TONE)[DocType]> = TYPE_TONE;
  protected readonly types = Object.keys(TYPE_LABEL) as DocType[];
  protected readonly tabs: TabItem[] = [
    { id: '', label: 'All' },
    { id: 'active', label: 'Valid' },
    { id: 'revoked', label: 'Revoked' },
  ];
  protected readonly columns: TableColumn<Issued>[] = [
    { key: 'serial_no', header: 'Serial' },
    { key: 'student_name', header: 'Student' },
    { key: 'title', header: 'Certificate', class: 'hidden sm:table-cell' },
    { key: 'issued_at', header: 'Issued', class: 'hidden md:table-cell' },
    { key: 'revoked_at', header: 'Status' },
  ];
  protected readonly state = signal<'' | 'active' | 'revoked'>('');
  protected readonly type = signal<DocType | ''>('');
  protected readonly q = signal('');
  protected readonly items = signal<Issued[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly more = signal(false);
  protected readonly opening = signal(false);
  protected readonly justIssued = signal<Issued[]>([]);
  protected readonly printing = signal(false);
  protected readonly downloading = signal(false);
  private seq = 0;

  constructor() {
    effect(() => {
      this.ctx.branchId();
      untracked(() => {
        this.justIssued.set([]);
        void this.load();
      });
    });
  }

  protected filtered(): boolean {
    return !!(this.q() || this.state() || this.type());
  }

  protected setState(s: string): void {
    this.state.set(s as '' | 'active' | 'revoked');
    void this.load();
  }

  protected setType(t: string): void {
    this.type.set(t as DocType | '');
    void this.load();
  }

  protected setQ(q: string): void {
    this.q.set(q);
    void this.load();
  }

  private filter(cursor?: string) {
    return {
      branch_id: this.ctx.branchId()!,
      state: this.state(),
      type: this.type(),
      q: this.q(),
      cursor,
    };
  }

  async load(): Promise<void> {
    if (!this.ctx.branchId()) return;
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.issued(this.filter()));
      if (mine !== this.seq) return;
      this.items.set(p.items);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(this.api.issued(this.filter(this.cursor()!)));
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }

  protected open(d: Issued): void {
    void this.router.navigate(['/documents/issued', d.id]);
  }

  protected async openIssue(): Promise<void> {
    this.opening.set(true);
    try {
      const templates = await firstValueFrom(this.api.templates());
      this.opening.set(false);
      if (!templates.length) {
        this.toast.error(
          'No certificate templates yet',
          'Add the starter templates or design one under Templates first.',
        );
        return;
      }
      const ref = this.drawer.open<Issued[], IssueDrawerData, IssueDrawer>(
        IssueDrawer,
        { branchId: this.ctx.branchId()!, templates },
        '40rem',
      );
      const issued = await firstValueFrom(ref.closed);
      if (!issued?.length) return;
      this.toast.success(
        issued.length === 1
          ? `Certificate ${issued[0].serial_no} issued`
          : `${issued.length} certificates issued`,
      );
      this.justIssued.set(issued);
      void this.load();
    } catch (e) {
      this.toast.error("Couldn't open the form", toProblem(e).detail);
    } finally {
      this.opening.set(false);
    }
  }

  protected async printIssued(): Promise<void> {
    const ids = this.justIssued().map((d) => d.id);
    this.printing.set(true);
    try {
      const demo = this.api.bulkHtml(ids);
      printHtml(demo ? await firstValueFrom(demo) : await this.joinHtml(ids));
    } catch (e) {
      this.toast.error("Couldn't print", toProblem(e).detail);
    } finally {
      this.printing.set(false);
    }
  }

  /** Real API: print each certificate's document one after another in a single print job. */
  private async joinHtml(ids: string[]): Promise<string> {
    const docs = await Promise.all(ids.map((id) => firstValueFrom(this.api.get(id))));
    const bodies = docs.map((d) =>
      d.html.slice(d.html.indexOf('<body>') + 6, d.html.lastIndexOf('</body>')),
    );
    const head = docs[0].html.slice(0, docs[0].html.indexOf('<body>') + 6);
    return `${head}${bodies.join('')}</body></html>`;
  }

  protected async downloadIssued(): Promise<void> {
    const ids = this.justIssued().map((d) => d.id);
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.api.pdf(ids));
      saveBlob(
        blob,
        ids.length === 1 ? `${this.justIssued()[0].serial_no}.pdf` : 'Certificates.pdf',
      );
    } catch (e) {
      const p = toProblem(e);
      this.toast.error("Couldn't download", DOC_ERRORS[p.code] ?? p.detail);
    } finally {
      this.downloading.set(false);
    }
  }
}
