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
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toProblem } from '../../../core/http/api.models';
import {
  type TableColumn,
  ToastService,
  UiBadge,
  UiButton,
  UiCard,
  UiCellDef,
  UiDataTable,
  UiEmptyState,
  UiFilterBar,
  UiIcon,
  UiPageHeader,
  UiSelect,
  UiStatCard,
} from '../../../shared/ui';
import { CommsNav } from '../components/comms-nav';
import { CommsApi } from '../data-access/comms.api';
import {
  DELIVERY_STATUS,
  type Delivery,
  type DeliveryFilter,
  type DeliveryStat,
  EVENT_LABEL,
} from '../data-access/comms.models';

/** `/communication/deliveries` — every email and SMS the school sent, with failures and SMS usage. */
@Component({
  selector: 'app-deliveries-page',
  imports: [
    CommsNav,
    DatePipe,
    FormsModule,
    UiBadge,
    UiButton,
    UiCard,
    UiCellDef,
    UiDataTable,
    UiEmptyState,
    UiFilterBar,
    UiIcon,
    UiPageHeader,
    UiSelect,
    UiStatCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-page-header
      title="Delivery log"
      description="Emails and SMS messages sent by the school, newest first."
      [breadcrumbs]="[
        { label: 'Communication', link: '/communication' },
        { label: 'Delivery log' },
      ]"
    />
    <app-comms-nav />

    <div class="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <ui-stat-card
        label="Emails sent"
        icon="mail"
        [loading]="!stats()"
        [value]="total('email', 'sent')"
        hint="Last 30 days"
      />
      <ui-stat-card
        label="SMS sent"
        icon="phone"
        tone="info"
        [loading]="!stats()"
        [value]="total('sms', 'sent')"
        [hint]="units() + ' SMS credits used'"
      />
      <ui-stat-card
        label="Failed"
        icon="circle-alert"
        tone="danger"
        [loading]="!stats()"
        [value]="total(null, 'failed')"
        hint="After 5 attempts"
      />
      <ui-stat-card
        label="Waiting"
        icon="clock"
        tone="warning"
        [loading]="!stats()"
        [value]="total(null, 'queued')"
        hint="Queued or retrying"
      />
    </div>

    <ui-filter-bar
      class="mb-4"
      placeholder="Search name, address or subject"
      [search]="filter().q ?? ''"
      (searchChange)="set({ q: $event })"
      [activeCount]="activeCount()"
      (clear)="clear()"
    >
      <div class="w-32 shrink-0">
        <select
          uiSelect
          aria-label="Channel"
          [ngModel]="filter().channel ?? ''"
          (ngModelChange)="set({ channel: $event })"
        >
          <option value="">All channels</option>
          <option value="email">Email</option>
          <option value="sms">SMS</option>
        </select>
      </div>
      <div class="w-32 shrink-0">
        <select
          uiSelect
          aria-label="Status"
          [ngModel]="filter().status ?? ''"
          (ngModelChange)="set({ status: $event })"
        >
          <option value="">Any status</option>
          <option value="sent">Sent</option>
          <option value="queued">Queued</option>
          <option value="failed">Failed</option>
        </select>
      </div>
      <div class="w-44 shrink-0">
        <select
          uiSelect
          aria-label="Event"
          [ngModel]="filter().event_key ?? ''"
          (ngModelChange)="set({ event_key: $event })"
        >
          <option value="">All messages</option>
          @for (e of events; track e[0]) {
            <option [value]="e[0]">{{ e[1] }}</option>
          }
        </select>
      </div>
      @if (filter().announcement_id) {
        <button
          uiButton
          variant="outline"
          size="sm"
          icon="x"
          (click)="set({ announcement_id: undefined })"
        >
          One notice only
        </button>
      }
    </ui-filter-bar>

    @if (error(); as err) {
      <ui-card>
        <ui-empty-state icon="circle-alert" title="Couldn't load the log" [description]="err">
          <button uiButton variant="outline" (click)="load()">Try again</button>
        </ui-empty-state>
      </ui-card>
    } @else {
      <ui-card flush>
        <ui-data-table [columns]="columns" [rows]="items() ?? []" [loading]="!items()">
          <ng-template uiCell="recipient" let-row>
            <span class="flex items-center gap-2">
              <ui-icon
                [name]="row.channel === 'sms' ? 'phone' : 'mail'"
                [size]="14"
                class="shrink-0 text-fg-subtle"
              />
              <span class="min-w-0">
                <span class="block truncate text-fg">{{
                  row.recipient_name || row.recipient
                }}</span>
                <span class="block truncate text-xs text-fg-muted">{{ row.recipient }}</span>
              </span>
            </span>
          </ng-template>
          <ng-template uiCell="subject" let-row>
            <span class="block text-xs text-fg-muted">{{ eventLabel(row.event_key) }}</span>
            <span class="line-clamp-1 text-fg">{{
              row.subject || (row.channel === 'sms' ? 'SMS' : '—')
            }}</span>
          </ng-template>
          <ng-template uiCell="status" let-row>
            <ui-badge [tone]="statusMeta[asDelivery(row).status].tone" dot>{{
              statusMeta[asDelivery(row).status].label
            }}</ui-badge>
            @if (row.error) {
              <span class="mt-1 block max-w-56 text-xs text-danger">{{ row.error }}</span>
            }
          </ng-template>
          <ng-template uiCell="cost_units" let-row>
            {{ row.channel === 'sms' ? row.cost_units : '—' }}
          </ng-template>
          <ng-template uiCell="created_at" let-row>
            <span class="whitespace-nowrap">{{
              row.sent_at ?? row.created_at | date: 'MMM d, h:mm a'
            }}</span>
          </ng-template>
          <ui-empty-state
            empty
            icon="mail-check"
            [title]="activeCount() || filter().q ? 'Nothing matches' : 'Nothing sent yet'"
            [description]="
              activeCount() || filter().q
                ? 'Try other filters.'
                : 'Emails and SMS from notices and alerts appear here.'
            "
          />
        </ui-data-table>
        @if (cursor()) {
          <div class="border-t border-border px-4 py-3 text-center">
            <button uiButton variant="ghost" size="sm" [loading]="more()" (click)="loadMore()">
              Load more
            </button>
          </div>
        }
      </ui-card>
    }
  `,
})
export class DeliveriesPage {
  /** `?announcement_id=` narrows the log to one notice. */
  readonly announcement_id = input<string>();
  private readonly api = inject(CommsApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly statusMeta = DELIVERY_STATUS;
  protected readonly events = Object.entries(EVENT_LABEL);
  protected readonly filter = signal<DeliveryFilter>({});
  protected readonly items = signal<Delivery[] | null>(null);
  protected readonly cursor = signal<string | null>(null);
  protected readonly stats = signal<DeliveryStat[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly more = signal(false);
  private seq = 0;

  protected readonly columns: TableColumn<Delivery>[] = [
    { key: 'recipient', header: 'To' },
    { key: 'subject', header: 'Message', class: 'hidden md:table-cell' },
    { key: 'status', header: 'Status' },
    { key: 'cost_units', header: 'SMS parts', align: 'right', class: 'hidden sm:table-cell' },
    { key: 'created_at', header: 'When', class: 'hidden sm:table-cell' },
  ];

  protected readonly activeCount = computed(() => {
    const f = this.filter();
    return [f.channel, f.status, f.event_key, f.announcement_id].filter(Boolean).length;
  });
  protected readonly units = computed(() =>
    (this.stats() ?? []).filter((s) => s.channel === 'sms').reduce((n, s) => n + s.units, 0),
  );

  constructor() {
    effect(() => {
      const a = this.announcement_id();
      untracked(() => {
        this.filter.update((f) => ({ ...f, announcement_id: a || undefined }));
        void this.load();
      });
    });
    this.api.deliveryStats().subscribe({
      next: (s) => this.stats.set(s),
      error: () => this.stats.set([]),
    });
  }

  protected asDelivery(r: unknown): Delivery {
    return r as Delivery;
  }

  protected eventLabel(k: string): string {
    return EVENT_LABEL[k] ?? k;
  }

  protected total(channel: string | null, status: string): number {
    return (this.stats() ?? [])
      .filter((s) => (!channel || s.channel === channel) && s.status === status)
      .reduce((n, s) => n + s.count, 0);
  }

  protected set(p: Partial<DeliveryFilter>): void {
    this.filter.update((f) => ({ ...f, ...p }));
    if ('announcement_id' in p && !p.announcement_id)
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    void this.load();
  }

  protected clear(): void {
    this.filter.set({});
    if (this.announcement_id())
      void this.router.navigate([], { queryParams: {}, replaceUrl: true });
    void this.load();
  }

  async load(): Promise<void> {
    const mine = ++this.seq;
    this.error.set(null);
    this.items.set(null);
    try {
      const p = await firstValueFrom(this.api.deliveries(this.filter()));
      if (mine !== this.seq) return;
      this.items.set(p.items);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      if (mine === this.seq) this.error.set(toProblem(e).detail ?? 'Something went wrong.');
    }
  }

  protected async loadMore(): Promise<void> {
    const mine = this.seq;
    this.more.set(true);
    try {
      const p = await firstValueFrom(
        this.api.deliveries({ ...this.filter(), cursor: this.cursor()! }),
      );
      if (mine !== this.seq) return;
      this.items.update((i) => [...(i ?? []), ...p.items]);
      this.cursor.set(p.next_cursor);
    } catch (e) {
      this.toast.error("Couldn't load more", toProblem(e).detail);
    } finally {
      this.more.set(false);
    }
  }
}
