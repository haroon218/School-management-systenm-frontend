import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { CustomFieldsApi, customText } from '../../../shared/custom-fields';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import {
  DrawerService,
  ToastService,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
  todayIso,
  type TabItem,
} from '../../../shared/ui';
import { EmployeeDrawer, type EmployeeDrawerData } from '../components/employee.drawer';
import { StaffContracts } from '../components/staff-contracts';
import { StaffDocuments } from '../components/staff-documents';
import { StaffExit } from '../components/staff-exit';
import { firstValueFrom } from 'rxjs';
import { StaffApi } from '../data-access/staff.api';
import { LoginDrawer, type LoginDrawerData } from '../components/login.drawer';
import { StatusDrawer, type StatusDrawerData } from '../components/status.drawer';
import { EmployeeStore } from '../data-access/employee.store';
import { EMPLOYEE_STATUS, TYPE_LABEL, tenure } from '../data-access/staff.models';

/** /staff/:id — an employee's profile, what they teach, contracts, documents and exit. */
@Component({
  selector: 'app-staff-detail-page',
  imports: [
    DatePipe,
    RouterLink,
    StaffContracts,
    StaffDocuments,
    StaffExit,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  providers: [EmployeeStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let e = store.employee();
    <ui-page-header
      [title]="e?.full_name ?? 'Staff member'"
      [breadcrumbs]="[{ label: 'Staff', link: '/staff' }, { label: e?.full_name ?? '…' }]"
    />

    @if (store.error() && !e) {
      <ui-card>
        <ui-empty-state
          [icon]="store.notFound() ? 'search' : 'circle-alert'"
          [title]="store.notFound() ? 'Staff member not found' : 'Couldn’t load the profile'"
          [description]="
            store.notFound() ? 'They may belong to a branch you can’t see.' : store.error()!
          "
        >
          @if (store.notFound()) {
            <a uiButton variant="outline" routerLink="/staff">Back to staff</a>
          } @else {
            <button uiButton variant="outline" (click)="store.load(id())">Try again</button>
          }
        </ui-empty-state>
      </ui-card>
    } @else if (!e) {
      <ui-card>
        <div class="flex items-center gap-4">
          <ui-skeleton shape="circle" class="size-14" />
          <div class="flex-1 space-y-2">
            <ui-skeleton class="h-5 w-48" /><ui-skeleton class="h-4 w-32" />
          </div>
        </div>
      </ui-card>
      <ui-skeleton class="mt-4 h-64" />
    } @else {
      <ui-card class="mb-4">
        <div class="flex flex-wrap items-center gap-4">
          <ui-avatar [name]="e.full_name" [size]="56" />
          <div class="min-w-48 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-lg font-semibold text-fg">{{ e.full_name }}</h2>
              <ui-badge [tone]="statusInfo[e.status].tone" dot>
                {{ statusInfo[e.status].label }}
              </ui-badge>
              @if (e.is_teaching) {
                <ui-badge tone="primary">Teaching</ui-badge>
              }
            </div>
            <p class="mt-0.5 text-sm text-fg-muted">
              {{ e.employee_code }} · {{ e.designation_name || 'No designation' }}
              {{ e.department_name ? ' · ' + e.department_name : '' }}
            </p>
          </div>
          @if (canManage()) {
            <div class="flex flex-wrap gap-2">
              <button uiButton variant="outline" icon="user-check" (click)="changeStatus()">
                Status
              </button>
              <button uiButton variant="outline" icon="pencil" (click)="edit()">Edit</button>
            </div>
          }
        </div>
        @if (e.status === 'resigned' || e.status === 'terminated') {
          <div class="mt-4 flex gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">
            <ui-icon name="info" [size]="16" class="mt-0.5 shrink-0" />
            Left on {{ e.exit_date | date: 'MMM d, y' }} after {{ served() }}.
          </div>
        }
      </ui-card>

      <ui-tabs class="mb-4" [tabs]="tabs()" [(active)]="tab" />

      @switch (tab()) {
        @case ('profile') {
          <div class="grid gap-4 lg:grid-cols-2">
            <ui-card>
              <ui-card-header title="Job" />
              <dl class="grid grid-cols-[9rem_1fr] gap-y-2.5 text-sm">
                <dt class="text-fg-muted">Designation</dt>
                <dd class="text-fg">{{ e.designation_name || '—' }}</dd>
                <dt class="text-fg-muted">Department</dt>
                <dd class="text-fg">{{ e.department_name || '—' }}</dd>
                <dt class="text-fg-muted">Reports to</dt>
                <dd class="text-fg">{{ e.reports_to_name || '—' }}</dd>
                <dt class="text-fg-muted">Employment</dt>
                <dd class="text-fg">{{ typeLabel[e.employment_type] }}</dd>
                <dt class="text-fg-muted">Joined</dt>
                <dd class="text-fg">
                  {{ e.joining_date | date: 'MMM d, y' }}
                  <span class="text-fg-muted">({{ served() }})</span>
                </dd>
                <dt class="text-fg-muted">Login</dt>
                <dd class="flex flex-wrap items-center gap-2 text-fg">
                  {{ e.user_id ? 'Linked' : 'No login yet' }}
                  @if (!e.user_id && canGiveLogin()) {
                    <button uiButton size="sm" variant="outline" icon="key" (click)="giveLogin()">
                      Give login
                    </button>
                  }
                </dd>
              </dl>
            </ui-card>
            <ui-card>
              <ui-card-header title="Personal & contact" />
              <dl class="grid grid-cols-[9rem_1fr] gap-y-2.5 text-sm">
                <dt class="text-fg-muted">Phone</dt>
                <dd class="text-fg">{{ e.phone || '—' }}</dd>
                <dt class="text-fg-muted">Email</dt>
                <dd class="break-all text-fg">{{ e.email || '—' }}</dd>
                <dt class="text-fg-muted">Gender</dt>
                <dd class="text-fg capitalize">{{ e.gender || '—' }}</dd>
                <dt class="text-fg-muted">Date of birth</dt>
                <dd class="text-fg">{{ e.dob ? (e.dob | date: 'MMM d, y') : '—' }}</dd>
                <dt class="text-fg-muted">CNIC / ID</dt>
                <dd class="text-fg">{{ e.national_id || '—' }}</dd>
                <dt class="text-fg-muted">Address</dt>
                <dd class="text-fg">{{ address() || '—' }}</dd>
                <dt class="text-fg-muted">Emergency</dt>
                <dd class="text-fg">
                  @if (e.emergency_contact?.name || e.emergency_contact?.phone) {
                    {{ e.emergency_contact?.name }}
                    @if (e.emergency_contact?.relationship) {
                      <span class="text-fg-muted">({{ e.emergency_contact?.relationship }})</span>
                    }
                    <span class="block text-fg-muted">{{ e.emergency_contact?.phone }}</span>
                  } @else {
                    —
                  }
                </dd>
                @for (f of customDefs(); track f.key) {
                  @let v = customText(f, e.custom_fields?.[f.key]);
                  <dt class="text-fg-muted">{{ f.label }}</dt>
                  <dd class="break-words" [class.text-fg]="v" [class.text-fg-subtle]="!v">
                    {{ v || '—' }}
                  </dd>
                }
              </dl>
            </ui-card>
            <ui-card class="lg:col-span-2">
              <ui-card-header title="Qualifications" />
              @if (e.qualifications?.length) {
                <ul class="divide-y divide-border">
                  @for (q of e.qualifications; track $index) {
                    <li class="flex items-center justify-between gap-3 py-2 text-sm">
                      <span>
                        <span class="font-medium text-fg">{{ q.degree }}</span>
                        @if (q.institution) {
                          <span class="text-fg-muted"> · {{ q.institution }}</span>
                        }
                      </span>
                      <span class="tabular-nums text-fg-muted">{{ q.year }}</span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-sm text-fg-subtle">None recorded.</p>
              }
            </ui-card>
          </div>
        }
        @case ('teaching') {
          @if (store.teachingLoading()) {
            <ui-skeleton class="h-48" />
          } @else if (store.teachingHidden()) {
            <ui-card>
              <ui-empty-state
                icon="shield"
                title="Teaching details are hidden"
                description="Viewing classes and subjects needs access to Academics."
              />
            </ui-card>
          } @else {
            <div class="grid gap-4 lg:grid-cols-[1fr_18rem]">
              <ui-card flush>
                <ui-card-header
                  class="px-5 pt-5"
                  title="Subjects taught"
                  [subtitle]="teachingSummary()"
                />
                @if (!store.teaching().length) {
                  <ui-empty-state
                    icon="book-open"
                    title="No subjects this year"
                    description="Assign subjects under Academics → Teacher assignments."
                  />
                } @else {
                  <ul class="divide-y divide-border border-t border-border">
                    @for (g of store.teaching(); track g.key) {
                      <li class="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center">
                        <span class="w-32 shrink-0 font-medium text-fg">{{ g.label }}</span>
                        <span class="text-sm text-fg-muted">{{ g.subjects.join(', ') }}</span>
                      </li>
                    }
                  </ul>
                }
              </ui-card>
              <ui-card>
                <ui-card-header title="Class teacher of" />
                @if (store.classTeacherOf().length) {
                  <ul class="space-y-1.5 text-sm">
                    @for (s of store.classTeacherOf(); track s.id) {
                      <li class="flex items-center gap-2 text-fg">
                        <ui-icon name="school" [size]="14" class="text-fg-subtle" />
                        {{ s.class_name }} {{ s.name }}
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="text-sm text-fg-subtle">Not a class teacher this year.</p>
                }
              </ui-card>
            </div>
          }
        }
        @case ('contracts') {
          <app-staff-contracts [employee]="e" (changed)="store.load(id())" />
        }
        @case ('documents') {
          <app-staff-documents [employee]="e" />
        }
        @case ('exit') {
          <app-staff-exit [employee]="e" (changed)="store.load(id())" />
        }
      }
    }
  `,
})
export class StaffDetailPage {
  readonly id = input.required<string>();
  protected readonly store = inject(EmployeeStore);
  /** The school's custom staff fields (D093). */
  protected readonly customDefs = toSignal(
    inject(CustomFieldsApi)
      .active('employee')
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected readonly customText = customText;
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly api = inject(StaffApi);

  protected readonly statusInfo = EMPLOYEE_STATUS;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly tab = signal('profile');
  protected readonly canManage = computed(() => this.auth.can('hr.employee.manage'));
  protected readonly canGiveLogin = computed(
    () => this.auth.can('hr.employee.manage') && this.auth.can('iam.user.create'),
  );

  protected readonly tabs = computed<TabItem[]>(() => {
    const e = this.store.employee();
    const t: TabItem[] = [{ id: 'profile', label: 'Profile' }];
    if (e?.is_teaching || this.store.assignments().length)
      t.push({ id: 'teaching', label: 'Teaching', count: this.store.teaching().length });
    t.push(
      { id: 'contracts', label: 'Contracts' },
      { id: 'documents', label: 'Documents' },
      { id: 'exit', label: 'Exit' },
    );
    return t;
  });

  protected readonly served = computed(() => {
    const e = this.store.employee();
    return e ? tenure(e.joining_date, e.exit_date ?? todayIso()) : '';
  });

  protected readonly teachingSummary = computed(() => {
    const n = this.store.assignments().length;
    const secs = this.store.teaching().length;
    const plural = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`;
    return `${plural(n, 'subject')} across ${plural(secs, 'section')} in ${this.ctx.academicYear()?.name ?? 'this year'}`;
  });

  protected readonly address = computed(() => {
    const a = this.store.employee()?.address;
    return [a?.line1, a?.city].filter(Boolean).join(', ');
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.tab.set('profile');
        void this.store.load(id);
      });
    });
  }

  protected edit(): void {
    const e = this.store.employee();
    if (!e) return;
    this.drawer
      .open<true, EmployeeDrawerData, EmployeeDrawer>(
        EmployeeDrawer,
        {
          employee: e,
          departments: this.store.departments(),
          designations: this.store.designations(),
          save: (patch) => this.store.update(patch),
        },
        '40rem',
      )
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Profile saved');
        void this.store.loadTeaching();
      });
  }

  protected giveLogin(): void {
    const e = this.store.employee();
    if (!e) return;
    this.drawer
      .open<boolean, LoginDrawerData, LoginDrawer>(LoginDrawer, {
        employee: e,
        roles: () => firstValueFrom(this.api.roles()),
        invite: (roleId) => this.store.inviteLogin(roleId),
      })
      .closed.subscribe((ok) => ok && this.toast.success(`Invite sent to ${e.email}`));
  }

  protected changeStatus(): void {
    const e = this.store.employee();
    if (!e) return;
    this.drawer
      .open<boolean, StatusDrawerData, StatusDrawer>(StatusDrawer, {
        employee: e,
        save: (status, exit) => this.store.setStatus(status, exit),
      })
      .closed.subscribe(
        (ok) =>
          ok &&
          this.toast.success(
            `${e.full_name} is now ${EMPLOYEE_STATUS[this.store.employee()!.status].label.toLowerCase()}`,
          ),
      );
  }
}
