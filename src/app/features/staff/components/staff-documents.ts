import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { fileSize } from '../../../core/files/document-types';
import {
  DocumentUploadDrawer,
  type DocumentUploadData,
} from '../../../core/files/document-upload.drawer';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiSkeleton,
} from '../../../shared/ui';
import { StaffApi } from '../data-access/staff.api';
import {
  EMPLOYEE_DOCUMENT_LABEL,
  EMPLOYEE_DOCUMENT_TYPES,
  type Employee,
  type EmployeeDocument,
  HR_RECORD_ERRORS,
} from '../data-access/staff.models';

/** Typed staff documents (CNIC, degrees, letters…) with verification (D048). */
@Component({
  selector: 'app-staff-documents',
  imports: [
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-card flush>
      <ui-card-header class="px-5 pt-5" title="Documents" subtitle="PDF or images, up to 10 MB">
        <button
          *hasPermission="['hr.employee.manage']"
          uiButton
          size="sm"
          icon="upload"
          (click)="upload()"
        >
          Upload document
        </button>
      </ui-card-header>
      @if (error(); as err) {
        <ui-empty-state icon="circle-alert" title="Couldn’t load documents" [description]="err">
          <button uiButton variant="outline" size="sm" (click)="load()">Try again</button>
        </ui-empty-state>
      } @else if (!list()) {
        <div class="space-y-3 p-5"><ui-skeleton class="h-12" /><ui-skeleton class="h-12" /></div>
      } @else if (!list()!.length) {
        <ui-empty-state
          icon="file-text"
          title="No documents yet"
          description="Upload the CNIC, degrees and experience letters."
        />
      } @else {
        <ul class="divide-y divide-border border-t border-border">
          @for (d of list(); track d.id) {
            <li class="flex flex-wrap items-center gap-3 px-5 py-3">
              <ui-icon name="file-text" [size]="18" class="text-fg-subtle" />
              <div class="min-w-40 flex-1">
                <p class="text-sm font-medium text-fg">{{ labels[d.type] }}</p>
                <p class="truncate text-xs text-fg-muted">
                  {{ d.file_name }} · {{ size(d.size_bytes) }}
                </p>
              </div>
              @if (d.verified_at) {
                <ui-badge tone="success" dot
                  >Verified{{ d.verified_by_name ? ' by ' + d.verified_by_name : '' }}</ui-badge
                >
              } @else {
                <ui-badge tone="warning" dot>Not verified</ui-badge>
              }
              <span *hasPermission="['hr.employee.manage']" class="flex gap-1">
                @if (!d.verified_at) {
                  <button uiButton variant="ghost" size="sm" (click)="verify(d)">
                    Mark verified
                  </button>
                }
                <button
                  uiButton
                  variant="ghost"
                  size="sm"
                  icon="trash"
                  [attr.aria-label]="'Remove ' + labels[d.type]"
                  (click)="remove(d)"
                ></button>
              </span>
            </li>
          }
        </ul>
      }
    </ui-card>
  `,
})
export class StaffDocuments {
  readonly employee = input.required<Employee>();
  private readonly api = inject(StaffApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly labels = EMPLOYEE_DOCUMENT_LABEL;
  protected readonly size = fileSize;
  protected readonly list = signal<EmployeeDocument[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.employee().id;
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.list.set(null);
    try {
      this.list.set(await firstValueFrom(this.api.documents(this.employee().id)));
    } catch (e) {
      this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected upload(): void {
    const e = this.employee();
    const data: DocumentUploadData = {
      subject: e.full_name,
      ownerType: 'employee_document',
      types: EMPLOYEE_DOCUMENT_TYPES,
      attach: async (type, fileId, file) => {
        const doc = await firstValueFrom(this.api.addDocument(e.id, type, fileId, file));
        this.list.update((l) => [...(l ?? []), doc]);
      },
      errors: HR_RECORD_ERRORS,
    };
    this.drawer
      .open<boolean, DocumentUploadData, DocumentUploadDrawer>(DocumentUploadDrawer, data)
      .closed.subscribe((ok) => ok && this.toast.success('Document uploaded'));
  }

  protected async verify(d: EmployeeDocument): Promise<void> {
    try {
      const v = await firstValueFrom(this.api.verifyDocument(this.employee().id, d.id));
      this.list.update((l) => (l ?? []).map((x) => (x.id === v.id ? v : x)));
    } catch (e) {
      this.toast.error('Couldn’t verify', toProblem(e).detail);
    }
  }

  protected async remove(d: EmployeeDocument): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Remove ${this.labels[d.type].toLowerCase()}?`,
      message: `${d.file_name} is detached from this profile.`,
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeDocument(this.employee().id, d.id));
      this.list.update((l) => (l ?? []).filter((x) => x.id !== d.id));
      this.toast.success('Document removed');
    } catch (e) {
      this.toast.error('Couldn’t remove', toProblem(e).detail);
    }
  }
}
