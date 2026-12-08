import { CdkMenuTrigger } from '@angular/cdk/menu';
import { TitleCasePipe } from '@angular/common';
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
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TenantContext } from '../../../core/auth/tenant-context';
import {
  DOCUMENT_TYPE_LABEL,
  fileSize,
  type DocumentType,
} from '../../../core/files/document-types';
import {
  DocumentUploadDrawer,
  type DocumentUploadData,
} from '../../../core/files/document-upload.drawer';
import { FileUploadService } from '../../../core/files/file-upload.service';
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
  UiCardHeader,
  UiEmptyState,
  UiIcon,
  UiMenu,
  UiMenuItem,
  UiPageHeader,
  UiSkeleton,
  UiTabs,
  formatDate,
  statusTone,
  todayIso,
  type TabItem,
} from '../../../shared/ui';
import { GuardianDrawer, type GuardianDrawerData } from '../components/guardian.drawer';
import { PlacementDrawer, type PlacementData } from '../components/placement.drawer';
import { StudentEditDrawer, type StudentEditData } from '../components/student-edit.drawer';
import { StudentStore } from '../data-access/student.store';
import {
  StudentsApi,
  type StudentAttendanceSummary,
  type StudentFeeBalance,
  type StudentResultSummary,
} from '../data-access/students.api';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  ACHIEVEMENT_LEVEL_LABEL,
  RELATIONSHIP_LABEL,
  STATUS_LABEL,
  STUDENT_ERRORS,
  ageOn,
  type GuardianDraft,
  type GuardianLink,
  type HealthAlert,
  type StudentAchievement,
  type StudentDocument,
} from '../data-access/students.models';

/** /students/:id — the student 360° view. */
import { CustomFieldsApi, customText } from '../../../shared/custom-fields';
@Component({
  selector: 'app-student-detail-page',
  imports: [
    CdkMenuTrigger,
    MoneyPipe,
    HasPermissionDirective,
    TitleCasePipe,
    RouterLink,
    UiAvatar,
    UiBadge,
    UiButton,
    UiCard,
    UiCardHeader,
    UiEmptyState,
    UiIcon,
    UiMenu,
    UiMenuItem,
    UiPageHeader,
    UiSkeleton,
    UiTabs,
  ],
  providers: [StudentStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = store.student();
    <ui-page-header
      [title]="s?.full_name ?? 'Student'"
      [breadcrumbs]="[{ label: 'Students', link: '/students' }, { label: s?.full_name ?? '…' }]"
    >
      @if (s) {
        <a
          uiButton
          variant="outline"
          icon="message-square"
          routerLink="/messages"
          [queryParams]="{ student: s.id, name: s.full_name }"
          *hasPermission="'comms.message.send'"
          >Message guardians</a
        >
      }
    </ui-page-header>

    @if (store.error() && !s) {
      <ui-card>
        <ui-empty-state
          [icon]="store.notFound() ? 'search' : 'circle-alert'"
          [title]="store.notFound() ? 'Student not found' : 'Couldn’t load the student'"
          [description]="
            store.notFound()
              ? 'They may have been archived, or belong to a branch you can’t see.'
              : store.error()!
          "
        >
          @if (store.notFound()) {
            <a uiButton variant="outline" routerLink="/students">Back to students</a>
          } @else {
            <button uiButton variant="outline" (click)="store.load(id())">Try again</button>
          }
        </ui-empty-state>
      </ui-card>
    } @else if (!s) {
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
      @let e = store.enrollment();
      <!-- Header -->
      <ui-card class="mb-4">
        <div class="flex flex-wrap items-center gap-4">
          <ui-avatar [name]="s.full_name" [size]="56" />
          <div class="min-w-48 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-lg font-semibold text-fg">{{ s.full_name }}</h2>
              <ui-badge [tone]="tone(s.status)" dot>{{ statusLabel[s.status] }}</ui-badge>
            </div>
            <p class="mt-0.5 text-sm text-fg-muted">
              {{ s.admission_no }}
              @if (e) {
                · {{ e.class_name }}{{ e.section_name ? ' ' + e.section_name : ''
                }}{{ e.roll_no ? ' · Roll ' + e.roll_no : '' }}
                @if (e.academic_year_id !== ctx.academicYearId()) {
                  ({{ e.academic_year_name }})
                }
              } @else {
                · Not enrolled
              }
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            @if (canUpdate() && s.status === 'active') {
              <button uiButton variant="outline" icon="school" (click)="openPlacement()">
                {{ currentYearEnrollment() ? 'Change section' : 'Enroll' }}
              </button>
              <button uiButton variant="outline" icon="pencil" (click)="edit()">Edit</button>
            }
            @if (canArchive()) {
              <button
                uiButton
                variant="ghost"
                size="icon"
                icon="ellipsis"
                aria-label="More actions"
                [cdkMenuTriggerFor]="more"
              ></button>
              <ng-template #more>
                <ui-menu>
                  <button uiMenuItem icon="trash" tone="danger" (cdkMenuItemTriggered)="archive()">
                    Archive student
                  </button>
                </ui-menu>
              </ng-template>
            }
          </div>
        </div>
        @if (alert(); as a) {
          <div
            role="note"
            data-testid="health-alert"
            class="mt-4 flex gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger"
          >
            <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />
            <div class="flex-1">
              @if (a.allergies.length) {
                <div><b class="font-medium">Allergies:</b> {{ a.allergies.join(', ') }}</div>
              }
              @if (a.conditions.length) {
                <div><b class="font-medium">Conditions:</b> {{ a.conditions.join(', ') }}</div>
              }
              @if (a.medications) {
                <div><b class="font-medium">Medication:</b> {{ a.medications }}</div>
              }
            </div>
            <a
              *hasPermission="healthPerms"
              class="shrink-0 font-medium underline"
              [routerLink]="['/health/students', s.id]"
              >Health record</a
            >
          </div>
        }
        @if (s.medical_notes) {
          <div class="mt-4 flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
            <ui-icon name="warning" [size]="16" class="mt-0.5 shrink-0" />
            <span><b class="font-medium">Medical:</b> {{ s.medical_notes }}</span>
          </div>
        }
      </ui-card>

      <ui-tabs class="mb-4" [tabs]="tabs()" [(active)]="tab" />

      @switch (tab()) {
        @case ('overview') {
          <div class="grid gap-4 lg:grid-cols-2">
            <ui-card>
              <ui-card-header title="Personal details" />
              <dl class="grid grid-cols-[9rem_1fr] gap-y-2.5 text-sm">
                <dt class="text-fg-muted">Date of birth</dt>
                <dd class="text-fg">
                  {{ s.dob ? fmt(s.dob) : '—' }}{{ age() !== null ? ' (' + age() + ' yrs)' : '' }}
                </dd>
                <dt class="text-fg-muted">Gender</dt>
                <dd class="text-fg capitalize">{{ s.gender }}</dd>
                <dt class="text-fg-muted">Blood group</dt>
                <dd class="text-fg">{{ s.blood_group ?? '—' }}</dd>
                <dt class="text-fg-muted">B-Form / ID</dt>
                <dd class="text-fg">{{ s.national_id ?? '—' }}</dd>
                <dt class="text-fg-muted">Religion</dt>
                <dd class="text-fg">{{ s.religion ?? '—' }}</dd>
                <dt class="text-fg-muted">Category</dt>
                <dd class="text-fg">{{ s.category ?? '—' }}</dd>
                <dt class="text-fg-muted">Admitted</dt>
                <dd class="text-fg">{{ s.admission_date ? fmt(s.admission_date) : '—' }}</dd>
                <dt class="text-fg-muted">Previous school</dt>
                <dd class="text-fg">{{ s.previous_school ?? '—' }}</dd>
                @for (f of customDefs(); track f.key) {
                  @let v = customText(f, s.custom_fields?.[f.key]);
                  <dt class="text-fg-muted">{{ f.label }}</dt>
                  <dd class="break-words" [class.text-fg]="v" [class.text-fg-subtle]="!v">
                    {{ v || '—' }}
                  </dd>
                }
              </dl>
            </ui-card>
            <ui-card>
              <ui-card-header title="Contact" />
              @if (store.primary(); as g) {
                <div class="flex items-center gap-3">
                  <ui-avatar [name]="g.full_name" [size]="40" />
                  <div class="min-w-0">
                    <p class="font-medium text-fg">
                      {{ g.full_name }}
                      <span class="font-normal text-fg-muted"
                        >· {{ relLabel[g.relationship] }}</span
                      >
                    </p>
                    <p class="text-sm text-fg-muted">
                      <a class="hover:text-fg hover:underline" [href]="'tel:' + g.phone">{{
                        g.phone
                      }}</a>
                      {{ g.email ? ' · ' + g.email : '' }}
                    </p>
                  </div>
                </div>
              } @else {
                <p class="text-sm text-fg-subtle">No primary contact.</p>
              }
              <p class="mt-4 text-sm text-fg-muted">Address</p>
              <p class="text-sm text-fg">{{ address() || '—' }}</p>
            </ui-card>
            @if (canAttendance() || canFees() || canResults()) {
              <div class="grid gap-4 sm:grid-cols-2 lg:col-span-2 xl:grid-cols-3">
                @if (canAttendance()) {
                  <ui-card>
                    <ui-card-header title="Attendance" subtitle="This academic year" />
                    @if (attendance() === undefined) {
                      <ui-skeleton class="h-16 w-full" />
                    } @else if (attendance(); as a) {
                      <p class="text-3xl font-semibold text-fg tabular-nums">
                        {{ a.percentage === null ? '—' : a.percentage + '%' }}
                      </p>
                      <p class="mt-1 text-sm text-fg-muted">
                        {{ a.counts.present }} present · {{ a.counts.absent }} absent ·
                        {{ a.counts.late }} late
                        <span class="text-fg-subtle">of {{ a.counts.total }} days</span>
                      </p>
                    } @else {
                      <p class="text-sm text-fg-muted">No attendance marked yet.</p>
                    }
                    <a
                      class="mt-3 inline-block text-sm font-medium text-primary-700 hover:underline"
                      [routerLink]="['/attendance/students', s.id]"
                    >
                      Day-by-day attendance
                    </a>
                  </ui-card>
                }
                @if (canFees()) {
                  <ui-card>
                    <ui-card-header title="Fees" subtitle="Balance on the family account" />
                    @if (fees() === undefined) {
                      <ui-skeleton class="h-16 w-full" />
                    } @else if (fees(); as f) {
                      <p
                        class="text-3xl font-semibold tabular-nums"
                        [class.text-danger]="f.balance_minor > 0"
                        [class.text-fg]="f.balance_minor <= 0"
                      >
                        {{ (f.balance_minor > 0 ? f.balance_minor : 0) | money }}
                      </p>
                      <p class="mt-1 text-sm text-fg-muted">
                        @if (f.balance_minor > 0) {
                          Due now
                        } @else if (f.balance_minor < 0) {
                          {{ -f.balance_minor | money }} paid in advance
                        } @else {
                          All fees paid
                        }
                      </p>
                    } @else {
                      <p class="text-sm text-fg-muted">No fee records yet.</p>
                    }
                    <a
                      class="mt-3 inline-block text-sm font-medium text-primary-700 hover:underline"
                      [routerLink]="['/fees/ledger', s.id]"
                    >
                      Fee statement
                    </a>
                  </ui-card>
                }
                @if (canResults()) {
                  <ui-card>
                    <ui-card-header title="Results" subtitle="Latest published result" />
                    @if (results() === undefined) {
                      <ui-skeleton class="h-16 w-full" />
                    } @else if (results()?.[0]; as r) {
                      <p class="text-3xl font-semibold text-fg tabular-nums">
                        {{ r.percentage === null ? '—' : r.percentage + '%' }}
                        @if (r.grade) {
                          <span class="ml-1 text-lg font-medium text-fg-muted">{{ r.grade }}</span>
                        }
                      </p>
                      <p class="mt-1 text-sm text-fg-muted">
                        {{ r.title }}{{ r.section_rank ? ' · Position ' + r.section_rank : '' }}
                      </p>
                      <a
                        class="mt-3 inline-block text-sm font-medium text-primary-700 hover:underline"
                        [routerLink]="['/exams/report-cards', r.id]"
                      >
                        Report card
                      </a>
                      <a
                        class="mt-3 ml-4 inline-block text-sm font-medium text-primary-700 hover:underline"
                        [routerLink]="['/exams/transcripts', s.id]"
                      >
                        Transcript
                      </a>
                    } @else {
                      <p class="text-sm text-fg-muted">No published results yet.</p>
                    }
                  </ui-card>
                }
              </div>
            }
          </div>
        }
        @case ('guardians') {
          <ui-card flush>
            <ui-card-header
              class="px-5 pt-5"
              title="Parents & guardians"
              subtitle="Who to call, who pays, who may pick up."
            >
              <button
                uiButton
                variant="outline"
                size="sm"
                icon="user-plus"
                *hasPermission="'students.guardian.manage'"
                (click)="openGuardian(null)"
              >
                Add guardian
              </button>
            </ui-card-header>
            <ul class="divide-y divide-border">
              @for (g of s.guardians; track g.guardian_id) {
                <li class="flex flex-wrap items-center gap-3 px-5 py-3">
                  <ui-avatar [name]="g.full_name" [size]="36" />
                  <div class="min-w-0 flex-1">
                    <p class="font-medium text-fg">
                      {{ g.full_name }}
                      <span class="font-normal text-fg-muted"
                        >· {{ relLabel[g.relationship] }}</span
                      >
                    </p>
                    <p class="text-sm text-fg-muted">
                      {{ g.phone }}{{ g.email ? ' · ' + g.email : '' }}
                    </p>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    @if (g.is_primary_contact) {
                      <ui-badge tone="primary">Primary</ui-badge>
                    }
                    @if (g.is_fee_payer) {
                      <ui-badge tone="success">Pays fees</ui-badge>
                    }
                    @if (g.can_pickup) {
                      <ui-badge>Pick-up</ui-badge>
                    }
                    @if (g.portal_status === 'active') {
                      <ui-badge tone="info">Portal access</ui-badge>
                    } @else if (g.portal_status === 'invited') {
                      <ui-badge tone="warning">Portal invite sent</ui-badge>
                    }
                  </div>
                  @if (canGuardians()) {
                    <button
                      uiButton
                      variant="ghost"
                      size="icon"
                      icon="ellipsis"
                      [attr.aria-label]="'Actions for ' + g.full_name"
                      [cdkMenuTriggerFor]="gm"
                    ></button>
                    <ng-template #gm>
                      <ui-menu>
                        <button uiMenuItem icon="pencil" (cdkMenuItemTriggered)="openGuardian(g)">
                          Edit relationship
                        </button>
                        @if (g.portal_status !== 'active' && g.portal_status !== 'suspended') {
                          <button uiMenuItem icon="send" (cdkMenuItemTriggered)="invitePortal(g)">
                            {{
                              g.portal_status === 'invited'
                                ? 'Resend portal invite'
                                : 'Invite to parent portal'
                            }}
                          </button>
                        }
                        <button
                          uiMenuItem
                          icon="trash"
                          tone="danger"
                          (cdkMenuItemTriggered)="unlink(g)"
                        >
                          Remove from student
                        </button>
                      </ui-menu>
                    </ng-template>
                  }
                </li>
              } @empty {
                <li>
                  <ui-empty-state
                    icon="users"
                    title="No guardians"
                    description="Add a parent so the school can reach the family."
                  />
                </li>
              }
            </ul>
          </ui-card>
        }
        @case ('history') {
          <ui-card flush>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead class="bg-surface-2 text-xs text-fg-muted">
                  <tr>
                    <th class="px-5 py-2 text-left font-medium">Year</th>
                    <th class="px-3 py-2 text-left font-medium">Class</th>
                    <th class="px-3 py-2 text-left font-medium">Roll</th>
                    <th class="px-3 py-2 text-left font-medium">Enrolled</th>
                    <th class="px-3 py-2 text-left font-medium">Status</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-border">
                  @for (en of s.enrollments; track en.id) {
                    <tr>
                      <td class="px-5 py-2.5 font-medium text-fg">{{ en.academic_year_name }}</td>
                      <td class="px-3 py-2.5 text-fg">
                        {{ en.class_name }}{{ en.section_name ? ' · ' + en.section_name : '' }}
                      </td>
                      <td class="px-3 py-2.5 text-fg">{{ en.roll_no ?? '—' }}</td>
                      <td class="px-3 py-2.5 text-fg-muted">
                        {{ en.enrolled_on ? fmt(en.enrolled_on) : '—' }}
                      </td>
                      <td class="px-3 py-2.5">
                        <ui-badge [tone]="tone(en.status)" dot>{{
                          en.status | titlecase
                        }}</ui-badge>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="5">
                        <ui-empty-state
                          icon="school"
                          title="Never enrolled"
                          description="Enroll the student in a class for this year."
                        />
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </ui-card>
        }
        @case ('documents') {
          <ui-card flush>
            <ui-card-header
              class="px-5 pt-5"
              title="Documents"
              subtitle="Birth certificate, B-form, previous school records and other papers."
            >
              <button
                uiButton
                variant="outline"
                size="sm"
                icon="upload"
                *hasPermission="'students.student.update'"
                (click)="uploadDocument()"
              >
                Upload document
              </button>
            </ui-card-header>
            @if (store.docsLoading() && !store.documents().length) {
              <div class="flex flex-col gap-3 px-5 py-4" aria-busy="true">
                @for (i of [1, 2]; track i) {
                  <ui-skeleton class="h-10 w-full" />
                }
              </div>
            } @else if (store.docsError(); as err) {
              <ui-empty-state
                icon="circle-alert"
                title="Couldn’t load documents"
                [description]="err"
              >
                <button uiButton variant="outline" size="sm" (click)="store.loadDocuments()">
                  Try again
                </button>
              </ui-empty-state>
            } @else {
              <ul class="divide-y divide-border">
                @for (d of store.documents(); track d.id) {
                  <li class="flex flex-wrap items-center gap-3 px-5 py-3">
                    <span
                      class="flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-muted"
                    >
                      <ui-icon
                        [name]="d.mime.startsWith('image/') ? 'image' : 'file-text'"
                        [size]="18"
                      />
                    </span>
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-fg">{{ docLabel[d.type] }}</p>
                      <p class="truncate text-xs text-fg-muted">
                        {{ d.file_name }} · {{ size(d.size_bytes) }} ·
                        {{ fmt(d.created_at.slice(0, 10)) }}
                      </p>
                    </div>
                    @if (d.verified_at) {
                      <ui-badge
                        tone="success"
                        dot
                        [attr.title]="
                          'Verified ' +
                          fmt(d.verified_at.slice(0, 10)) +
                          (d.verified_by_name ? ' by ' + d.verified_by_name : '')
                        "
                        >Verified</ui-badge
                      >
                    } @else {
                      <ui-badge tone="neutral" dot>Not verified</ui-badge>
                    }
                    <div class="flex items-center gap-1">
                      <button
                        uiButton
                        variant="ghost"
                        size="icon"
                        icon="download"
                        [attr.aria-label]="'Download ' + d.file_name"
                        (click)="download(d)"
                      ></button>
                      @if (canUpdate()) {
                        @if (!d.verified_at) {
                          <button uiButton variant="ghost" size="sm" (click)="verify(d)">
                            Mark verified
                          </button>
                        }
                        <button
                          uiButton
                          variant="ghost"
                          size="icon"
                          icon="trash"
                          [attr.aria-label]="'Remove ' + docLabel[d.type]"
                          (click)="removeDocument(d)"
                        ></button>
                      }
                    </div>
                  </li>
                } @empty {
                  <li>
                    <ui-empty-state
                      icon="file-text"
                      title="No documents yet"
                      description="Upload copies of the birth certificate, B-form or previous school records."
                    />
                  </li>
                }
              </ul>
            }
          </ui-card>
        }
        @case ('achievements') {
          <ui-card flush>
            @if (achievements() === null) {
              <div class="p-5"><ui-skeleton class="h-20" /></div>
            } @else {
              <ul class="divide-y divide-border">
                @for (a of achievements(); track a.id) {
                  <li
                    class="flex items-center gap-3 px-5 py-3"
                    [attr.data-testid]="'profile-achievement-' + a.title"
                  >
                    <ui-icon name="trophy" [size]="18" class="shrink-0 text-warning" />
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-fg">
                        {{ a.title }}
                        @if (a.position) {
                          <span class="text-fg-muted">· {{ a.position }}</span>
                        }
                      </p>
                      <p class="text-xs text-fg-muted">
                        {{ fmt(a.achieved_on) }} · {{ a.year_name }}
                        @if (a.event_title) {
                          · {{ a.event_title }}
                        }
                      </p>
                    </div>
                    <ui-badge>{{ levelLabel[a.level] ?? a.level }}</ui-badge>
                  </li>
                } @empty {
                  <li>
                    <ui-empty-state
                      icon="award"
                      title="No achievements yet"
                      description="Prizes and results recorded under Achievements show up here."
                    />
                  </li>
                }
              </ul>
            }
          </ui-card>
        }
        @case ('siblings') {
          <ui-card flush>
            <ul class="divide-y divide-border">
              @for (sib of s.siblings; track sib.id) {
                <li>
                  <a
                    [routerLink]="['/students', sib.id]"
                    class="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-2"
                  >
                    <ui-avatar [name]="sib.full_name" [size]="32" />
                    <div class="min-w-0 flex-1">
                      <p class="font-medium text-fg">{{ sib.full_name }}</p>
                      <p class="text-xs text-fg-muted">{{ sib.admission_no }}</p>
                    </div>
                    <ui-badge [tone]="tone(sib.status)" dot>{{ statusLabel[sib.status] }}</ui-badge>
                    <ui-icon name="chevron-right" [size]="16" class="text-fg-subtle" />
                  </a>
                </li>
              } @empty {
                <li>
                  <ui-empty-state
                    icon="users"
                    title="No siblings on file"
                    description="Students who share a guardian show up here."
                  />
                </li>
              }
            </ul>
          </ui-card>
        }
      }
    }
  `,
})
export class StudentDetailPage {
  /** Route param (component input binding). */
  readonly id = input.required<string>();

  protected readonly store = inject(StudentStore);
  /** The school's custom student fields (D093), shown with the personal details. */
  protected readonly customDefs = toSignal(
    inject(CustomFieldsApi)
      .active('student')
      .pipe(catchError(() => of([]))),
    { initialValue: [] },
  );
  protected readonly customText = customText;
  protected readonly ctx = inject(TenantContext);
  private readonly auth = inject(AuthService);
  private readonly drawers = inject(DrawerService);
  private readonly dialogs = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly files = inject(FileUploadService);

  protected readonly statusLabel = STATUS_LABEL;
  protected readonly relLabel = RELATIONSHIP_LABEL;
  protected readonly tone = statusTone;
  protected readonly fmt = formatDate;
  protected readonly tab = signal('overview');

  protected readonly canUpdate = computed(() => this.auth.can('students.student.update'));
  protected readonly canArchive = computed(() => this.auth.can('students.student.delete'));
  protected readonly canGuardians = computed(() => this.auth.can('students.guardian.manage'));
  protected readonly age = computed(() => ageOn(this.store.student()?.dob ?? null, todayIso()));
  protected readonly address = computed(() => {
    const a = this.store.student()?.address;
    return [a?.line1, a?.city].filter(Boolean).join(', ');
  });
  protected readonly currentYearEnrollment = computed(() => {
    const e = this.store.enrollment();
    return e && e.academic_year_id === this.ctx.academicYearId() ? e : null;
  });
  protected readonly tabs = computed<TabItem[]>(() => {
    const s = this.store.student();
    return [
      { id: 'overview', label: 'Overview' },
      { id: 'guardians', label: 'Guardians', count: s?.guardians.length },
      { id: 'history', label: 'Enrollment history', count: s?.enrollments.length },
      { id: 'siblings', label: 'Siblings', count: s?.siblings.length },
      { id: 'achievements', label: 'Achievements', count: this.achievements()?.length },
      {
        id: 'documents',
        label: 'Documents',
        count: this.docsLoaded() ? this.store.documents().length : undefined,
      },
    ];
  });

  /** Student id whose documents are loaded (the tab loads them on first open). */
  private readonly docsFor = signal<string | null>(null);
  private readonly api = inject(StudentsApi);
  protected readonly healthPerms = ['welfare.health.view', 'welfare.health.manage'];
  protected readonly alert = signal<HealthAlert | null>(null);
  /** Null while loading; empty when none (or the caller can't see them). */
  protected readonly achievements = signal<StudentAchievement[] | null>(null);
  /** Profile summaries from other modules: undefined while loading, null when there is nothing to show. */
  protected readonly attendance = signal<StudentAttendanceSummary | null | undefined>(undefined);
  protected readonly fees = signal<StudentFeeBalance | null | undefined>(undefined);
  protected readonly results = signal<StudentResultSummary[] | null | undefined>(undefined);
  protected readonly canAttendance = computed(() =>
    this.auth.canAny([
      'attendance.student.view',
      'attendance.student.manage',
      'attendance.section.update',
    ]),
  );
  protected readonly canFees = computed(() =>
    this.auth.canAny(['fees.invoice.view', 'fees.payment.create']),
  );
  protected readonly canResults = computed(() =>
    this.auth.canAny(['exams.results.view', 'exams.results.manage']),
  );
  protected readonly levelLabel = ACHIEVEMENT_LEVEL_LABEL;
  protected readonly docsLoaded = computed(() => this.docsFor() === this.store.student()?.id);
  protected readonly docLabel = DOCUMENT_TYPE_LABEL;
  protected readonly size = fileSize;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.tab.set('overview');
        void this.store.load(id);
        this.alert.set(null);
        this.achievements.set(null);
        this.api.achievements(id).subscribe({
          next: (list) => this.id() === id && this.achievements.set(list),
          error: () => this.id() === id && this.achievements.set([]),
        });
        this.loadSummaries(id);
        this.api.healthAlert(id).subscribe({
          next: (a) => this.alert.set(a.has_alert && this.id() === id ? a : null),
          error: () => this.alert.set(null),
        });
      });
    });
    effect(() => {
      const id = this.store.student()?.id;
      if (this.tab() !== 'documents' || !id || this.docsFor() === id) return;
      untracked(() => {
        this.docsFor.set(id);
        void this.store.loadDocuments();
      });
    });
  }

  /** Attendance, fees and results for the overview, each only if the user may see it. */
  private loadSummaries(id: string): void {
    const mine = () => this.id() === id;
    this.attendance.set(undefined);
    this.fees.set(undefined);
    this.results.set(undefined);
    if (this.canAttendance()) {
      this.api.attendanceSummary(id, this.ctx.academicYearId() ?? undefined).subscribe({
        next: (a) => mine() && this.attendance.set(a && a.counts.total > 0 ? a : null),
        error: () => mine() && this.attendance.set(null),
      });
    }
    if (this.canFees()) {
      this.api.feeBalance(id).subscribe({
        next: (f) => mine() && this.fees.set(f && f.entries.length ? f : null),
        error: () => mine() && this.fees.set(null),
      });
    }
    if (this.canResults()) {
      this.api.results(id).subscribe({
        next: (r) => mine() && this.results.set(r),
        error: () => mine() && this.results.set([]),
      });
    }
  }

  protected uploadDocument(): void {
    const data: DocumentUploadData = {
      subject: this.store.student()!.full_name,
      ownerType: 'student_document',
      attach: (type, fileId, file) => this.store.addDocument(type as DocumentType, fileId, file),
      errors: STUDENT_ERRORS,
    };
    this.drawers
      .open<boolean, DocumentUploadData, DocumentUploadDrawer>(DocumentUploadDrawer, data)
      .closed.subscribe((ok) => ok && this.toast.success('Document uploaded'));
  }

  protected download(d: StudentDocument): void {
    if (this.auth.isDemo()) {
      this.toast.info('Downloads open the stored file (not available in the demo).');
      return;
    }
    this.files.downloadUrl(d.file_id).subscribe({
      next: (url) => window.open(url, '_blank', 'noopener'),
      error: (e) => this.fail(e),
    });
  }

  protected async verify(d: StudentDocument): Promise<void> {
    try {
      await this.store.verifyDocument(d.id);
      this.toast.success(`${this.docLabel[d.type]} marked verified`);
    } catch (e) {
      this.fail(e);
    }
  }

  protected async removeDocument(d: StudentDocument): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Remove ${this.docLabel[d.type].toLowerCase()}?`,
      message: `${d.file_name} is detached from this student.`,
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.removeDocument(d.id);
      this.toast.success('Document removed');
    } catch (e) {
      this.fail(e);
    }
  }

  protected edit(): void {
    const data: StudentEditData = {
      student: this.store.student()!,
      save: (patch) => this.store.update(patch),
    };
    this.drawers
      .open<boolean, StudentEditData, StudentEditDrawer>(StudentEditDrawer, data, '40rem')
      .closed.subscribe((ok) => ok && this.toast.success('Student saved'));
  }

  protected async openPlacement(): Promise<void> {
    await this.store.loadLookups();
    const current = this.currentYearEnrollment();
    const data: PlacementData = {
      studentName: this.store.student()!.full_name,
      yearName: this.ctx.academicYear()?.name ?? '',
      enrollment: current,
      classes: this.store.classes(),
      sections: this.store.sections(),
      save: (classId, sectionId, roll) =>
        current
          ? this.store.placement(sectionId, roll)
          : this.store.enroll(classId, sectionId, roll),
    };
    this.drawers
      .open<boolean, PlacementData, PlacementDrawer>(PlacementDrawer, data)
      .closed.subscribe(
        (ok) => ok && this.toast.success(current ? 'Section updated' : 'Student enrolled'),
      );
  }

  protected openGuardian(link: GuardianLink | null): void {
    const s = this.store.student()!;
    const data: GuardianDrawerData = {
      link: link ?? undefined,
      exclude: s.guardians.map((g) => g.guardian_id),
      first: s.guardians.length === 0,
      save: (d: GuardianDraft) => {
        const flags = {
          relationship: d.relationship,
          is_primary_contact: d.is_primary_contact,
          is_fee_payer: d.is_fee_payer,
          can_pickup: d.can_pickup,
          lives_with: d.lives_with,
        };
        return this.store.saveGuardian(
          d.kind === 'existing' ? { id: d.guardian.id } : d.fields,
          flags,
        );
      },
    };
    this.drawers
      .open<GuardianDraft, GuardianDrawerData, GuardianDrawer>(GuardianDrawer, data)
      .closed.subscribe(
        (d) => d && this.toast.success(link ? 'Guardian updated' : 'Guardian added'),
      );
  }

  protected async invitePortal(g: GuardianLink): Promise<void> {
    try {
      const status = await this.store.invitePortal(g.guardian_id);
      this.toast.success(
        status === 'active'
          ? `${g.full_name} already has portal access`
          : `Portal invite sent to ${g.email ?? g.full_name}`,
      );
    } catch (e) {
      this.fail(e);
    }
  }

  protected async unlink(g: GuardianLink): Promise<void> {
    const ok = await this.dialogs.confirm({
      title: `Remove ${g.full_name}?`,
      message:
        'They stay on file (and linked to any siblings); only this student’s link is removed.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.unlinkGuardian(g.guardian_id);
      this.toast.success('Guardian removed');
    } catch (e) {
      this.fail(e);
    }
  }

  protected async archive(): Promise<void> {
    const s = this.store.student()!;
    const ok = await this.dialogs.confirm({
      title: `Archive ${s.full_name}?`,
      message: 'The student is hidden from lists. Records like fees and results are kept.',
      confirmText: 'Archive',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await this.store.archive();
      this.toast.success(`${s.full_name} archived`);
      void this.router.navigate(['/students']);
    } catch (e) {
      this.fail(e);
    }
  }

  private fail(e: unknown): void {
    const p = toProblem(e);
    this.toast.error(STUDENT_ERRORS[p.code] ?? p.detail ?? 'Something went wrong.');
  }
}
