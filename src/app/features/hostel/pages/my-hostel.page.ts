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
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { DecideDrawer, type DecideData } from '../components/decide.drawer';
import { OutpassDrawer, type OutpassFormData } from '../components/outpass.drawer';
import { HostelApi } from '../data-access/hostel.api';
import {
  MEALS,
  OUTPASS_STATUS,
  WEEKDAYS,
  canCancel,
  hsError,
  outpassTone,
  served,
  type Child,
  type MyMenu,
  type MyStay,
  type Outpass,
} from '../data-access/hostel.models';

/** `/hostel/my` — where a family's child stays and who to call. */
@Component({
  selector: 'app-my-hostel-page',
  imports: [
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Hostel" description="Where your child stays and who to contact.">
      @if ((children()?.length ?? 0) > 1) {
        <label class="sr-only" for="mh-child">Child</label>
        <select
          uiSelect
          id="mh-child"
          class="w-48"
          [ngModel]="childId()"
          (ngModelChange)="childId.set($event)"
        >
          @for (c of children(); track c.student_id) {
            <option [value]="c.student_id">{{ c.full_name }}</option>
          }
        </select>
      }
    </ui-page-header>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the hostel" [description]="err">
          <button uiButton variant="outline" (click)="reload()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (children() !== null && !children()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No children linked"
          description="Ask the school office to link your account to your child."
        />
      </ui-card>
    } @else if (items(); as list) {
      @if (!list.length) {
        <ui-card>
          <ui-empty-state
            icon="home"
            title="Not in the hostel"
            description="Your child isn't placed in a school hostel."
          />
        </ui-card>
      } @else {
        <div class="grid gap-4 md:grid-cols-2">
          @for (s of list; track s.id) {
            <ui-card [attr.data-testid]="'my-stay-' + s.hostel_name">
              <h2 class="mb-2 font-semibold text-fg">{{ s.hostel_name }}</h2>
              <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt class="text-fg-muted">Room</dt>
                <dd>{{ s.room_no }} ({{ s.floor }}), bed {{ s.bed_no }}</dd>
                <dt class="text-fg-muted">From</dt>
                <dd>
                  {{ s.from_date | date: 'd MMM y' }}
                  @if (s.to_date) {
                    to {{ s.to_date | date: 'd MMM y' }}
                  }
                </dd>
                @if (s.warden_name) {
                  <dt class="text-fg-muted">Warden</dt>
                  <dd>
                    {{ s.warden_name }}
                    @if (s.warden_phone) {
                      ·
                      <a
                        class="text-primary-600 hover:underline"
                        [href]="'tel:' + s.warden_phone"
                        >{{ s.warden_phone }}</a
                      >
                    }
                  </dd>
                }
                @if (s.hostel_phone) {
                  <dt class="text-fg-muted">Hostel</dt>
                  <dd>
                    <a class="text-primary-600 hover:underline" [href]="'tel:' + s.hostel_phone">{{
                      s.hostel_phone
                    }}</a>
                  </dd>
                }
                @if (s.address) {
                  <dt class="text-fg-muted">Address</dt>
                  <dd>{{ s.address }}</dd>
                }
              </dl>
            </ui-card>
          }
        </div>

        @if (menu(); as m) {
          <ui-card class="mt-4 block" data-testid="my-menu">
            <h2 class="mb-3 font-semibold text-fg">This week’s meals · {{ m.hostel_name }}</h2>
            @if (!m.items.length) {
              <p class="text-sm text-fg-muted">The warden hasn’t set the menu yet.</p>
            } @else {
              <div class="overflow-x-auto">
                <table class="w-full text-sm">
                  <thead class="text-left text-xs text-fg-muted">
                    <tr>
                      <th class="py-1 pr-3 font-medium">Day</th>
                      @for (ml of meals; track ml[0]) {
                        <th class="py-1 pr-3 font-medium">{{ ml[1] }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-border">
                    @for (d of days; track d[0]) {
                      <tr [class.font-medium]="d[0] === weekday">
                        <th scope="row" class="py-1.5 pr-3 text-left font-medium">{{ d[1] }}</th>
                        @for (ml of meals; track ml[0]) {
                          <td class="py-1.5 pr-3">{{ served(m.items, d[0], ml[0]) || '—' }}</td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </ui-card>
        }

        <ui-card class="mt-4 block">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-semibold text-fg">Out-passes</h2>
            @if (menu()) {
              <button uiButton size="sm" variant="outline" icon="plus" (click)="ask()">
                Ask for an out-pass
              </button>
            }
          </div>
          @if (passes(); as ps) {
            @if (!ps.length) {
              <p class="text-sm text-fg-muted">
                Ask here when your child needs to leave the hostel; you’ll be told when they go and
                come back.
              </p>
            } @else {
              <ul class="divide-y divide-border">
                @for (o of ps; track o.id) {
                  <li
                    class="flex flex-wrap items-center gap-3 py-2.5"
                    [attr.data-testid]="'my-pass-' + o.reason"
                  >
                    <div class="min-w-0 flex-1 text-sm">
                      <div class="font-medium text-fg">{{ o.reason }}</div>
                      <div class="text-xs text-fg-muted">
                        {{ o.out_at | date: 'EEE d MMM, h:mm a' }} →
                        {{ o.expected_in_at | date: 'EEE d MMM, h:mm a' }}
                        @if (o.decision_note) {
                          · {{ o.decision_note }}
                        }
                      </div>
                    </div>
                    <ui-badge data-testid="my-pass-status" [tone]="tone(o)">
                      {{ o.overdue ? 'Late back' : statusLabel[o.status] }}
                    </ui-badge>
                    @if (canCancel(o)) {
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        [attr.aria-label]="'Cancel the out-pass: ' + o.reason"
                        (click)="cancel(o)"
                      >
                        Cancel
                      </button>
                    }
                  </li>
                }
              </ul>
            }
          } @else {
            <ui-skeleton class="h-16" />
          }
        </ui-card>
      }
    } @else {
      <ui-card><ui-skeleton class="h-32" /></ui-card>
    }
  `,
})
export class MyHostelPage {
  private readonly api = inject(HostelApi);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly meals = MEALS;
  protected readonly days = WEEKDAYS;
  protected readonly served = served;
  protected readonly weekday = new Date().getDay();
  protected readonly statusLabel = OUTPASS_STATUS;
  protected readonly tone = outpassTone;
  protected readonly canCancel = canCancel;
  protected readonly menu = signal<MyMenu | null>(null);
  protected readonly passes = signal<Outpass[] | null>(null);
  protected readonly children = signal<Child[] | null>(null);
  protected readonly childId = signal<string | null>(null);
  protected readonly items = signal<MyStay[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.reload();
    effect(() => {
      const id = this.childId();
      if (id) untracked(() => void this.load(id));
    });
  }

  async reload(): Promise<void> {
    this.error.set(null);
    const id = this.childId();
    if (id) return this.load(id);
    try {
      const kids = await firstValueFrom(this.api.myChildren());
      this.children.set(kids);
      if (kids.length) this.childId.set(kids[0].student_id);
    } catch (e) {
      this.error.set(hsError(e));
    }
  }

  private async load(id: string): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    this.menu.set(null);
    this.passes.set(null);
    try {
      const [list, menu, passes] = await Promise.all([
        firstValueFrom(this.api.mine(id)),
        firstValueFrom(this.api.myMenu(id)),
        firstValueFrom(this.api.myOutpasses(id)),
      ]);
      if (this.childId() !== id) return;
      this.items.set(list);
      this.menu.set(menu);
      this.passes.set(passes);
    } catch (e) {
      this.error.set(hsError(e));
    }
  }

  private async reloadPasses(): Promise<void> {
    const id = this.childId();
    if (!id) return;
    try {
      this.passes.set(await firstValueFrom(this.api.myOutpasses(id)));
    } catch (e) {
      this.toast.error('Couldn’t refresh the out-passes', hsError(e));
    }
  }

  protected ask(): void {
    const id = this.childId();
    const child = this.children()?.find((c) => c.student_id === id);
    if (!child) return;
    this.drawer
      .open<Outpass, OutpassFormData>(OutpassDrawer, {
        child: { id: child.student_id, name: child.full_name },
        yearId: null,
        save: (input) => firstValueFrom(this.api.requestOutpass(input)),
      })
      .closed.subscribe((o) => {
        if (!o) return;
        this.toast.success('Request sent', 'The hostel will approve or turn it down.');
        void this.reloadPasses();
      });
  }

  protected cancel(o: Outpass): void {
    this.drawer
      .open<Outpass, DecideData>(DecideDrawer, {
        pass: o,
        mode: 'cancel',
        save: (_, note) => firstValueFrom(this.api.cancelOutpass(o.id, note, true)),
      })
      .closed.subscribe((r) => {
        if (!r) return;
        this.toast.success('Out-pass cancelled');
        void this.reloadPasses();
      });
  }
}
