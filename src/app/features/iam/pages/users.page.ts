import { CdkMenuTrigger } from '@angular/cdk/menu';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  DrawerService,
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiMenu,
  UiMenuItem,
  UiMenuSeparator,
  UiPageHeader,
  UiPagination,
  UiSelect,
  statusTone,
  type TableColumn,
} from '../../../shared/ui';
import { IamNav } from '../components/iam-nav';
import { MemberDrawer, type MemberDrawerData } from '../components/member.drawer';
import {
  STATUS_LABEL,
  TYPE_LABEL,
  type Member,
  type MemberStatus,
  type MemberType,
} from '../data-access/iam.models';
import { UsersStore } from '../data-access/users.store';

/** /settings/users — everyone with access to the school: invite, change roles, suspend. */
@Component({
  selector: 'app-users-page',
  imports: [
    CdkMenuTrigger,
    DatePipe,
    HasPermissionDirective,
    IamNav,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiMenu,
    UiMenuItem,
    UiMenuSeparator,
    UiPageHeader,
    UiPagination,
    UiSelect,
  ],
  providers: [UsersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Users & roles"
      description="People who can sign in to your school, and what they can do."
      [breadcrumbs]="[{ label: 'Administration' }, { label: 'Users & roles' }]"
    >
      <button uiButton icon="user-plus" *hasPermission="'iam.user.create'" (click)="invite()">
        Invite user
      </button>
    </ui-page-header>

    <app-iam-nav />

    <ui-filter-bar
      class="mb-4"
      placeholder="Search name or email"
      [search]="store.filters().q ?? ''"
      (searchChange)="apply({ q: $event })"
      [activeCount]="activeFilters()"
      (clear)="apply({ q: '', status: '', user_type: '', role_id: '' })"
    >
      <select
        uiSelect
        class="w-36!"
        aria-label="Status"
        (change)="apply({ status: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().status">All statuses</option>
        @for (s of statuses; track s) {
          <option [value]="s" [selected]="store.filters().status === s">
            {{ statusLabel[s] }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="w-36!"
        aria-label="User type"
        (change)="apply({ user_type: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().user_type">All types</option>
        @for (t of types; track t) {
          <option [value]="t" [selected]="store.filters().user_type === t">
            {{ typeLabel[t] }}
          </option>
        }
      </select>
      <select
        uiSelect
        class="w-44!"
        aria-label="Role"
        (change)="apply({ role_id: $any($event.target).value })"
      >
        <option value="" [selected]="!store.filters().role_id">All roles</option>
        @for (r of store.roles(); track r.id) {
          <option [value]="r.id" [selected]="store.filters().role_id === r.id">{{ r.name }}</option>
        }
      </select>
    </ui-filter-bar>

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load users"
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
          (rowClick)="manage($event)"
        >
          <ng-template uiCell="full_name" let-row>
            @let m = asMember(row);
            <div class="flex items-center gap-3">
              <ui-avatar [name]="m.full_name" [size]="32" />
              <div class="min-w-0">
                <p class="truncate font-medium text-fg">{{ m.full_name }}</p>
                <p class="truncate text-xs text-fg-muted">{{ m.email ?? m.phone ?? '—' }}</p>
              </div>
            </div>
          </ng-template>
          <ng-template uiCell="roles" let-row>
            <div class="flex flex-wrap gap-1">
              @for (r of asMember(row).roles; track r.role_id + (r.branch_id ?? '')) {
                <ui-badge [tone]="r.code === 'owner' ? 'primary' : 'neutral'">
                  {{ r.name }}{{ r.branch_name ? ' · ' + r.branch_name : '' }}
                </ui-badge>
              } @empty {
                <span class="text-fg-subtle">No role</span>
              }
            </div>
          </ng-template>
          <ng-template uiCell="user_type" let-row>
            <span class="text-fg-muted">{{ typeLabel[asMember(row).user_type] }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            @let m = asMember(row);
            <ui-badge [tone]="tone(m.status)" dot>{{ statusLabel[m.status] }}</ui-badge>
          </ng-template>
          <ng-template uiCell="last_login_at" let-row>
            @let m = asMember(row);
            <span class="text-fg-muted">
              @if (m.last_login_at) {
                {{ m.last_login_at | date: 'mediumDate' }}
              } @else if (m.status === 'invited') {
                Invited {{ m.created_at | date: 'mediumDate' }}
              } @else {
                Never
              }
            </span>
          </ng-template>
          <ng-template uiCell="id" let-row>
            @let m = asMember(row);
            @if (canManage() && m.user_type !== 'owner') {
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="ellipsis"
                [attr.aria-label]="'Actions for ' + m.full_name"
                [cdkMenuTriggerFor]="rowMenu"
                (click)="$event.stopPropagation()"
              ></button>
              <ng-template #rowMenu>
                <ui-menu>
                  <button uiMenuItem icon="shield" (cdkMenuItemTriggered)="manage(m)">
                    Change roles
                  </button>
                  @if (m.status === 'invited') {
                    <button uiMenuItem icon="mail" (cdkMenuItemTriggered)="resend(m)">
                      Resend invite
                    </button>
                    <ui-menu-separator />
                    <button uiMenuItem icon="x" tone="danger" (cdkMenuItemTriggered)="cancel(m)">
                      Cancel invite
                    </button>
                  } @else if (m.status === 'active') {
                    <ui-menu-separator />
                    <button uiMenuItem icon="x" tone="danger" (cdkMenuItemTriggered)="suspend(m)">
                      Suspend access
                    </button>
                  } @else {
                    <button uiMenuItem icon="check" (cdkMenuItemTriggered)="reactivate(m)">
                      Reactivate
                    </button>
                  }
                </ui-menu>
              </ng-template>
            }
          </ng-template>

          <ui-empty-state
            empty
            icon="users"
            [title]="activeFilters() || store.filters().q ? 'No matching users' : 'No users yet'"
            [description]="
              activeFilters() || store.filters().q
                ? 'Try a different search or clear the filters.'
                : 'Invite your staff so they can sign in.'
            "
          />
        </ui-data-table>
        <ui-pagination
          [hasPrev]="store.cursorStack().length > 0"
          [hasNext]="store.hasMore()"
          [summary]="store.items().length + ' shown'"
          (prev)="store.prev()"
          (next)="store.next()"
        />
      </ui-card>
    }
  `,
})
export class UsersPage {
  protected readonly store = inject(UsersStore);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly tone = statusTone;
  protected readonly statuses: MemberStatus[] = ['active', 'invited', 'suspended'];
  protected readonly types: MemberType[] = ['owner', 'staff', 'guardian', 'student'];

  protected readonly columns: TableColumn<Member>[] = [
    { key: 'full_name', header: 'Name' },
    { key: 'roles', header: 'Roles', class: 'hidden md:table-cell' },
    { key: 'user_type', header: 'Type', class: 'hidden lg:table-cell' },
    { key: 'status', header: 'Status' },
    { key: 'last_login_at', header: 'Last sign-in', class: 'hidden lg:table-cell' },
    { key: 'id', header: '', class: 'w-12', align: 'right' },
  ];

  protected readonly canManage = signal(this.auth.can('iam.role.manage'));
  protected readonly activeFilters = computed(() => {
    const f = this.store.filters();
    return [f.status, f.user_type, f.role_id].filter(Boolean).length;
  });

  constructor() {
    // Filters live in the URL so a filtered list can be shared or reloaded.
    const q = this.route.snapshot.queryParamMap;
    const initial = {
      q: q.get('q') ?? undefined,
      status: (q.get('status') ?? '') as MemberStatus | '',
      user_type: (q.get('type') ?? '') as MemberType | '',
      role_id: q.get('role') ?? undefined,
    };
    if (initial.q || initial.status || initial.user_type || initial.role_id) {
      this.store.setFilters(initial);
    }
  }

  protected asMember(row: unknown): Member {
    return row as Member;
  }

  protected apply(f: Parameters<typeof this.store.setFilters>[0]): void {
    this.store.setFilters(f);
    const v = this.store.filters();
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        q: v.q || null,
        status: v.status || null,
        type: v.user_type || null,
        role: v.role_id || null,
      },
    });
  }

  protected invite(): void {
    this.openDrawer(null);
  }

  protected manage(m: Member): void {
    if (!this.canManage() || m.user_type === 'owner') return;
    this.openDrawer(m);
  }

  private openDrawer(member: Member | null): void {
    const data: MemberDrawerData = {
      member,
      roles: this.store.roles(),
      branches: this.ctx.branches(),
      invite: (req) => this.store.invite(req),
      setRoles: (id, roles) => this.store.setRoles(id, roles),
    };
    const ref = this.drawers.open<boolean, MemberDrawerData, MemberDrawer>(
      MemberDrawer,
      data,
      '32rem',
    );
    ref.closed.subscribe((ok) => {
      if (!ok) return;
      if (member) this.toast.success('Roles updated', member.full_name);
      else this.toast.success('Invite sent', 'They’ll get an email with a link to join.');
    });
  }

  protected async resend(m: Member): Promise<void> {
    await this.run(
      () => this.store.resendInvite(m.id),
      'Invite sent again',
      m.email ?? m.full_name,
    );
  }

  protected async cancel(m: Member): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: 'Cancel invite?',
      message: `${m.full_name} won't be able to use the link in their email.`,
      confirmText: 'Cancel invite',
      cancelText: 'Keep',
      tone: 'danger',
    });
    if (ok) await this.run(() => this.store.cancelInvite(m.id), 'Invite cancelled');
  }

  protected async suspend(m: Member): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Suspend ${m.full_name}?`,
      message: 'They are signed out at once and can’t sign in until you reactivate them.',
      confirmText: 'Suspend',
      tone: 'danger',
    });
    if (ok)
      await this.run(
        () => this.store.setStatus(m.id, 'suspended'),
        'Access suspended',
        m.full_name,
      );
  }

  protected async reactivate(m: Member): Promise<void> {
    await this.run(() => this.store.setStatus(m.id, 'active'), 'Access restored', m.full_name);
  }

  private async run(fn: () => Promise<unknown>, done: string, detail?: string): Promise<void> {
    try {
      await fn();
      this.toast.success(done, detail);
    } catch (e) {
      const p = toProblem(e);
      this.toast.error('Couldn’t do that', p.detail ?? p.title);
    }
  }
}
