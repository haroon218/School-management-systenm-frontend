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
import { FoToolbar } from '../components/fo-toolbar';
import { FrontOfficeNav } from '../components/front-office-nav';
import { HandoverDrawer, type HandoverData } from '../components/handover.drawer';
import { PostDrawer, type PostFormData } from '../components/post.drawer';
import { FrontOfficeApi } from '../data-access/front-office.api';
import { POST_KINDS, foError, label, type Postal } from '../data-access/front-office.models';
import { MANAGE } from '../data-access/front-office.perms';

/** `/front-office/post` — letters, parcels and couriers in and out; incoming post is handed over. */
@Component({
  selector: 'app-post-page',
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
      title="Post & couriers"
      description="What came in, what went out, and who collected it."
      [breadcrumbs]="[{ label: 'Front office', link: '/front-office' }, { label: 'Post' }]"
    >
      <button uiButton icon="mail" *hasPermission="managePerm" (click)="open()">Log post</button>
    </ui-page-header>
    <app-front-office-nav />

    <app-fo-toolbar
      searchLabel="Search post"
      placeholder="Sender, recipient, subject or tracking no."
      [dateOff]="pending()"
      [(date)]="day"
      [(q)]="q"
    >
      <label class="sr-only" for="po-filter-dir">Direction</label>
      <select
        uiSelect
        id="po-filter-dir"
        class="w-36"
        [ngModel]="direction()"
        (ngModelChange)="direction.set($event)"
      >
        <option value="">In and out</option>
        <option value="in">Received</option>
        <option value="out">Sent</option>
      </select>
      <ui-switch [checked]="pending()" (checkedChange)="pending.set($event)">
        Not handed over
      </ui-switch>
    </app-fo-toolbar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the post log" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else if (items() === null) {
      <ui-card><ui-skeleton class="h-40" /></ui-card>
    } @else if (!items()!.length) {
      <ui-card>
        <ui-empty-state
          icon="mail"
          [title]="pending() ? 'Everything is handed over' : 'No post'"
          [description]="q() ? 'Nothing matches your search.' : 'Log post as it arrives or leaves.'"
        />
      </ui-card>
    } @else {
      <ui-card flush>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border text-left text-xs text-fg-muted">
                <th class="px-4 py-2.5 font-medium">Date</th>
                <th class="px-4 py-2.5 font-medium">From / to</th>
                <th class="px-4 py-2.5 font-medium">Item</th>
                <th class="px-4 py-2.5 font-medium">For / by</th>
                <th class="px-4 py-2.5 font-medium">Status</th>
                <th class="px-4 py-2.5"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              @for (p of items(); track p.id) {
                <tr [attr.data-testid]="'post-' + p.party">
                  <td class="px-4 py-3 whitespace-nowrap tabular-nums">
                    {{ p.date | date: 'd MMM' }}
                  </td>
                  <td class="px-4 py-3">
                    <ui-badge [tone]="p.direction === 'in' ? 'primary' : 'neutral'">
                      {{ p.direction === 'in' ? 'In' : 'Out' }}
                    </ui-badge>
                    <span class="ml-2 font-medium text-fg">{{ p.party }}</span>
                  </td>
                  <td class="px-4 py-3">
                    <div>{{ kind(p.kind) }}{{ p.subject ? ' · ' + p.subject : '' }}</div>
                    @if (p.courier || p.reference_no) {
                      <div class="text-xs text-fg-muted">{{ p.courier }} {{ p.reference_no }}</div>
                    }
                  </td>
                  <td class="px-4 py-3">{{ p.internal_party || '—' }}</td>
                  <td class="px-4 py-3">
                    @if (p.direction === 'out') {
                      <span class="text-fg-muted">Sent</span>
                    } @else if (p.handed_over_at) {
                      <div>To {{ p.handed_over_to }}</div>
                      <div class="text-xs text-fg-muted">
                        {{ p.handed_over_at | date: 'd MMM, h:mm a' }}
                      </div>
                    } @else {
                      <ui-badge tone="warning">At the desk</ui-badge>
                    }
                  </td>
                  <td class="px-4 py-3">
                    <div class="flex justify-end gap-1" *hasPermission="managePerm">
                      @if (p.direction === 'in' && !p.handed_over_at) {
                        <button uiButton variant="outline" size="sm" (click)="handOver(p)">
                          Hand over
                        </button>
                      }
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="pencil"
                        [attr.aria-label]="'Edit post from ' + p.party"
                        (click)="open(p)"
                      ></button>
                      <button
                        uiButton
                        variant="ghost"
                        size="sm"
                        icon="trash"
                        [attr.aria-label]="'Delete post from ' + p.party"
                        (click)="remove(p)"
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
export class PostPage {
  private readonly api = inject(FrontOfficeApi);
  private readonly drawer = inject(DrawerService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  protected readonly managePerm = MANAGE;
  protected readonly day = signal<string | null>(todayIso());
  protected readonly q = signal('');
  protected readonly direction = signal('');
  protected readonly pending = signal(false);
  protected readonly items = signal<Postal[] | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.day();
      this.q();
      this.direction();
      this.pending();
      untracked(() => void this.load());
    });
  }

  protected kind(k: string): string {
    return label(POST_KINDS, k);
  }

  async load(): Promise<void> {
    this.error.set(null);
    this.items.set(null);
    try {
      this.items.set(
        await firstValueFrom(
          this.api.post({ date: this.day(), q: this.q() }, this.direction(), this.pending()),
        ),
      );
    } catch (e) {
      this.error.set(foError(e));
    }
  }

  protected open(p?: Postal): void {
    this.drawer
      .open<Postal, PostFormData>(PostDrawer, {
        post: p,
        save: (input) =>
          firstValueFrom(p ? this.api.updatePost(p.id, input) : this.api.logPost(input)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success(p ? 'Saved' : 'Post logged', saved.party);
        void this.load();
      });
  }

  protected handOver(p: Postal): void {
    this.drawer
      .open<Postal, HandoverData>(HandoverDrawer, {
        post: p,
        save: (to) => firstValueFrom(this.api.handOver(p.id, to)),
      })
      .closed.subscribe((saved) => {
        if (!saved) return;
        this.toast.success('Handed over', `To ${saved.handed_over_to}`);
        void this.load();
      });
  }

  protected async remove(p: Postal): Promise<void> {
    const ok = await this.dialog.confirm({
      title: `Delete the post from ${p.party}?`,
      message: 'Use this for entries made by mistake.',
      confirmText: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.api.deletePost(p.id));
      this.toast.success('Entry deleted');
      void this.load();
    } catch (e) {
      this.toast.error('Couldn’t delete it', foError(e));
    }
  }
}
