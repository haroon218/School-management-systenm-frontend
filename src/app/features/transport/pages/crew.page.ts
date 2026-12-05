import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HasPermissionDirective } from '../../../shared/directives/has-permission.directive';
import { UiBadge } from '../../../shared/ui/badge/badge';
import { UiButton } from '../../../shared/ui/button/button';
import { UiCard } from '../../../shared/ui/card/card';
import { DialogService } from '../../../shared/ui/dialog/dialog';
import { DrawerService } from '../../../shared/ui/drawer/drawer';
import { UiEmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UiPageHeader } from '../../../shared/ui/page-header/page-header';
import { UiSkeleton } from '../../../shared/ui/skeleton/skeleton';
import { ToastService } from '../../../shared/ui/toast/toast';
import { CrewDrawer, type CrewFormData } from '../components/crew.drawer';
import { TransportNav } from '../components/transport-nav';
import { TransportApi } from '../data-access/transport.api';
import { expiryTone, trError, type Crew } from '../data-access/transport.models';
import { MANAGE } from '../data-access/transport.perms';

/** `/transport/crew` — drivers and conductors (from staff), licences and the vehicle each serves. */
@Component({
  selector: 'app-crew-page',
  imports: [
    DatePipe,
    HasPermissionDirective,
    TransportNav,
    UiBadge,
    UiButton,
    UiCard,
    UiEmptyState,
    UiPageHeader,
    UiSkeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Crew"
      description="Drivers and conductors, their licences and phones."
      [breadcrumbs]="[{ label: 'Transport', link: '/transport/routes' }, { label: 'Crew' }]"
    >
      <button uiButton icon="user-plus" *hasPermission="managePerm" (click)="open()">
        Add to crew
      </button>
    </ui-page-header>
    <app-transport-nav />

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the crew" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="users"
          title="No crew yet"
          description="Add drivers and conductors from your staff list."
        >
          <button uiButton icon="user-plus" *hasPermission="managePerm" (click)="open()">
            Add to crew
          </button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Name</th>
                <th class="px-4 py-2.5 font-medium">Role</th>
                <th class="px-4 py-2.5 font-medium">Licence</th>
                <th class="px-4 py-2.5 font-medium">Phone</th>
                <th class="px-4 py-2.5 font-medium">Vehicle</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (c of items(); track c.id) {
                <tr [attr.data-testid]="'crew-' + c.name">
                  <td class="px-4 py-3">
                    <div class="font-medium text-fg">{{ c.name }}</div>
                    <div class="text-xs text-fg-muted">{{ c.employee_code }}</div>
                  </td>
                  <td class="px-4 py-3">{{ c.role === 'driver' ? 'Driver' : 'Conductor' }}</td>
                  <td class="px-4 py-3">
                    @if (c.role === 'driver') {
                      <div>{{ c.license_no || '—' }}</div>
                      @if (c.license_expiry) {
                        <ui-badge [tone]="tone(c)">
                          {{ c.license_state === 'expired' ? 'Expired' : 'Until' }}
                          {{ c.license_expiry | date: 'd MMM y' }}
                        </ui-badge>
                      }
                    } @else {
                      <span class="text-fg-muted">—</span>
                    }
                  </td>
                  <td class="px-4 py-3 tabular-nums">{{ c.phone || '—' }}</td>
                  <td class="px-4 py-3">{{ c.vehicles || '—' }}</td>
                  <td class="px-4 py-3">
                    <div class="flex justify-end gap-1" *hasPermission="managePerm">
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="pencil"
                        [attr.aria-label]="'Edit ' + c.name"
                        (click)="open(c)"
                      ></button>
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Remove ' + c.name"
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
export class CrewPage {
  private readonly api = inject(TransportApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly items = signal<Crew[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    void this.load();
  }

  protected tone(c: Crew) {
    return expiryTone(c.license_state);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(await firstValueFrom(this.api.crew()));
    } catch (e) {
      this.error.set(trError(e));
    }
  }

  protected open(c?: Crew): void {
    this.drawer
      .open<Crew, CrewFormData>(CrewDrawer, {
        crew: c,
        save: (input) =>
          firstValueFrom(c ? this.api.updateCrew(c.id, input) : this.api.addCrew(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(c ? 'Saved' : 'Added to the crew', saved.name);
        void this.load();
      });
  }

  protected async remove(c: Crew): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Remove ${c.name} from the crew?`,
      message: 'They stay on your staff list. Take them off their vehicle first.',
      confirmText: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.removeCrew(c.id));
      this.toast.success('Removed from the crew');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t remove them', trError(e));
    }
  }
}
