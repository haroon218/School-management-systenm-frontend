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
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox, UiInput, UiSelect } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { HostelNav } from '../components/hostel-nav';
import { VisitorDrawer, type VisitorFormData } from '../components/visitor.drawer';
import { HostelApi } from '../data-access/hostel.api';
import { hsError, type Hostel, type Visitor } from '../data-access/hostel.models';
import { VISITORS } from '../data-access/hostel.perms';

/** `/hostel/visitors` — who came in, whom they saw and when they left. */
@Component({
  selector: 'app-hostel-visitors-page',
  imports: [
    DatePipe,
    FormsModule,
    HasPermissionDirective,
    HostelNav,
    UiBadge,
    UiButton,
    UiCard,
    UiCheckbox,
    UiEmptyState,
    UiInput,
    UiPageHeader,
    UiSelect,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header title="Hostel" description="Boarding houses, rooms and beds.">
      <button uiButton icon="plus" *hasPermission="visitorsPerm" (click)="log()">
        Log a visitor
      </button>
    </ui-page-header>
    <app-hostel-nav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <label class="sr-only" for="vl-hostel">Hostel</label>
      <select
        uiSelect
        id="vl-hostel"
        class="w-44"
        [ngModel]="hostelId()"
        (ngModelChange)="hostelId.set($event)"
      >
        <option value="">All hostels</option>
        @for (h of hostels(); track h.id) {
          <option [value]="h.id">{{ h.name }}</option>
        }
      </select>
      <label class="sr-only" for="vl-date">Day</label>
      <input
        uiInput
        id="vl-date"
        type="date"
        class="w-44"
        [disabled]="inside()"
        [ngModel]="date()"
        (ngModelChange)="date.set($event)"
      />
      <label class="flex items-center gap-2 text-sm text-fg-muted">
        <input
          type="checkbox"
          uiCheckbox
          [ngModel]="inside()"
          (ngModelChange)="inside.set($event)"
        />
        Still inside
      </label>
    </div>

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
          title="No visitors"
          [description]="
            inside() ? 'Nobody is inside right now.' : 'Nobody was logged on this day.'
          "
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="border-b border-border text-left text-xs text-fg-muted">
              <tr>
                <th class="px-4 py-2 font-medium">Visitor</th>
                <th class="px-4 py-2 font-medium">Visiting</th>
                <th class="px-4 py-2 font-medium">Purpose</th>
                <th class="px-4 py-2 font-medium">In · out</th>
                <th class="px-4 py-2"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (v of items(); track v.id) {
                <tr [attr.data-testid]="'visitor-' + v.visitor_name">
                  <td class="px-4 py-2.5">
                    <div class="font-medium text-fg">{{ v.visitor_name }}</div>
                    <div class="text-xs text-fg-muted">
                      {{ contact(v) }}
                    </div>
                  </td>
                  <td class="px-4 py-2.5">
                    {{ v.student_name || '—' }}
                    <div class="text-xs text-fg-muted">{{ v.hostel_name }}</div>
                  </td>
                  <td class="px-4 py-2.5 text-fg-muted">{{ v.purpose || '—' }}</td>
                  <td class="px-4 py-2.5 whitespace-nowrap">
                    {{ v.in_at | date: 'd MMM, h:mm a' }}
                    @if (v.out_at) {
                      – {{ v.out_at | date: 'h:mm a' }}
                    } @else {
                      <ui-badge tone="warning" class="ml-1">Inside</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-2.5 text-right">
                    @if (!v.out_at) {
                      <button
                        uiButton
                        variant="outline"
                        size="sm"
                        *hasPermission="visitorsPerm"
                        [loading]="busy() === v.id"
                        [attr.aria-label]="'Sign out ' + v.visitor_name"
                        (click)="out(v)"
                      >
                        Sign out
                      </button>
                    }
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
  private readonly api = inject(HostelApi);
  private readonly tenant = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  protected readonly visitorsPerm = VISITORS;
  protected readonly hostels = signal<Hostel[]>([]);
  protected readonly hostelId = signal('');
  protected readonly date = signal(todayIso());
  protected readonly inside = signal(false);
  protected readonly items = signal<Visitor[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal<string | null>(null);
  private seq = 0;

  constructor() {
    firstValueFrom(this.api.list()).then(
      (l) => this.hostels.set(l),
      () => undefined,
    );
    effect(() => {
      this.hostelId();
      this.date();
      this.inside();
      untracked(() => void this.load());
    });
  }

  protected contact(v: Visitor): string {
    return [v.relation, v.phone, v.id_no].filter(Boolean).join(' · ');
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(
        this.api.visitors({
          hostel_id: this.hostelId() || undefined,
          date: this.inside() ? undefined : this.date() || undefined,
          inside: this.inside(),
        }),
      );
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(hsError(e));
    }
  }

  protected log(): void {
    this.drawer
      .open<Visitor, VisitorFormData>(VisitorDrawer, {
        hostels: this.hostels(),
        hostelId: this.hostelId() || null,
        yearId: this.tenant.academicYearId(),
        save: (input) => firstValueFrom(this.api.logVisitor(input)),
      })
      .closed.subscribe((v) => {
        if (!v) return;
        this.toast.success('Visitor signed in', v.visitor_name);
        void this.load();
      });
  }

  protected async out(v: Visitor): Promise<void> {
    if (this.busy()) return;
    this.busy.set(v.id);
    try {
      await firstValueFrom(this.api.visitorOut(v.id));
      this.toast.success('Visitor signed out', v.visitor_name);
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t sign them out', hsError(e));
    } finally {
      this.busy.set(null);
    }
  }
}
