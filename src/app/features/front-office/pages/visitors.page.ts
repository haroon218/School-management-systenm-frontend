import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiStatCard } from '../../../shared/ui/stat-card/stat-card';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import { ToastService } from '../../../shared/ui/toast/toast';
import { FoToolbar } from '../components/fo-toolbar';
import { FrontOfficeNav } from '../components/front-office-nav';
import { VisitorDrawer, type VisitorFormData } from '../components/visitor.drawer';
import { FrontOfficeApi } from '../data-access/front-office.api';
import {
  VISIT_PURPOSES,
  duration,
  foError,
  label,
  minutesInside,
  type Summary,
  type Visitor,
} from '../data-access/front-office.models';
import { MANAGE } from '../data-access/front-office.perms';

/** `/front-office/visitors` — today at the desk, and the visitor log with check-in / check-out. */
@Component({
  selector: 'app-visitors-page',
  imports: [
    DatePipe,
    FoToolbar,
    FrontOfficeNav,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
    UiStatCard,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Visitors"
      description="Who came in, whom they met, and who is still on campus."
      [breadcrumbs]="[{ label: 'Front office', link: '/front-office' }, { label: 'Visitors' }]"
    >
      <button uiButton icon="user-plus" *hasPermission="managePerm" (click)="open()">
        Check in
      </button>
    </ui-page-header>
    <app-front-office-nav />

    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <ui-stat-card
        label="Inside now"
        icon="user-check"
        [loading]="!summary()"
        [value]="summary()?.inside_now ?? '—'"
        [hint]="summary() ? summary()!.visitors_today + ' visitors today' : undefined"
      />
      <ui-stat-card
        label="Gate passes today"
        icon="key"
        tone="info"
        [loading]="!summary()"
        [value]="summary()?.gate_passes_today ?? '—'"
      />
      <ui-stat-card
        label="Post to hand over"
        icon="mail"
        tone="warning"
        [loading]="!summary()"
        [value]="summary()?.post_pending ?? '—'"
        [hint]="summary() ? summary()!.post_today + ' logged today' : undefined"
      />
      <ui-stat-card
        label="Call follow-ups due"
        icon="phone"
        tone="danger"
        [loading]="!summary()"
        [value]="summary()?.follow_ups_due ?? '—'"
        [hint]="summary() ? summary()!.calls_today + ' calls today' : undefined"
      />
    </div>

    <app-fo-toolbar
      searchLabel="Search visitors"
      placeholder="Name, phone, badge or whom they met"
      [dateOff]="inside()"
      [(date)]="day"
      [(q)]="q"
    >
      <ui-switch [checked]="inside()" (checkedChange)="inside.set($event)">Inside now</ui-switch>
    </app-fo-toolbar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load visitors" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          [title]="inside() ? 'Nobody is inside' : 'No visitors'"
          [description]="q() ? 'Nothing matches your search.' : 'Check visitors in as they arrive.'"
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Visitor</th>
                <th class="px-4 py-2.5 font-medium">Purpose</th>
                <th class="px-4 py-2.5 font-medium">Meeting</th>
                <th class="px-4 py-2.5 font-medium">In</th>
                <th class="px-4 py-2.5 font-medium">Out</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (v of items(); track v.id) {
                <tr [attr.data-testid]="'visitor-' + v.name">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">
                      {{ v.name }}
                      @if (v.people > 1) {
                        <span class="text-xs font-normal text-fg-muted">+{{ v.people - 1 }}</span>
                      }
                    </div>
                    <div class="text-xs text-fg-muted tabular-nums">
                      {{ v.phone }}{{ v.badge_no ? ' · Badge ' + v.badge_no : '' }}
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    <div>{{ purpose(v.purpose) }}</div>
                    @if (v.purpose_note) {
                      <div class="text-xs text-fg-muted">{{ v.purpose_note }}</div>
                    }
                  </td>
                  <td class="px-4 py-3">{{ v.employee_name || v.to_meet || '—' }}</td>
                  <td class="px-4 py-3 tabular-nums">{{ v.in_at | date: 'h:mm a' }}</td>
                  <td class="px-4 py-3 tabular-nums">
                    @if (v.out_at) {
                      {{ v.out_at | date: 'h:mm a' }}
                      <span class="text-xs text-fg-muted">· {{ stay(v) }}</span>
                    } @else {
                      <ui-badge tone="success" dot>Inside · {{ stay(v) }}</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex justify-end gap-1" *hasPermission="managePerm">
                      @if (!v.out_at) {
                        <button uiButton variant="outline" size="sm" (click)="checkOut(v)">
                          Check out
                        </button>
                      }
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="pencil"
                        [attr.aria-label]="'Edit ' + v.name"
                        (click)="open(v)"
                      ></button>
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Delete ' + v.name"
                        (click)="remove(v)"
                      ></button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </ui-card>
    }
  `,
})
export class VisitorsPage {
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly day = signal<string | null>(todayIso());
  protected readonly q = signal('');
  protected readonly inside = signal(false);
  protected readonly items = signal<Visitor[] | null>(null);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.day();
      this.q();
      this.inside();
      untracked(() => void this.load());
    });
  }

  protected purpose(p: string): string {
    return label(VISIT_PURPOSES, p);
  }

  protected stay(v: Visitor): string {
    return duration(minutesInside(v));
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    void this.loadSummary();
    try {
      this.items.set(
        await firstValueFrom(this.api.visitors({ date: this.day(), q: this.q() }, this.inside())),
      );
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  private async loadSummary(): Promise<void> {
    try {
      this.summary.set(await firstValueFrom(this.api.summary()));
    } catch {
      // The counts are a convenience; the log below shows its own error.
    }
  }

  protected open(v?: Visitor): void {
    this.drawer
      .open<Visitor, VisitorFormData>(VisitorDrawer, {
        visitor: v,
        save: (input) =>
          firstValueFrom(v ? this.api.updateVisitor(v.id, input) : this.api.checkIn(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(v ? 'Saved' : 'Checked in', saved.name);
        void this.load();
      });
  }

  protected async checkOut(v: Visitor): Promise<void> {
    try {
      await firstValueFrom(this.api.checkOut(v.id));
      this.toast.success('Checked out', v.name);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t check them out', foError(e));
    }
  }

  protected async remove(v: Visitor): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete ${v.name}'s visit?`,
      message: 'Use this for entries made by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteVisitor(v.id));
      this.toast.success('Visit deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', foError(e));
    }
  }
}
