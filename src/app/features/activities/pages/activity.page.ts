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
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ActivityDrawer, type ActivityFormData } from '../components/activity.drawer';
import { JoinDrawer, type JoinFormData } from '../components/join.drawer';
import { RoleDrawer, type RoleFormData } from '../components/role.drawer';
import { ActivitiesApi } from '../data-access/activities.api';
import {
  aError,
  scheduleText,
  typeLabel,
  type Activity,
  type Member,
} from '../data-access/activities.models';
import { MANAGE } from '../data-access/activities.perms';

/** `/activities/:id` — an activity's details and its members. */
@Component({
  selector: 'app-activity-page',
  imports: [
    DatePipe,
    FormsModule,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header
        title="Activity"
        [breadcrumbs]="[{ label: 'Activities', link: '/activities' }, { label: 'Activity' }]"
      />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the activity" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (act(); as a) {
      <ui-page-header
        [title]="a.name"
        [description]="label(a.type) + ' · ' + a.year_name"
        [breadcrumbs]="[{ label: 'Activities', link: '/activities' }, { label: a.name }]"
      >
        @if (canManage) {
          @if (a.status === 'active') {
            <button uiButton variant="outline" icon="pencil" (click)="edit(a)">Edit</button>
            <button uiButton variant="outline" (click)="archive(a, true)">Archive</button>
          } @else {
            <button uiButton variant="outline" (click)="archive(a, false)">Restore</button>
          }
          @if (!a.member_count && !members()?.length) {
            <button uiButton variant="ghost" icon="trash" (click)="remove(a)">Delete</button>
          }
        }
      </ui-page-header>

      @if (a.status === 'archived') {
        <div class="mb-4 rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning" role="status">
          This activity is archived. Restore it to change it or add members.
        </div>
      }

      <div class="grid gap-4 lg:grid-cols-3">
        <ui-card>
          <h2 class="mb-3 text-sm font-semibold text-fg">Details</h2>
          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt class="text-fg-muted">In charge</dt>
            <dd data-testid="activity-incharge">{{ a.incharge_name || '—' }}</dd>
            <dt class="text-fg-muted">Venue</dt>
            <dd>{{ a.venue || '—' }}</dd>
            <dt class="text-fg-muted">Meets</dt>
            <dd data-testid="activity-schedule">{{ when(a) || 'No fixed meetings' }}</dd>
            <dt class="text-fg-muted">Members</dt>
            <dd class="tabular-nums" data-testid="activity-count">
              {{ a.member_count }}{{ a.capacity !== null ? ' of ' + a.capacity : '' }}
            </dd>
            <dt class="text-fg-muted">Fee</dt>
            <dd>{{ a.fee_minor ? (a.fee_minor | money) : 'Free' }}</dd>
          </dl>
          @if (a.description) {
            <p class="mt-3 text-sm whitespace-pre-line text-fg-muted">{{ a.description }}</p>
          }
        </ui-card>

        <ui-card flush class="lg:col-span-2">
          <div class="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
            <h2 class="flex-1 text-sm font-semibold text-fg">Members</h2>
            <label class="flex items-center gap-2 text-sm text-fg-muted">
              <input
                type="checkbox"
                uiCheckbox
                [ngModel]="former()"
                (ngModelChange)="former.set($event)"
              />
              Show former
            </label>
            @if (a.can_manage_members && a.status === 'active') {
              <button uiButton size="sm" icon="user-plus" [disabled]="full()" (click)="join(a)">
                Add members
              </button>
            }
          </div>
          @if (membersError(); as err) {
            <ui-empty-state icon="circle-alert" title="Couldn't load members" [description]="err">
              <button uiButton variant="outline" (click)="loadMembers()">Try again</button>
            </ui-empty-state>
          } @else if (members() === null) {
            <div class="p-4"><ui-skeleton class="h-24" /></div>
          } @else if (!members()!.length) {
            <ui-empty-state
              icon="users"
              title="No members yet"
              description="Students appear here once they join."
            />
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-border text-left text-xs text-fg-muted">
                    <th class="px-4 py-2.5 font-medium">Student</th>
                    <th class="px-4 py-2.5 font-medium">Role</th>
                    <th class="px-4 py-2.5 font-medium">Joined</th>
                    <th class="px-4 py-2.5 font-medium">Invoice</th>
                    <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (m of members(); track m.id) {
                    <tr [attr.data-testid]="'member-' + m.student_name">
                      <td class="px-4 py-3">
                        <div class="font-medium text-fg">{{ m.student_name }}</div>
                        <div class="text-xs text-fg-muted tabular-nums">
                          {{ m.admission_no }} · {{ m.class_name }}
                        </div>
                      </td>
                      <td class="px-4 py-3">{{ m.role || '—' }}</td>
                      <td class="px-4 py-3 whitespace-nowrap tabular-nums">
                        {{ m.joined_on | date: 'd MMM y' }}
                        @if (m.left_on) {
                          <ui-badge class="ml-1">Left {{ m.left_on | date: 'd MMM' }}</ui-badge>
                        }
                      </td>
                      <td class="px-4 py-3 tabular-nums">{{ m.invoice_no || '—' }}</td>
                      <td class="px-4 py-3 text-right whitespace-nowrap">
                        @if (a.can_manage_members && a.status === 'active' && !m.left_on) {
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            [attr.aria-label]="'Change role of ' + m.student_name"
                            (click)="role(m)"
                          >
                            Role
                          </button>
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            [attr.aria-label]="'Mark ' + m.student_name + ' as left'"
                            (click)="leave(m)"
                          >
                            Left
                          </button>
                          @if (!m.invoice_id) {
                            <button
                              uiButton
                              variant="ghost"
                              size="sm"
                              icon="trash"
                              [attr.aria-label]="'Remove ' + m.student_name"
                              (click)="removeMember(m)"
                            ></button>
                          }
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </ui-card>
      </div>
    } @else {
      <ui-page-header
        title="Activity"
        [breadcrumbs]="[{ label: 'Activities', link: '/activities' }, { label: 'Activity' }]"
      />
      <div class="grid gap-4 lg:grid-cols-3">
        <ui-skeleton class="h-48" />
        <ui-skeleton class="h-48 lg:col-span-2" />
      </div>
    }
  `,
})
export class ActivityPage {
  readonly id = input.required<string>();
  private readonly api = inject(ActivitiesApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly canManage = inject(AuthService).canAny(MANAGE);
  protected readonly label = typeLabel;
  protected readonly act = signal<Activity | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly members = signal<Member[] | null>(null);
  protected readonly membersError = signal<string | null>(null);
  protected readonly former = signal(false);
  protected readonly full = computed(() => {
    const a = this.act();
    return !!a && a.capacity !== null && a.member_count >= a.capacity;
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
    effect(() => {
      this.former();
      untracked(() => void this.loadMembers());
    });
  }

  protected when(a: Activity): string {
    return scheduleText(a.schedule);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.act.set(null);
    try {
      this.act.set(await firstValueFrom(this.api.get(this.id())));
    } catch (e) {
      this.error.set(aError(e));
    }
  }

  async loadMembers(): Promise<void> {
    this.membersError.set(null);
    this.members.set(null);
    try {
      this.members.set(await firstValueFrom(this.api.members(this.id(), this.former())));
    } catch (e) {
      this.membersError.set(aError(e));
    }
  }

  /** Re-reads the activity (member count) and the member list after a change. */
  private async refresh(): Promise<void> {
    try {
      this.act.set(await firstValueFrom(this.api.get(this.id())));
    } catch {
      /* the old header stays */
    }
    await this.loadMembers();
  }

  private async run(fn: () => Promise<unknown>, done: string): Promise<void> {
    try {
      await fn();
      this.toast.success(done);
      await this.refresh();
    } catch (e) {
      this.toast.error('Couldn’t do that', aError(e));
    }
  }

  protected edit(a: Activity): void {
    this.drawer
      .open<Activity, ActivityFormData>(ActivityDrawer, {
        activity: a,
        yearId: a.academic_year_id,
        save: (input) => firstValueFrom(this.api.update(a.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.act.set(saved);
        this.toast.success('Saved');
      });
  }

  protected async archive(a: Activity, archived: boolean): Promise<void> {
    if (archived) {
      const ok = await this.dialog.confirm({
        title: `Archive ${a.name}?`,
        message: 'It leaves the activity list and nobody can join. Members and their history stay.',
        confirmText: 'Archive',
      });
      if (!ok) return;
    }
    try {
      this.act.set(await firstValueFrom(this.api.setArchived(a.id, archived)));
      this.toast.success(archived ? 'Activity archived' : 'Activity restored');
    } catch (e) {
      this.toast.error('Couldn’t do that', aError(e));
    }
  }

  protected async remove(a: Activity): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${a.name}?`,
      message: 'Use this for activities added by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(a.id));
      this.toast.success('Activity deleted');
      void this.router.navigate(['/activities']);
    } catch (e) {
      this.toast.error('Couldn’t delete it', aError(e));
    }
  }

  protected join(a: Activity): void {
    this.drawer
      .open<{ added: number; billed: number }, JoinFormData>(JoinDrawer, {
        activity: a,
        canWaive: this.canManage,
        save: (input) => firstValueFrom(this.api.join(a.id, input)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(
          r.added === 1 ? 'Member added' : `${r.added} members added`,
          r.billed ? `${r.billed} billed` : undefined,
        );
        void this.refresh();
      });
  }

  protected role(m: Member): void {
    this.drawer
      .open<boolean, RoleFormData>(RoleDrawer, {
        name: m.student_name,
        role: m.role,
        save: (role) => firstValueFrom(this.api.setRole(m.id, role)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Role saved');
        void this.loadMembers();
      });
  }

  protected async leave(m: Member): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `${m.student_name} has left?`,
      message: 'They stay in the history as a former member. Any fee already billed is kept.',
      confirmText: 'Mark as left',
    });
    if (ok) void this.run(() => firstValueFrom(this.api.leave(m.id)), 'Marked as left');
  }

  protected async removeMember(m: Member): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove ${m.student_name}?`,
      message: 'Use this for students added by mistake.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (ok) void this.run(() => firstValueFrom(this.api.removeMember(m.id)), 'Member removed');
  }
}
