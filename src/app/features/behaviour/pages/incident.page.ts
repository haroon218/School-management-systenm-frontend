import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { ActionDrawer, type ActionFormData } from '../components/action.drawer';
import { IncidentDrawer, type IncidentFormData } from '../components/incident.drawer';
import { ResolveDrawer, type ResolveFormData } from '../components/resolve.drawer';
import { BehaviourApi } from '../data-access/behaviour.api';
import {
  ACTIONS,
  CATEGORIES,
  SEVERITIES,
  bError,
  label,
  severityTone,
  type Incident,
  type IncidentAction,
} from '../data-access/behaviour.models';
import { MANAGE } from '../data-access/behaviour.perms';

/** `/behaviour/incidents/:id` — one incident: what happened, what was done, and telling the family. */
@Component({
  selector: 'app-incident-page',
  imports: [DatePipe, UiBadge, UiButton, UiCard, UiEmptyState, UiPageHeader, UiSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      [title]="inc() ? inc()!.student_name : 'Incident'"
      [description]="inc() ? cat(inc()!.category) + ' · ' + inc()!.class_name : ''"
      [breadcrumbs]="[
        { label: 'Behaviour', link: '/behaviour' },
        { label: 'Incidents', link: '/behaviour/incidents' },
        { label: inc()?.student_name ?? 'Incident' },
      ]"
    >
      @if (inc(); as i) {
        @if (canManage) {
          @if (!i.guardian_notified_at) {
            <button uiButton variant="outline" icon="send" (click)="notify(i)">
              Tell the family
            </button>
          }
          @if (i.status === 'open') {
            <button uiButton variant="outline" icon="pencil" (click)="edit(i)">Edit</button>
            <button uiButton icon="check" (click)="resolve(i)">Resolve</button>
          } @else {
            <button uiButton variant="outline" icon="rotate-ccw" (click)="reopen(i)">Reopen</button>
          }
        }
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the incident" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (inc(); as i) {
      <div class="grid gap-4 lg:grid-cols-3">
        <ui-card class="lg:col-span-2">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <ui-badge [tone]="tone(i.severity)">{{ sev(i.severity) }}</ui-badge>
            <ui-badge
              data-testid="incident-status"
              [tone]="i.status === 'open' ? 'warning' : 'success'"
              >{{ i.status === 'open' ? 'Open' : 'Resolved' }}</ui-badge
            >
            @if (i.guardian_notified_at) {
              <ui-badge tone="info" data-testid="incident-told"
                >Family told {{ i.guardian_notified_at | date: 'd MMM' }}</ui-badge
              >
            }
          </div>
          <p class="text-sm whitespace-pre-line text-fg">{{ i.description }}</p>
          <dl class="mt-4 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
            <dt class="text-fg-muted">When</dt>
            <dd class="tabular-nums">{{ i.occurred_at | date: 'EEE d MMM y, h:mm a' }}</dd>
            <dt class="text-fg-muted">Where</dt>
            <dd>{{ i.location || '—' }}</dd>
            @if (i.witnesses) {
              <dt class="text-fg-muted">Witnesses</dt>
              <dd>{{ i.witnesses }}</dd>
            }
            @if (i.reported_by_name) {
              <dt class="text-fg-muted">Reported by</dt>
              <dd>{{ i.reported_by_name }}</dd>
            }
          </dl>
          @if (i.status === 'resolved') {
            <div class="mt-4 rounded-md bg-success-soft px-3 py-2.5 text-sm text-success">
              <span class="font-medium">Resolution:</span> {{ i.resolution }}
            </div>
          }
          @if (canManage && i.status === 'open' && !i.guardian_notified_at) {
            <div class="mt-4">
              <button uiButton variant="ghost" size="sm" icon="trash" (click)="remove(i)">
                Delete incident
              </button>
            </div>
          }
        </ui-card>

        <ui-card>
          <div class="mb-3 flex items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-fg">Actions taken</h2>
            @if (canManage && i.status === 'open') {
              <button uiButton variant="outline" size="sm" icon="plus" (click)="addAction(i)">
                Add
              </button>
            }
          </div>
          @if (!i.actions?.length) {
            <p class="text-sm text-fg-muted">Nothing recorded yet.</p>
          } @else {
            <ul class="divide-y divide-border text-sm">
              @for (a of i.actions; track a.id) {
                <li class="py-2" [attr.data-testid]="'action-' + a.action">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-medium text-fg">{{ act(a.action) }}</span>
                    @if (canManage && i.status === 'open') {
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Remove ' + act(a.action)"
                        (click)="removeAction(a)"
                      ></button>
                    }
                  </div>
                  @if (a.starts_on) {
                    <div class="text-xs text-fg-muted tabular-nums">
                      {{ a.starts_on | date: 'd MMM y' }}
                      @if (a.ends_on && a.ends_on !== a.starts_on) {
                        – {{ a.ends_on | date: 'd MMM y' }}
                      }
                    </div>
                  }
                  @if (a.details) {
                    <div class="text-fg-muted">{{ a.details }}</div>
                  }
                </li>
              }
            </ul>
          }
        </ui-card>
      </div>
    } @else {
      <ui-skeleton class="h-48" />
    }
  `,
})
export class IncidentPage {
  readonly id = input.required<string>();
  private readonly api = inject(BehaviourApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly canManage = inject(AuthService).canAny(MANAGE);
  protected readonly inc = signal<Incident | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tone = severityTone;

  constructor() {
    effect(() => {
      this.id();
      untracked(() => void this.load());
    });
  }

  protected cat(c: string): string {
    return label(CATEGORIES, c);
  }

  protected sev(s: string): string {
    return label(SEVERITIES, s);
  }

  protected act(a: string): string {
    return label(ACTIONS, a);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.inc.set(null);
    try {
      this.inc.set(await firstValueFrom(this.api.incident(this.id())));
    } catch (e) {
      this.error.set(bError(e));
    }
  }

  private async run(fn: () => Promise<Incident>, done: string): Promise<void> {
    try {
      this.inc.set(await fn());
      this.toast.success(done);
    } catch (e) {
      this.toast.error('Couldn’t do that', bError(e));
    }
  }

  protected edit(i: Incident): void {
    this.drawer
      .open<Incident, IncidentFormData>(IncidentDrawer, {
        incident: i,
        canNotify: false,
        save: (input) => firstValueFrom(this.api.update(i.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.inc.set(saved);
        this.toast.success('Saved');
      });
  }

  protected addAction(i: Incident): void {
    this.drawer
      .open<Incident, ActionFormData>(ActionDrawer, {
        name: i.student_name,
        save: (input) => firstValueFrom(this.api.addAction(i.id, input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.inc.set(saved);
        this.toast.success('Action recorded');
      });
  }

  protected removeAction(a: IncidentAction): void {
    void this.run(() => firstValueFrom(this.api.removeAction(a.id)), 'Action removed');
  }

  protected resolve(i: Incident): void {
    this.drawer
      .open<Incident, ResolveFormData>(ResolveDrawer, {
        name: i.student_name,
        save: (note) => firstValueFrom(this.api.resolve(i.id, note)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.inc.set(saved);
        this.toast.success('Incident resolved');
      });
  }

  protected reopen(i: Incident): void {
    void this.run(() => firstValueFrom(this.api.reopen(i.id)), 'Incident reopened');
  }

  protected async notify(i: Incident): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Tell ${i.student_name}'s family?`,
      message:
        'Guardians get a notification with what happened, and can then see this incident and its actions in the parent portal. Witnesses and staff names stay private. This can only be done once.',
      confirmText: 'Tell the family',
    });
    if (ok) void this.run(() => firstValueFrom(this.api.notify(i.id)), 'Family told');
  }

  protected async remove(i: Incident): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Delete this incident?',
      message: 'Use this for incidents reported by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.remove(i.id));
      this.toast.success('Incident deleted');
      void this.router.navigate(['/behaviour/incidents']);
    } catch (e) {
      this.toast.error('Couldn’t delete it', bError(e));
    }
  }
}
