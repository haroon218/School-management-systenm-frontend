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
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import {
  UiFileUpload,
  type RejectedFile,
  type UploadItem,
} from '../../../shared/ui/file-upload/file-upload';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStatCard } from '../../../shared/ui/stat-card/stat-card';
import { UiTabs, type TabItem } from '../../../shared/ui/tabs/tabs';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ConsentDrawer, type ConsentFormData } from '../components/consent.drawer';
import { EventDrawer, type EventFormData } from '../components/event.drawer';
import { ExpenseDrawer, type ExpenseFormData } from '../components/expense.drawer';
import { ParticipantsDrawer, type ParticipantsFormData } from '../components/participants.drawer';
import { RoleDrawer, type RoleFormData } from '../components/role.drawer';
import { aError } from '../data-access/activities.models';
import { EventsApi } from '../data-access/events.api';
import {
  CONSENT_LABEL,
  STATUS_LABEL,
  consentTone,
  eventTypeLabel,
  statusTone,
  type EventStatus,
  type Expense,
  type Participant,
  type Photo,
  type SchoolEvent,
} from '../data-access/events.models';

type Tab = 'people' | 'budget' | 'photos';

/** `/events/:id` — an event's details, participants and consent, spending and gallery. */
@Component({
  selector: 'app-event-page',
  imports: [
    DatePipe,
    MoneyPipe,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiFileUpload,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiTabs,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (error(); as err) {
      <ui-page-header
        title="Event"
        [breadcrumbs]="[{ label: 'Events', link: '/events' }, { label: 'Event' }]"
      />
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the event" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (ev(); as e) {
      <ui-page-header
        [title]="e.title"
        [description]="
          label(e.type) +
          ' · ' +
          (e.starts_at | date: 'EEE d MMM y, h:mm a') +
          (e.venue ? ' · ' + e.venue : '')
        "
        [breadcrumbs]="[{ label: 'Events', link: '/events' }, { label: e.title }]"
      >
        @if (e.can_manage) {
          @if (e.status === 'planned') {
            <button uiButton variant="outline" icon="pencil" (click)="edit(e)">Edit</button>
            <button uiButton variant="outline" icon="check" (click)="setStatus(e, 'completed')">
              Mark completed
            </button>
            <button uiButton variant="ghost" (click)="setStatus(e, 'cancelled')">
              Cancel event
            </button>
          } @else {
            <button uiButton variant="outline" icon="rotate-ccw" (click)="setStatus(e, 'planned')">
              Reopen
            </button>
          }
          @if (!e.student_count && !e.staff_count && !e.photo_count && !e.spent_minor) {
            <button uiButton variant="ghost" icon="trash" (click)="remove(e)">Delete</button>
          }
        }
      </ui-page-header>

      <div class="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <ui-badge [tone]="tone(e.status)" data-testid="event-status">{{
          statusLabel[e.status]
        }}</ui-badge>
        @if (e.organiser_name) {
          <span class="text-fg-muted">Organised by {{ e.organiser_name }}</span>
        }
      </div>

      <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ui-stat-card label="Students" icon="users" [value]="e.student_count" />
        <ui-stat-card label="Staff" icon="user-check" tone="info" [value]="e.staff_count" />
        @if (e.requires_consent) {
          <ui-stat-card
            label="Consent"
            icon="check"
            tone="success"
            [value]="e.consent.given + ' / ' + e.student_count"
            [hint]="e.consent.pending + ' waiting · ' + e.consent.declined + ' declined'"
            data-testid="consent-card"
          />
        } @else {
          <ui-stat-card label="Photos" icon="image" tone="info" [value]="e.photo_count" />
        }
        <ui-stat-card
          label="Spent"
          icon="wallet"
          [tone]="e.over_budget ? 'danger' : 'primary'"
          [value]="(e.spent_minor | money) ?? ''"
          [hint]="
            e.budget_minor !== null ? 'of ' + (e.budget_minor | money) + ' budget' : 'No budget set'
          "
          data-testid="spent-card"
        />
      </div>

      @if (e.description) {
        <p class="mb-4 text-sm whitespace-pre-line text-fg-muted">{{ e.description }}</p>
      }

      <ui-tabs
        class="mb-4"
        [tabs]="tabs()"
        [active]="tab()"
        (activeChange)="switch($any($event))"
      />

      @switch (tab()) {
        @case ('people') {
          @if (e.requires_consent) {
            <div
              class="mb-3 flex flex-wrap items-center gap-3 rounded-md bg-surface-2 px-3 py-2.5 text-sm"
            >
              <span class="flex-1 text-fg-muted">
                Families must give consent{{
                  e.consent_due ? ' by ' + (e.consent_due | date: 'd MMM') : ''
                }}.
                @if (e.consent_requested_at) {
                  Last asked {{ e.consent_requested_at | date: 'd MMM, h:mm a' }}.
                }
              </span>
              @if (e.can_manage && e.status === 'planned' && e.consent.pending) {
                <button uiButton size="sm" variant="outline" icon="send" (click)="askConsent(e)">
                  {{ e.consent_requested_at ? 'Remind families' : 'Ask families' }}
                </button>
              }
            </div>
          }
          <ui-card flush>
            <div class="flex items-center gap-3 border-b border-border px-4 py-3">
              <h2 class="flex-1 text-sm font-semibold text-fg">Participants</h2>
              @if (e.can_manage && e.status !== 'cancelled') {
                <button uiButton size="sm" icon="user-plus" (click)="addPeople(e)">Add</button>
              }
            </div>
            @if (peopleError(); as err) {
              <ui-empty-state
                icon="circle-alert"
                title="Couldn't load participants"
                [description]="err"
              >
                <button uiButton variant="outline" (click)="loadPeople()">Try again</button>
              </ui-empty-state>
            } @else if (people() === null) {
              <div class="p-4"><ui-skeleton class="h-24" /></div>
            } @else if (!people()!.length) {
              <ui-empty-state
                icon="users"
                title="Nobody yet"
                description="Add whole sections, students or staff."
              />
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead>
                    <tr class="border-b border-border text-left text-xs text-fg-muted">
                      <th class="px-4 py-2.5 font-medium">Name</th>
                      <th class="px-4 py-2.5 font-medium">Role</th>
                      @if (e.requires_consent) {
                        <th class="px-4 py-2.5 font-medium">Consent</th>
                      }
                      <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (p of people(); track p.id) {
                      <tr [attr.data-testid]="'person-' + p.name">
                        <td class="px-4 py-3">
                          <div class="font-medium text-fg">{{ p.name }}</div>
                          <div class="text-xs text-fg-muted">
                            {{ p.kind === 'staff' ? 'Staff' : p.code }}
                            @if (p.detail) {
                              · {{ p.detail }}
                            }
                          </div>
                        </td>
                        <td class="px-4 py-3">{{ p.role || '—' }}</td>
                        @if (e.requires_consent) {
                          <td class="px-4 py-3">
                            @if (p.consent_status; as c) {
                              <ui-badge [tone]="cTone(c)">{{ cLabel[c] }}</ui-badge>
                              @if (p.consent_note) {
                                <div class="mt-1 max-w-56 text-xs text-fg-muted">
                                  {{ p.consent_note }}
                                </div>
                              }
                            } @else {
                              <span class="text-fg-muted">—</span>
                            }
                          </td>
                        }
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          @if (e.can_manage && e.status !== 'cancelled') {
                            @if (e.requires_consent && p.kind === 'student') {
                              <button
                                uiButton
                                variant="ghost"
                                size="sm"
                                [attr.aria-label]="'Record consent for ' + p.name"
                                (click)="recordConsent(p)"
                              >
                                Consent
                              </button>
                            }
                            <button
                              uiButton
                              variant="ghost"
                              size="sm"
                              [attr.aria-label]="'Change role of ' + p.name"
                              (click)="role(p)"
                            >
                              Role
                            </button>
                            <button
                              uiButton
                              variant="ghost"
                              size="sm"
                              icon="trash"
                              [attr.aria-label]="'Remove ' + p.name"
                              (click)="removePerson(p)"
                            ></button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </ui-card>
        }
        @case ('budget') {
          <ui-card flush>
            <div class="flex items-center gap-3 border-b border-border px-4 py-3">
              <h2 class="flex-1 text-sm font-semibold text-fg">Spending</h2>
              @if (e.can_manage && e.status !== 'cancelled') {
                <button uiButton size="sm" icon="plus" (click)="addExpense(e)">
                  Record spending
                </button>
              }
            </div>
            @if (expensesError(); as err) {
              <ui-empty-state
                icon="circle-alert"
                title="Couldn't load spending"
                [description]="err"
              >
                <button uiButton variant="outline" (click)="loadExpenses()">Try again</button>
              </ui-empty-state>
            } @else if (expenses() === null) {
              <div class="p-4"><ui-skeleton class="h-24" /></div>
            } @else if (!expenses()!.length) {
              <ui-empty-state
                icon="wallet"
                title="Nothing spent yet"
                description="Record each payment to track the budget."
              />
            } @else {
              <table class="w-full text-sm">
                <tbody class="divide-y divide-border">
                  @for (x of expenses(); track x.id) {
                    <tr [attr.data-testid]="'expense-' + x.description">
                      <td class="px-4 py-3 whitespace-nowrap tabular-nums text-fg-muted">
                        {{ x.spent_on | date: 'd MMM y' }}
                      </td>
                      <td class="px-4 py-3">{{ x.description }}</td>
                      <td class="px-4 py-3 text-right tabular-nums">
                        {{ x.amount_minor | money }}
                      </td>
                      <td class="w-12 px-4 py-3 text-right">
                        @if (e.can_manage && e.status !== 'cancelled') {
                          <button
                            uiButton
                            variant="ghost"
                            size="sm"
                            icon="trash"
                            [attr.aria-label]="'Remove ' + x.description"
                            (click)="removeExpense(x)"
                          ></button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
                <tfoot>
                  <tr class="border-t border-border font-semibold">
                    <td class="px-4 py-3" colspan="2">Total</td>
                    <td
                      class="px-4 py-3 text-right tabular-nums"
                      [class.text-danger]="e.over_budget"
                    >
                      {{ e.spent_minor | money }}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            }
          </ui-card>
        }
        @case ('photos') {
          @if (e.can_manage && e.status !== 'cancelled') {
            <ui-file-upload
              class="mb-4 block"
              accept="image/jpeg,image/png,image/webp"
              multiple
              [maxBytes]="5242880"
              hint="JPEG, PNG or WebP up to 5 MB. Families of children who took part see shared photos."
              [items]="uploads()"
              (selected)="upload(e, $event)"
              (rejected)="rejected($event)"
              (remove)="dropUpload($event)"
            />
          }
          @if (photosError(); as err) {
            <ui-card>
              <ui-empty-state icon="circle-alert" title="Couldn't load photos" [description]="err">
                <button uiButton variant="outline" (click)="loadPhotos()">Try again</button>
              </ui-empty-state>
            </ui-card>
          } @else if (photos() === null) {
            <ui-skeleton class="h-40" />
          } @else if (!photos()!.length) {
            <ui-card>
              <ui-empty-state
                icon="image"
                title="No photos yet"
                description="Upload pictures from the event."
              />
            </ui-card>
          } @else {
            <ul class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              @for (ph of photos(); track ph.id) {
                <li
                  class="overflow-hidden rounded-lg border border-border bg-surface"
                  [attr.data-testid]="'photo-' + (ph.caption || ph.id)"
                >
                  <img
                    [src]="ph.url"
                    [alt]="ph.caption || 'Event photo'"
                    class="aspect-[4/3] w-full bg-surface-2 object-cover"
                    loading="lazy"
                  />
                  <div class="flex items-center gap-2 px-3 py-2 text-xs">
                    <span class="min-w-0 flex-1 truncate text-fg">{{ ph.caption || ' ' }}</span>
                    @if (!ph.shared) {
                      <ui-badge>Staff only</ui-badge>
                    }
                    @if (e.can_manage) {
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        [icon]="ph.shared ? 'eye-off' : 'eye'"
                        [attr.aria-label]="
                          (ph.shared ? 'Hide from families: ' : 'Share with families: ') +
                          (ph.caption || 'photo')
                        "
                        (click)="toggleShared(ph)"
                      ></button>
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Delete photo ' + (ph.caption || '')"
                        (click)="removePhoto(ph)"
                      ></button>
                    }
                  </div>
                </li>
              }
            </ul>
          }
        }
      }
    } @else {
      <ui-page-header
        title="Event"
        [breadcrumbs]="[{ label: 'Events', link: '/events' }, { label: 'Event' }]"
      />
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ui-skeleton class="h-24" />
        <ui-skeleton class="h-24" />
        <ui-skeleton class="h-24" />
        <ui-skeleton class="h-24" />
      </div>
    }
  `,
})
export class EventPage {
  readonly id = input.required<string>();
  private readonly api = inject(EventsApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly label = eventTypeLabel;
  protected readonly tone = statusTone;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly cTone = consentTone;
  protected readonly cLabel = CONSENT_LABEL;
  protected readonly ev = signal<SchoolEvent | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tab = signal<Tab>('people');
  protected readonly people = signal<Participant[] | null>(null);
  protected readonly peopleError = signal<string | null>(null);
  protected readonly expenses = signal<Expense[] | null>(null);
  protected readonly expensesError = signal<string | null>(null);
  protected readonly photos = signal<Photo[] | null>(null);
  protected readonly photosError = signal<string | null>(null);
  protected readonly uploads = signal<UploadItem[]>([]);
  protected readonly tabs = computed<TabItem[]>(() => {
    const e = this.ev();
    return [
      {
        id: 'people',
        label: 'Participants',
        count: e ? e.student_count + e.staff_count : undefined,
      },
      { id: 'budget', label: 'Budget' },
      { id: 'photos', label: 'Photos', count: e?.photo_count },
    ];
  });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        void this.load();
        this.switch(this.tab(), true);
      });
    });
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.ev.set(null);
    try {
      this.ev.set(await firstValueFrom(this.api.get(this.id())));
    } catch (e) {
      this.error.set(aError(e));
    }
  }

  private async refreshEvent(): Promise<void> {
    try {
      this.ev.set(await firstValueFrom(this.api.get(this.id())));
    } catch {
      /* keep the old header */
    }
  }

  protected switch(t: Tab, force = false): void {
    this.tab.set(t);
    if (t === 'people' && (force || this.people() === null)) void this.loadPeople();
    if (t === 'budget' && (force || this.expenses() === null)) void this.loadExpenses();
    if (t === 'photos' && (force || this.photos() === null)) void this.loadPhotos();
  }

  async loadPeople(): Promise<void> {
    this.peopleError.set(null);
    this.people.set(null);
    try {
      this.people.set(await firstValueFrom(this.api.participants(this.id())));
    } catch (e) {
      this.peopleError.set(aError(e));
    }
  }

  async loadExpenses(): Promise<void> {
    this.expensesError.set(null);
    this.expenses.set(null);
    try {
      this.expenses.set(await firstValueFrom(this.api.expenses(this.id())));
    } catch (e) {
      this.expensesError.set(aError(e));
    }
  }

  async loadPhotos(): Promise<void> {
    this.photosError.set(null);
    this.photos.set(null);
    try {
      this.photos.set(await firstValueFrom(this.api.photos(this.id())));
    } catch (e) {
      this.photosError.set(aError(e));
    }
  }

  private async run(
    fn: () => Promise<unknown>,
    done: string,
    after: () => Promise<void>,
  ): Promise<void> {
    try {
      await fn();
      this.toast.success(done);
      await Promise.all([this.refreshEvent(), after()]);
    } catch (e) {
      this.toast.error('Couldn’t do that', aError(e));
    }
  }

  protected edit(e: SchoolEvent): void {
    this.drawer
      .open<SchoolEvent, EventFormData>(EventDrawer, {
        event: e,
        yearId: this.tenant.academicYearId(),
        save: (input) => firstValueFrom(this.api.update(e.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.ev.set(saved);
        this.toast.success('Saved');
        void this.loadPeople();
      });
  }

  protected async setStatus(e: SchoolEvent, status: EventStatus): Promise<void> {
    if (status === 'cancelled') {
      const ok = await this.dialog.confirm({
        title: `Cancel ${e.title}?`,
        message:
          'Families no longer see it. Participants, spending and photos are kept, and you can reopen it.',
        confirmText: 'Cancel event',
        cancelText: 'Keep it',
        tone: 'danger',
      });
      if (!ok) return;
    }
    try {
      this.ev.set(await firstValueFrom(this.api.setStatus(e.id, status)));
      this.toast.success(
        status === 'completed'
          ? 'Marked completed'
          : status === 'cancelled'
            ? 'Event cancelled'
            : 'Event reopened',
      );
    } catch (err) {
      this.toast.error('Couldn’t do that', aError(err));
    }
  }

  protected async remove(e: SchoolEvent): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${e.title}?`,
      message: 'Use this for events added by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(e.id));
      this.toast.success('Event deleted');
      void this.router.navigate(['/events']);
    } catch (err) {
      this.toast.error('Couldn’t delete it', aError(err));
    }
  }

  protected async addPeople(e: SchoolEvent): Promise<void> {
    let sections: ParticipantsFormData['sections'] = [];
    try {
      sections = await firstValueFrom(this.api.sections(e.academic_year_id, e.branch_id));
    } catch {
      /* students and staff can still be picked */
    }
    this.drawer
      .open<{ added: number; skipped: number }, ParticipantsFormData>(ParticipantsDrawer, {
        title: e.title,
        sections,
        save: (input) => firstValueFrom(this.api.addParticipants(e.id, input)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success(
          r.added === 1 ? '1 participant added' : `${r.added} participants added`,
          r.skipped ? `${r.skipped} already taking part` : undefined,
        );
        void this.refreshEvent();
        void this.loadPeople();
      });
  }

  protected role(p: Participant): void {
    this.drawer
      .open<boolean, RoleFormData>(RoleDrawer, {
        name: p.name,
        role: p.role,
        save: (role) => firstValueFrom(this.api.setRole(p.id, role)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Role saved');
        void this.loadPeople();
      });
  }

  protected recordConsent(p: Participant): void {
    this.drawer
      .open<boolean, ConsentFormData>(ConsentDrawer, {
        title: 'Record consent',
        description: `${p.name} — a slip or a phone call from the family.`,
        allowPending: true,
        current: p.consent_status,
        note: p.consent_note,
        save: (status, note) => firstValueFrom(this.api.recordConsent(p.id, status, note)),
      })
      .closed.subscribe((ok) => {
        if (!ok) return;
        this.toast.success('Consent recorded');
        void this.refreshEvent();
        void this.loadPeople();
      });
  }

  protected async removePerson(p: Participant): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove ${p.name}?`,
      message: 'They no longer take part in the event. Any consent answer is dropped.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (ok)
      void this.run(
        () => firstValueFrom(this.api.removeParticipant(p.id)),
        'Removed',
        () => this.loadPeople(),
      );
  }

  protected async askConsent(e: SchoolEvent): Promise<void> {
    const ok = await this.dialog.confirm({
      title: e.consent_requested_at ? 'Remind families?' : 'Ask families for consent?',
      message: `The guardians of the ${e.consent.pending} students still waiting get a notification and can answer in the parent portal.`,
      confirmText: e.consent_requested_at ? 'Send reminder' : 'Ask families',
    });
    if (!ok) return;
    try {
      const r = await firstValueFrom(this.api.requestConsent(e.id));
      this.toast.success('Families asked', `${r.requested} students`);
      await this.refreshEvent();
    } catch (err) {
      this.toast.error('Couldn’t ask families', aError(err));
    }
  }

  protected addExpense(e: SchoolEvent): void {
    this.drawer
      .open<SchoolEvent, ExpenseFormData>(ExpenseDrawer, {
        title: e.title,
        save: (input) => firstValueFrom(this.api.addExpense(e.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.ev.set(saved);
        this.toast.success('Spending recorded');
        void this.loadExpenses();
      });
  }

  protected async removeExpense(x: Expense): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove ${x.description}?`,
      message: 'The amount comes off the event’s total.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (ok)
      void this.run(
        () => firstValueFrom(this.api.deleteExpense(x.id)),
        'Removed',
        () => this.loadExpenses(),
      );
  }

  protected async upload(e: SchoolEvent, files: File[]): Promise<void> {
    const start = this.uploads().length;
    this.uploads.update((u) => [
      ...u,
      ...files.map((f) => ({ name: f.name, size: f.size, status: 'uploading' as const })),
    ]);
    let added = 0;
    for (const [i, f] of files.entries()) {
      try {
        await firstValueFrom(this.api.addPhoto(e.id, f, null, true));
        added++;
        this.mark(start + i, { status: 'done' });
      } catch (err) {
        this.mark(start + i, { status: 'error', error: aError(err, 'Upload failed') });
      }
    }
    if (added) {
      this.toast.success(added === 1 ? 'Photo added' : `${added} photos added`);
      await Promise.all([this.refreshEvent(), this.loadPhotos()]);
    }
  }

  private mark(i: number, patch: Partial<UploadItem>): void {
    this.uploads.update((u) => u.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  }

  protected rejected(r: RejectedFile[]): void {
    this.toast.error(
      'Some files weren’t added',
      r.map((x) => `${x.file.name}: ${x.reason}`).join(' '),
    );
  }

  protected dropUpload(i: number): void {
    this.uploads.update((u) => u.filter((_, n) => n !== i));
  }

  protected toggleShared(ph: Photo): void {
    void this.run(
      () => firstValueFrom(this.api.updatePhoto(ph.id, ph.caption || null, !ph.shared)),
      ph.shared ? 'Hidden from families' : 'Shared with families',
      () => this.loadPhotos(),
    );
  }

  protected async removePhoto(ph: Photo): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Delete this photo?',
      message: 'It leaves the gallery for staff and families.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (ok)
      void this.run(
        () => firstValueFrom(this.api.deletePhoto(ph.id)),
        'Photo deleted',
        () => this.loadPhotos(),
      );
  }
}
