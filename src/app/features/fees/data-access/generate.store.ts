import { computed, effect, inject, untracked } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { TenantContext } from '../../../core/auth/tenant-context';
import { toProblem } from '../../../core/http/api.models';
import { FeesApi } from './fees.api';
import type { ClassOption } from './fees.models';
import { InvoicesApi } from './invoices.api';
import {
  type BatchPreview,
  type BatchRequest,
  type InvoiceBatch,
  type InvoicePeriod,
  type SectionOption,
  monthsBetween,
} from './invoices.models';

const POLL_MS = 1200;

interface State {
  classes: ClassOption[];
  sections: SectionOption[];
  batches: InvoiceBatch[];
  /** The request the preview was computed for (the batch is created from it). */
  request: BatchRequest | null;
  preview: BatchPreview | null;
  batch: InvoiceBatch | null;
  loading: boolean;
  busy: boolean;
  pollError: boolean;
  error: string | null;
}

const busyStatus = (b: InvoiceBatch | null) => b?.status === 'queued' || b?.status === 'running';

/** /fees/generate: period → scope → preview → run the batch and poll it. */
export const GenerateStore = signalStore(
  withState<State>({
    classes: [],
    sections: [],
    batches: [],
    request: null,
    preview: null,
    batch: null,
    loading: false,
    busy: false,
    pollError: false,
    error: null,
  }),
  withComputed((s, ctx = inject(TenantContext)) => ({
    year: computed(() => ctx.academicYear()),
    months: computed(() => {
      const y = ctx.academicYear();
      return y?.start_date && y.end_date ? monthsBetween(y.start_date, y.end_date) : [];
    }),
    readOnly: computed(() => ctx.academicYear()?.status === 'closed'),
    running: computed(() => busyStatus(s.batch())),
    className: computed(() => {
      const m = new Map(s.classes().map((c) => [c.id, c.name]));
      return (id: string) => m.get(id) ?? 'Class';
    }),
  })),
  withMethods(
    (store, fees = inject(FeesApi), api = inject(InvoicesApi), ctx = inject(TenantContext)) => ({
      async load(): Promise<void> {
        const branch = ctx.branchId() ?? undefined;
        const year = ctx.academicYearId() ?? undefined;
        patchState(store, { loading: true, error: null, preview: null, request: null });
        try {
          const [classes, sections, batches] = await Promise.all([
            firstValueFrom(fees.classes(branch)),
            firstValueFrom(api.sections({ branch_id: branch, academic_year_id: year })).catch(
              () => [],
            ),
            firstValueFrom(api.batches()),
          ]);
          patchState(store, {
            classes: [...classes].sort((a, b) => a.sort - b.sort),
            sections,
            batches: batches.filter((b) => b.academic_year_id === year),
            loading: false,
          });
        } catch (e) {
          patchState(store, {
            loading: false,
            error: toProblem(e).detail ?? 'Could not load classes',
          });
        }
      },
    }),
  ),
  withMethods((store, api = inject(InvoicesApi), ctx = inject(TenantContext)) => {
    let pollToken = 0;
    const poll = async (id: string): Promise<void> => {
      const token = ++pollToken;
      while (token === pollToken) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (token !== pollToken) return;
        try {
          const batch = await firstValueFrom(api.batch(id));
          if (token !== pollToken) return;
          patchState(store, { batch, pollError: false });
          if (!busyStatus(batch)) {
            patchState(store, {
              batches: [batch, ...store.batches().filter((b) => b.id !== batch.id)],
            });
            return;
          }
        } catch {
          patchState(store, { pollError: true });
          return;
        }
      }
    };
    return {
      stopPolling(): void {
        pollToken++;
      },

      /** Computes the preview for a period and scope. Throws the HTTP error for the caller. */
      async computePreview(
        period: InvoicePeriod,
        classIds: string[],
        sectionIds: string[],
      ): Promise<void> {
        const request: BatchRequest = {
          ...period,
          branch_id: ctx.branchId()!,
          academic_year_id: ctx.academicYearId()!,
          ...(classIds.length ? { class_ids: classIds } : {}),
          ...(sectionIds.length ? { section_ids: sectionIds } : {}),
        };
        patchState(store, { busy: true, preview: null });
        try {
          const preview = await firstValueFrom(api.previewBatch(request));
          patchState(store, { preview, request });
        } finally {
          patchState(store, { busy: false });
        }
      },

      /** Queues the batch for the previewed request and polls it until done. */
      async run(): Promise<void> {
        const request = store.request();
        if (!request) return;
        patchState(store, { busy: true, pollError: false });
        try {
          const batch = await firstValueFrom(api.createBatch(request));
          patchState(store, { batch });
          void poll(batch.id);
        } finally {
          patchState(store, { busy: false });
        }
      },

      resumePolling(): void {
        const b = store.batch();
        if (b && busyStatus(b)) void poll(b.id);
      },

      reset(): void {
        pollToken++;
        patchState(store, { preview: null, request: null, batch: null, pollError: false });
      },
    };
  }),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => {
          store.reset();
          void store.load();
        });
      });
    },
    onDestroy(store) {
      store.stopPolling();
    },
  }),
);
