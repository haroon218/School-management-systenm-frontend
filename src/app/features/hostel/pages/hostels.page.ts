import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiCheckbox } from '../../../shared/ui/form-field/form-field';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { HostelDrawer, type HostelFormData } from '../components/hostel.drawer';
import { HostelNav } from '../components/hostel-nav';
import { HostelApi } from '../data-access/hostel.api';
import { hsError, occupancy, typeLabel, type Hostel } from '../data-access/hostel.models';
import { MANAGE } from '../data-access/hostel.perms';

/** `/hostel` — the school's hostels and how full they are. */
@Component({
  selector: 'app-hostels-page',
  imports: [
    FormsModule,
    HasPermissionDirective,
    HostelNav,
    RouterLink,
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
    <ui-page-header title="Hostel" description="Boarding houses, rooms and beds.">
      <button uiButton icon="plus" *hasPermission="managePerm" (click)="create()">
        New hostel
      </button>
    </ui-page-header>
    <app-hostel-nav />

    <label class="mb-4 flex items-center gap-2 text-sm text-fg-muted">
      <input
        type="checkbox"
        uiCheckbox
        [ngModel]="archived()"
        (ngModelChange)="archived.set($event)"
      />
      Show archived
    </label>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load hostels" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ui-skeleton class="h-36" />
        <ui-skeleton class="h-36" />
      </div>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="home"
          title="No hostels yet"
          description="Add a hostel, then its rooms, to start placing boarders."
        />
      </ui-card>
    } @else {
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        @for (h of items(); track h.id) {
          <a
            [routerLink]="['/hostel', h.id]"
            class="block rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
            [attr.data-testid]="'hostel-' + h.name"
          >
            <ui-card class="h-full transition hover:border-border-strong">
              <div class="mb-1 flex items-start justify-between gap-2">
                <h2 class="font-semibold text-fg">{{ h.name }}</h2>
                <div class="flex gap-1">
                  @if (!h.active) {
                    <ui-badge>Archived</ui-badge>
                  }
                  <ui-badge tone="info">{{ label(h.type) }}</ui-badge>
                </div>
              </div>
              <p class="text-sm text-fg-muted">
                {{ h.warden_name ? 'Warden: ' + h.warden_name : 'No warden set' }}
              </p>
              <div class="mt-4 flex items-baseline gap-1">
                <span class="text-2xl font-semibold text-fg tabular-nums">{{ h.occupied }}</span>
                <span class="text-sm text-fg-muted">/ {{ h.beds }} beds taken</span>
                <span class="ml-auto text-xs text-fg-muted">{{ h.rooms }} rooms</span>
              </div>
              <div
                class="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
                role="meter"
                aria-label="Beds taken"
                [attr.aria-valuenow]="pct(h)"
                aria-valuemin="0"
                aria-valuemax="100"
              >
                <div
                  class="h-full rounded-full"
                  [class]="pct(h) >= 100 ? 'bg-danger' : 'bg-primary-600'"
                  [style.width.%]="pct(h)"
                ></div>
              </div>
            </ui-card>
          </a>
        }
      </div>
    }
  `,
})
export class HostelsPage {
  private readonly api = inject(HostelApi);
  private readonly ctx = inject(TenantContext);
  private readonly drawer = inject(DrawerService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly managePerm = MANAGE;
  protected readonly label = typeLabel;
  protected readonly archived = signal(false);
  protected readonly items = signal<Hostel[] | null>(null);
  protected readonly error = signal<string | null>(null);
  private seq = 0;

  constructor() {
    effect(() => {
      this.archived();
      this.ctx.branchId();
      untracked(() => void this.load());
    });
  }

  protected pct(h: Hostel): number {
    return Math.min(100, occupancy(h.occupied, h.beds));
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const list = await firstValueFrom(this.api.list(this.archived()));
      if (mine === this.seq) this.items.set(list);
    } catch (e) {
      if (mine === this.seq) this.error.set(hsError(e));
    }
  }

  protected create(): void {
    this.drawer
      .open<Hostel, HostelFormData>(HostelDrawer, {
        branches: this.ctx.branches().map((b) => ({ id: b.id, name: b.name })),
        branchId: this.ctx.branchId(),
        save: (input) => firstValueFrom(this.api.create(input)),
      })
      .closed.subscribe((h) => {
        if (!h) return;
        this.toast.success('Hostel created', h.name);
        void this.router.navigate(['/hostel', h.id]);
      });
  }
}
