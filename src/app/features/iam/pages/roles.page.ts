import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { AuthService } from '../../../core/auth/auth.service';
import { toProblem } from '../../../core/http/api.models';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import {
  DialogService,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiEmptyState,
  UiFormField,
  UiIcon,
  UiInput,
  UiPageHeader,
  UiSkeleton,
} from '../../../shared/ui';
import { IamNav } from '../components/iam-nav';
import { PermissionMatrix } from '../components/permission-matrix';
import type { Role } from '../data-access/iam.models';
import { RolesStore } from '../data-access/roles.store';

interface Draft {
  name: string;
  description: string;
  permissions: string[];
}

const EMPTY: Draft = { name: '', description: '', permissions: [] };

/** /settings/roles — role list + permission matrix editor (grouped by module), clone and delete. */
@Component({
  selector: 'app-roles-page',
  imports: [
    HasPermissionDirective,
    IamNav,
    PermissionMatrix,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFormField,
    UiIcon,
    UiInput,
    UiPageHeader,
    UiSkeleton,
  ],
  providers: [RolesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Users & roles"
      description="Roles bundle permissions. Give people roles instead of single permissions."
      [breadcrumbs]="[{ label: 'Administration' }, { label: 'Users & roles' }]"
    >
      <button uiButton icon="plus" *hasPermission="'iam.role.manage'" (click)="startNew()">
        New role
      </button>
    </ui-page-header>

    <app-iam-nav />

    @if (store.error()) {
      <ui-card>
        <ui-empty-state
          icon="circle-alert"
          title="Couldn't load roles"
          [description]="store.error()!"
        >
          <button uiButton variant="outline" (click)="store.load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <div class="grid items-start gap-4 lg:grid-cols-[18rem_1fr]">
        <ui-card flush>
          @if (store.loading() && !store.roles().length) {
            <div class="flex flex-col gap-3 p-4">
              @for (i of [1, 2, 3, 4, 5]; track i) {
                <ui-skeleton class="h-10" />
              }
            </div>
          } @else {
            <ul class="divide-y divide-border" aria-label="Roles">
              @for (r of store.roles(); track r.id) {
                <li>
                  <button
                    type="button"
                    class="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2"
                    [class]="
                      r.id === store.selectedId() ? 'bg-primary-50 dark:bg-primary-900/30' : ''
                    "
                    [attr.aria-current]="r.id === store.selectedId() ? 'true' : null"
                    (click)="pick(r.id)"
                  >
                    <span class="min-w-0 flex-1">
                      <span class="flex items-center gap-2">
                        <span class="truncate text-sm font-medium text-fg">{{ r.name }}</span>
                        @if (r.locked) {
                          <ui-icon name="key" [size]="13" class="text-fg-subtle" />
                        }
                      </span>
                      <span class="block text-xs text-fg-muted">
                        {{ r.member_count }} {{ r.member_count === 1 ? 'person' : 'people' }} ·
                        {{ r.locked ? 'All' : r.permissions.length }} permissions
                      </span>
                    </span>
                    @if (!r.is_system) {
                      <ui-badge tone="info">Custom</ui-badge>
                    }
                  </button>
                </li>
              }
              @if (store.selectedId() === 'new') {
                <li class="flex items-center gap-3 bg-primary-50 px-4 py-3 dark:bg-primary-900/30">
                  <span class="flex-1 truncate text-sm font-medium text-fg">
                    {{ draft().name || 'New role' }}
                  </span>
                  <ui-badge tone="warning">Draft</ui-badge>
                </li>
              }
            </ul>
          }
        </ui-card>

        <ui-card>
          @if (store.loading() && !store.roles().length) {
            <ui-skeleton class="mb-4 h-9 w-1/2" />
            <ui-skeleton class="h-64" />
          } @else if (store.selectedId()) {
            @let role = store.selected();
            @if (role?.locked) {
              <div class="mb-4 flex gap-2 rounded-md bg-info-soft px-3 py-2.5 text-sm text-info">
                <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
                The Owner role always has full access. It can't be edited or deleted.
              </div>
            } @else if (role?.is_system) {
              <div
                class="mb-4 flex gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg-muted"
              >
                <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
                A built-in role. You can change its permissions, but not delete it.
              </div>
            }
            @if (error(); as err) {
              <div
                role="alert"
                class="mb-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger"
              >
                <ui-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
                {{ err }}
              </div>
            }

            <div class="mb-5 grid gap-4 md:grid-cols-2">
              <ui-form-field label="Role name" for="role-name" required [error]="nameError()">
                <input
                  uiInput
                  id="role-name"
                  maxlength="60"
                  [value]="draft().name"
                  [disabled]="!editable()"
                  (input)="patch({ name: $any($event.target).value })"
                />
              </ui-form-field>
              <ui-form-field label="Description" for="role-desc">
                <input
                  uiInput
                  id="role-desc"
                  maxlength="300"
                  [value]="draft().description"
                  [disabled]="!editable()"
                  (input)="patch({ description: $any($event.target).value })"
                />
              </ui-form-field>
            </div>

            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-sm font-medium text-fg">Permissions</h2>
              <span class="text-xs text-fg-muted tabular-nums">
                {{ draft().permissions.length }} of {{ total() }} selected
              </span>
            </div>
            <app-permission-matrix
              [catalog]="store.catalog()"
              [readonly]="!editable()"
              [value]="draft().permissions"
              (valueChange)="patch({ permissions: $event })"
            />

            @if (canManage()) {
              <div class="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                @if (role && !role.is_system) {
                  <button
                    uiButton
                    variant="ghost"
                    icon="trash"
                    class="text-danger"
                    (click)="remove(role)"
                  >
                    Delete
                  </button>
                }
                <div class="ml-auto flex flex-wrap gap-2">
                  @if (role) {
                    <button uiButton variant="outline" icon="plus" (click)="clone(role)">
                      Clone
                    </button>
                  }
                  @if (editable()) {
                    @if (dirty()) {
                      <button uiButton variant="ghost" (click)="discard()">Discard</button>
                    }
                    <button
                      uiButton
                      icon="check"
                      [loading]="saving()"
                      [disabled]="!dirty()"
                      (click)="save()"
                    >
                      {{ role ? 'Save changes' : 'Create role' }}
                    </button>
                  }
                </div>
              </div>
            }
          } @else {
            <ui-empty-state
              icon="shield"
              title="No role selected"
              description="Pick a role on the left."
            />
          }
        </ui-card>
      </div>
    }
  `,
})
export class RolesPage {
  protected readonly store = inject(RolesStore);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  protected readonly canManage = signal(this.auth.can('iam.role.manage'));
  protected readonly draft = signal<Draft>(EMPTY);
  private readonly original = signal<Draft>(EMPTY);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly nameError = signal<string | null>(null);

  protected readonly editable = computed(
    () => this.canManage() && !this.store.selected()?.locked && this.store.selectedId() !== null,
  );
  protected readonly dirty = computed(
    () => JSON.stringify(this.draft()) !== JSON.stringify(this.original()),
  );
  protected readonly total = computed(() =>
    this.store.catalog().reduce((n, g) => n + g.permissions.length, 0),
  );

  constructor() {
    // Load the selected role into the draft whenever the selection (or the saved role) changes.
    effect(() => {
      const r = this.store.selected();
      if (this.store.selectedId() === 'new') return;
      untracked(() => this.reset(r ? toDraft(r) : EMPTY));
    });
  }

  protected patch(p: Partial<Draft>): void {
    this.draft.update((d) => ({ ...d, ...p }));
    if (p.name !== undefined) this.nameError.set(null);
  }

  protected async pick(id: string): Promise<void> {
    if (id === this.store.selectedId()) return;
    if (this.dirty() && !(await this.confirmDiscard())) return;
    this.store.select(id);
  }

  protected async startNew(seed: Draft = EMPTY): Promise<void> {
    if (this.dirty() && !(await this.confirmDiscard())) return;
    this.store.select('new');
    this.original.set(EMPTY);
    this.draft.set(seed);
    this.error.set(null);
  }

  protected clone(r: Role): void {
    void this.startNew({ ...toDraft(r), name: `${r.name} (copy)`.slice(0, 60) });
  }

  protected discard(): void {
    const r = this.store.selected();
    if (r) this.reset(toDraft(r));
    else this.store.select(this.store.roles()[0]?.id ?? null);
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (d.name.trim().length < 2) {
      this.nameError.set('Use at least 2 characters.');
      return;
    }
    const id = this.store.selectedId() === 'new' ? null : this.store.selectedId();
    this.saving.set(true);
    this.error.set(null);
    try {
      const role = await this.store.save(id, {
        name: d.name.trim(),
        description: d.description.trim() || null,
        permissions: d.permissions,
      });
      this.reset(toDraft(role));
      this.toast.success(id ? 'Role saved' : 'Role created', role.name);
    } catch (e) {
      const p = toProblem(e);
      if (p.code === 'role_exists') this.nameError.set(p.detail ?? 'Name already used.');
      else this.error.set(p.errors?.[0]?.message ?? p.detail ?? 'Could not save the role.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(r: Role): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Delete “${r.name}”?`,
      message:
        r.member_count > 0
          ? `${r.member_count} people still have this role. Remove it from them first.`
          : 'This can’t be undone.',
      confirmText: 'Delete role',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.remove(r.id);
      this.toast.success('Role deleted', r.name);
    } catch (e) {
      this.toast.error('Couldn’t delete the role', toProblem(e).detail);
    }
  }

  private reset(d: Draft): void {
    this.original.set(d);
    this.draft.set(d);
    this.error.set(null);
    this.nameError.set(null);
  }

  private confirmDiscard(): Promise<boolean> {
    return this.dialogs.confirm({
      title: 'Discard unsaved changes?',
      message: 'Your changes to this role will be lost.',
      confirmText: 'Discard',
      tone: 'danger',
    });
  }
}

function toDraft(r: Role): Draft {
  return {
    name: r.name,
    description: r.description ?? '',
    permissions: [...r.permissions].sort(),
  };
}
