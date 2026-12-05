import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { UiSwitch } from '../../../shared/ui/switch/switch';
import { ToastService } from '../../../shared/ui/toast/toast';
import { CallDrawer, type CallFormData } from '../components/call.drawer';
import { FoToolbar } from '../components/fo-toolbar';
import { FrontOfficeNav } from '../components/front-office-nav';
import { FrontOfficeApi } from '../data-access/front-office.api';
import { CALL_PURPOSES, foError, label, type Call } from '../data-access/front-office.models';
import { MANAGE } from '../data-access/front-office.perms';

/** `/front-office/calls` — the phone log and the follow-ups it owes. */
@Component({
  selector: 'app-calls-page',
  imports: [
    DatePipe,
    FormsModule,
    FoToolbar,
    FrontOfficeNav,
    HasPermissionDirective,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
    UiSwitch,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Phone calls"
      description="Calls in and out, and who still needs calling back."
      [breadcrumbs]="[{ label: 'Front office', link: '/front-office' }, { label: 'Calls' }]"
    >
      <button uiButton icon="phone" *hasPermission="managePerm" (click)="open()">Log call</button>
    </ui-page-header>
    <app-front-office-nav />

    <app-fo-toolbar
      searchLabel="Search calls"
      placeholder="Name, phone or notes"
      [dateOff]="due()"
      [(date)]="day"
      [(q)]="q"
    >
      <label class="sr-only" for="ca-filter-purpose">Purpose</label>
      <select
        uiSelect
        id="ca-filter-purpose"
        class="w-40"
        [ngModel]="purpose()"
        (ngModelChange)="purpose.set($event)"
      >
        <option value="">Any purpose</option>
        @for (p of purposes; track p[0]) {
          <option [value]="p[0]">{{ p[1] }}</option>
        }
      </select>
      <ui-switch [checked]="due()" (checkedChange)="due.set($event)">Follow-ups due</ui-switch>
    </app-fo-toolbar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load calls" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="phone"
          [title]="due() ? 'No follow-ups due' : 'No calls'"
          [description]="
            q() ? 'Nothing matches your search.' : 'Log calls as you take or make them.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">When</th>
                <th class="px-4 py-2.5 font-medium">Caller</th>
                <th class="px-4 py-2.5 font-medium">Purpose</th>
                <th class="px-4 py-2.5 font-medium">Notes</th>
                <th class="px-4 py-2.5 font-medium">Follow-up</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (c of items(); track c.id) {
                <tr [attr.data-testid]="'call-' + c.name">
                  <td class="px-4 py-3 whitespace-nowrap tabular-nums">
                    <div>{{ c.called_at | date: 'd MMM, h:mm a' }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ c.direction === 'in' ? 'Incoming' : 'Outgoing'
                      }}{{ c.duration_minutes !== null ? ' · ' + c.duration_minutes + ' min' : '' }}
                    </div>
                  </td>
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">{{ c.name }}</div>
                    <div class="text-xs text-fg-muted tabular-nums">{{ c.phone }}</div>
                  </td>
                  <td class="px-4 py-3">{{ purposeLabel(c.purpose) }}</td>
                  <td class="max-w-72 px-4 py-3 text-fg-muted">{{ c.notes || '—' }}</td>
                  <td class="px-4 py-3">
                    @if (!c.follow_up_on) {
                      <span class="text-fg-muted">—</span>
                    } @else if (c.followed_up_at) {
                      <ui-badge tone="success">Done</ui-badge>
                    } @else {
                      <ui-badge [tone]="c.follow_up_due ? 'danger' : 'neutral'">
                        {{ c.follow_up_due ? 'Due' : 'On' }} {{ c.follow_up_on | date: 'd MMM' }}
                      </ui-badge>
                    }
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex justify-end gap-1" *hasPermission="managePerm">
                      @if (c.follow_up_on) {
                        <button
                          uiButton
                          variant="outline"
                          size="sm"
                          (click)="followUp(c, !c.followed_up_at)"
                        >
                          {{ c.followed_up_at ? 'Reopen' : 'Done' }}
                        </button>
                      }
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="pencil"
                        [attr.aria-label]="'Edit call with ' + c.name"
                        (click)="open(c)"
                      ></button>
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Delete call with ' + c.name"
                        (click)="remove(c)"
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
export class CallsPage {
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly purposes = CALL_PURPOSES;
  protected readonly day = signal<string | null>(todayIso());
  protected readonly q = signal('');
  protected readonly purpose = signal('');
  protected readonly due = signal(false);
  protected readonly items = signal<Call[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.day();
      this.q();
      this.purpose();
      this.due();
      untracked(() => void this.load());
    });
  }

  protected purposeLabel(p: string): string {
    return label(CALL_PURPOSES, p);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(
        await firstValueFrom(
          this.api.calls({ date: this.day(), q: this.q() }, this.purpose(), this.due()),
        ),
      );
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected open(c?: Call): void {
    this.drawer
      .open<Call, CallFormData>(CallDrawer, {
        call: c,
        save: (input) =>
          firstValueFrom(c ? this.api.updateCall(c.id, input) : this.api.logCall(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(c ? 'Saved' : 'Call logged', saved.name);
        void this.load();
      });
  }

  protected async followUp(c: Call, done: boolean): Promise<void> {
    try {
      await firstValueFrom(this.api.followUp(c.id, done));
      this.toast.success(done ? 'Follow-up done' : 'Follow-up reopened', c.name);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t update the follow-up', foError(e));
    }
  }

  protected async remove(c: Call): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete the call with ${c.name}?`,
      message: 'Use this for entries made by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deleteCall(c.id));
      this.toast.success('Call deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', foError(e));
    }
  }
}
