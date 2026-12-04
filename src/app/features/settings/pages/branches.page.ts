import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { AuthService } from '../../../core/auth/auth.service';
import {
  DrawerService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  statusTone,
  type TableColumn,
} from '../../../shared/ui';
import { BranchDrawer, type BranchDrawerData } from '../components/branch.drawer';
import { BranchesStore } from '../data-access/branches.store';
import type { Branch } from '../data-access/settings.models';

/** /settings/branches — campuses list; add/edit in a drawer. */
@Component({
  selector: 'app-branches-page',
  imports: [
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
  ],
  providers: [BranchesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Branches"
      description="Campuses of your school. Every branch keeps its own years, classes and fees."
      [breadcrumbs]="[{ label: 'Settings', link: '/settings' }, { label: 'Branches' }]"
    >
      <button uiButton icon="plus" *hasPermission="'school.branch.manage'" (click)="open(null)">
        Add branch
      </button>
    </ui-page-header>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load branches"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table
          [columns]="columns"
          [rows]="store.items()"
          [loading]="store.loading()"
          [clickable]="canManage()"
          (rowClick)="open($event)"
        >
          <ng-template uiCell="name" let-row>
            @let b = branch(row);
            <div class="flex items-center gap-2">
              <span class="font-medium text-fg">{{ b.name }}</span>
              @if (b.is_main) {
                <ui-badge tone="primary">Main</ui-badge>
              }
            </div>
            @if (b.address?.city) {
              <p class="text-xs text-fg-muted">
                {{ b.address?.line1 }}{{ b.address?.line1 ? ', ' : '' }}{{ b.address?.city }}
              </p>
            }
          </ng-template>
          <ng-template uiCell="code" let-row>
            <code class="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{{ branch(row).code }}</code>
          </ng-template>
          <ng-template uiCell="phone" let-row>
            @let b = branch(row);
            <p class="text-fg">{{ b.phone ?? '—' }}</p>
            @if (b.email) {
              <p class="text-xs text-fg-muted">{{ b.email }}</p>
            }
          </ng-template>
          <ng-template uiCell="status" let-row>
            @let b = branch(row);
            <ui-badge [tone]="tone(b.status)" dot>{{
              b.status === 'active' ? 'Active' : 'Inactive'
            }}</ui-badge>
          </ng-template>
          <ng-template uiCell="id" let-row>
            @if (canManage()) {
              <ui-icon name="pencil" [size]="15" class="text-fg-subtle" />
            }
          </ng-template>
          <ui-empty-state
            empty
            icon="landmark"
            title="No branches"
            description="Add your first campus."
          />
        </ui-data-table>
      </ui-card>
    }
  `,
})
export class BranchesPage {
  protected readonly store = inject(BranchesStore);
  private readonly drawers = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  protected readonly tone = statusTone;
  protected readonly canManage = computed(() => this.auth.can('school.branch.manage'));
  protected readonly columns: TableColumn<Branch>[] = [
    { key: 'name', header: 'Branch' },
    { key: 'code', header: 'Code', class: 'w-28' },
    { key: 'phone', header: 'Contact', class: 'hidden md:table-cell' },
    { key: 'status', header: 'Status', class: 'w-32' },
    { key: 'id', header: '', class: 'w-10', align: 'right' },
  ];

  protected branch(row: unknown): Branch {
    return row as Branch;
  }

  protected open(b: Branch | null): void {
    if (b && !this.canManage()) return;
    const data: BranchDrawerData = { branch: b, save: (id, input) => this.store.save(id, input) };
    this.drawers
      .open<boolean, BranchDrawerData, BranchDrawer>(BranchDrawer, data)
      .closed.subscribe((ok) => {
        if (ok) this.toast.success(b ? 'Branch saved' : 'Branch added');
      });
  }
}
