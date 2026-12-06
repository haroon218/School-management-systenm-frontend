import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { AuthService } from '../../../core/auth/auth.service';
import type {
  SupportInbox,
  TicketThread,
  TriageInput,
} from '../../../shared/support/support.models';
import type { Announcement } from './announcements.models';
import { PlatformApi, errorText } from './platform.api';
import {
  matches,
  type Plan,
  type PlatformAnalytics,
  type PlatformTenant,
  type PlatformTenantDetail,
  type TenantFilters,
} from './platform.models';

/** `/platform` — analytics plus the tenant list (for the "needs attention" panel). */
export const PlatformOverviewStore = signalStore(
  withState<{
    analytics: PlatformAnalytics | null;
    tenants: PlatformTenant[];
    error: string | null;
  }>({
    analytics: null,
    tenants: [],
    error: null,
  }),
  withMethods((store, api = inject(PlatformApi)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        const [analytics, tenants] = await Promise.all([api.analytics(), api.tenants()]);
        patchState(store, { analytics, tenants });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load the platform overview') });
      }
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);

/** `/platform/tenants` — every school, filtered in the browser (the API returns them all, D080). */
export const PlatformTenantsStore = signalStore(
  withState<{
    tenants: PlatformTenant[];
    plans: Plan[];
    loaded: boolean;
    error: string | null;
    filters: TenantFilters;
  }>({
    tenants: [],
    plans: [],
    loaded: false,
    error: null,
    filters: { q: '', status: '', plan: '' },
  }),
  withComputed((store) => ({
    visible: computed(() => store.tenants().filter((t) => matches(t, store.filters()))),
    /** Counts per status for the tabs, after the search and plan filters. */
    counts: computed(() => {
      const f = { ...store.filters(), status: '' as const };
      const out: Record<string, number> = { all: 0 };
      for (const t of store.tenants()) {
        if (!matches(t, f)) continue;
        out['all']++;
        out[t.status] = (out[t.status] ?? 0) + 1;
      }
      return out;
    }),
  })),
  withMethods((store, api = inject(PlatformApi)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        const [tenants, plans] = await Promise.all([api.tenants(), api.plans()]);
        patchState(store, { tenants, plans, loaded: true });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load schools') });
      }
    },
    setFilters(f: Partial<TenantFilters>): void {
      patchState(store, { filters: { ...store.filters(), ...f } });
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);

/** `/platform/tenants/:id` — one school; reloaded by the page with its id. */
export const PlatformTenantStore = signalStore(
  withState<{ tenant: PlatformTenantDetail | null; plans: Plan[]; error: string | null }>({
    tenant: null,
    plans: [],
    error: null,
  }),
  withMethods((store, api = inject(PlatformApi)) => ({
    async load(id: string): Promise<void> {
      patchState(store, { error: null, tenant: null });
      try {
        const [tenant, plans] = await Promise.all([api.tenant(id), api.plans()]);
        patchState(store, { tenant, plans });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load this school') });
      }
    },
    set(tenant: PlatformTenantDetail): void {
      patchState(store, { tenant });
    },
  })),
);

/** `/platform/announcements` — every platform announcement. */
export const AnnouncementsStore = signalStore(
  withState<{ items: Announcement[]; loaded: boolean; error: string | null }>({
    items: [],
    loaded: false,
    error: null,
  }),
  withMethods((store, api = inject(PlatformApi)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        patchState(store, { items: await api.announcements(), loaded: true });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load announcements') });
      }
    },
    /** Puts a saved or archived announcement in place (new ones first). */
    upsert(a: Announcement): void {
      const items = store.items();
      const i = items.findIndex((x) => x.id === a.id);
      patchState(store, {
        items: i < 0 ? [a, ...items] : items.map((x) => (x.id === a.id ? a : x)),
      });
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);

export type InboxView = 'active' | 'open' | 'answered' | 'mine' | 'resolved';

/** `/platform/support` — every school's tickets; filtered in the browser (the inbox is small). */
export const SupportInboxStore = signalStore(
  withState<{ inbox: SupportInbox | null; error: string | null; view: InboxView; q: string }>({
    inbox: null,
    error: null,
    view: 'active',
    q: '',
  }),
  withComputed((store, auth = inject(AuthService)) => ({
    visible: computed(() => {
      const inbox = store.inbox();
      if (!inbox) return [];
      const q = store.q().trim().toLowerCase().replace(/^#/, '');
      const me = auth.me()?.id;
      return inbox.items.filter((t) => {
        const v = store.view();
        if (v === 'active' && t.status === 'resolved') return false;
        if ((v === 'open' || v === 'answered' || v === 'resolved') && t.status !== v) return false;
        if (v === 'mine' && (t.status === 'resolved' || t.assignee?.id !== me)) return false;
        return (
          !q ||
          t.subject.toLowerCase().includes(q) ||
          !!t.school?.name.toLowerCase().includes(q) ||
          String(t.number) === q
        );
      });
    }),
  })),
  withMethods((store, api = inject(PlatformApi)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        patchState(store, { inbox: await api.supportInbox() });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load the support inbox') });
      }
    },
    setView(view: InboxView): void {
      patchState(store, { view });
    },
    setQuery(q: string): void {
      patchState(store, { q });
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);

/** `/platform/support/:id` — one ticket, its thread and triage. */
export const SupportDeskTicketStore = signalStore(
  withState<{
    ticket: TicketThread | null;
    agents: SupportInbox['agents'];
    error: string | null;
    sending: boolean;
    saving: boolean;
  }>({ ticket: null, agents: [], error: null, sending: false, saving: false }),
  withMethods((store, api = inject(PlatformApi)) => ({
    async load(id: string): Promise<void> {
      patchState(store, { error: null, ticket: null });
      try {
        const [ticket, inbox] = await Promise.all([api.supportTicket(id), api.supportInbox()]);
        patchState(store, { ticket, agents: inbox.agents });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load this ticket') });
      }
    },
    /** Resolves to an error message, or null when the reply went. */
    async reply(body: string): Promise<string | null> {
      const t = store.ticket();
      if (!t) return null;
      patchState(store, { sending: true });
      try {
        patchState(store, { ticket: await api.supportReply(t.id, body) });
        return null;
      } catch (e) {
        return errorText(e, 'Could not send the reply');
      } finally {
        patchState(store, { sending: false });
      }
    },
    async triage(input: TriageInput): Promise<string | null> {
      const t = store.ticket();
      if (!t) return null;
      patchState(store, { saving: true });
      try {
        patchState(store, { ticket: await api.triage(t.id, input) });
        return null;
      } catch (e) {
        return errorText(e, 'Could not update the ticket');
      } finally {
        patchState(store, { saving: false });
      }
    },
  })),
);
