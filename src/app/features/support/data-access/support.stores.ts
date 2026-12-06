import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import type { Ticket, TicketThread } from '../../../shared/support/support.models';
import { SupportApi, errorText } from './support.api';

/** `/support` — the school's tickets. */
export const SupportTicketsStore = signalStore(
  withState<{ items: Ticket[]; loaded: boolean; error: string | null }>({
    items: [],
    loaded: false,
    error: null,
  }),
  withComputed((store) => ({
    active: computed(() => store.items().filter((t) => t.status !== 'resolved')),
    resolved: computed(() => store.items().filter((t) => t.status === 'resolved')),
    replies: computed(() => store.items().filter((t) => t.unread).length),
  })),
  withMethods((store, api = inject(SupportApi)) => ({
    async load(): Promise<void> {
      patchState(store, { error: null });
      try {
        patchState(store, { items: await api.tickets(), loaded: true });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load your tickets') });
      }
    },
  })),
  withHooks({ onInit: (store) => void store.load() }),
);

/** `/support/:id` — one ticket and its conversation. */
export const SupportTicketStore = signalStore(
  withState<{ ticket: TicketThread | null; error: string | null; sending: boolean }>({
    ticket: null,
    error: null,
    sending: false,
  }),
  withMethods((store, api = inject(SupportApi)) => ({
    async load(id: string): Promise<void> {
      patchState(store, { error: null, ticket: null });
      try {
        patchState(store, { ticket: await api.ticket(id) });
      } catch (e) {
        patchState(store, { error: errorText(e, 'Could not load this ticket') });
      }
    },
    /** Sends a reply; resolves to an error message, or null when it went. */
    async reply(body: string): Promise<string | null> {
      const t = store.ticket();
      if (!t) return null;
      patchState(store, { sending: true });
      try {
        patchState(store, { ticket: await api.reply(t.id, body) });
        return null;
      } catch (e) {
        return errorText(e, 'Could not send your reply');
      } finally {
        patchState(store, { sending: false });
      }
    },
    async resolve(): Promise<string | null> {
      const t = store.ticket();
      if (!t) return null;
      try {
        patchState(store, { ticket: await api.resolve(t.id) });
        return null;
      } catch (e) {
        return errorText(e, 'Could not resolve the ticket');
      }
    },
  })),
);
