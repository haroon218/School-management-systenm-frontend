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
import type {
  DiscountStatus,
  DiscountType,
  StudentDiscount,
  StudentDiscountCreate,
} from './fees.models';

interface State {
  discounts: StudentDiscount[];
  types: DiscountType[];
  status: DiscountStatus | 'all';
  loading: boolean;
  error: string | null;
}

/** /fees/discounts: discounts granted to students for the switcher year, with approval. */
export const StudentDiscountsStore = signalStore(
  withState<State>({ discounts: [], types: [], status: 'pending', loading: false, error: null }),
  withComputed((s) => ({
    visible: computed(() =>
      s.status() === 'all' ? s.discounts() : s.discounts().filter((d) => d.status === s.status()),
    ),
    counts: computed(() => {
      const c: Record<string, number> = { all: s.discounts().length };
      for (const d of s.discounts()) c[d.status] = (c[d.status] ?? 0) + 1;
      return c;
    }),
    /** Types a person can grant by hand. */
    grantable: computed(() => s.types().filter((t) => t.rule === 'manual' && t.is_active)),
  })),
  withMethods((store, api = inject(FeesApi), ctx = inject(TenantContext)) => ({
    async load(): Promise<void> {
      const year = ctx.academicYearId();
      patchState(store, { loading: true, error: null });
      try {
        const [discounts, types] = await Promise.all([
          year
            ? firstValueFrom(api.studentDiscounts({ academic_year_id: year }))
            : Promise.resolve([]),
          firstValueFrom(api.discountTypes()),
        ]);
        patchState(store, { discounts, types, loading: false });
      } catch (e) {
        patchState(store, {
          loading: false,
          error: toProblem(e).detail ?? 'Could not load discounts',
        });
      }
    },
  })),
  withMethods((store, api = inject(FeesApi)) => ({
    setStatus(status: DiscountStatus | 'all'): void {
      patchState(store, { status });
    },
    /** Throws the HTTP error for the caller. */
    async grant(input: StudentDiscountCreate): Promise<StudentDiscount> {
      const d = await firstValueFrom(api.grantDiscount(input));
      patchState(store, { discounts: [d, ...store.discounts()] });
      return d;
    },
    async decide(
      id: string,
      action: 'approve' | 'reject' | 'revoke',
      note?: string,
    ): Promise<StudentDiscount> {
      const d = await firstValueFrom(api.decideDiscount(id, action, note));
      patchState(store, { discounts: store.discounts().map((x) => (x.id === id ? d : x)) });
      return d;
    },
  })),
  withHooks({
    onInit(store, ctx = inject(TenantContext)) {
      effect(() => {
        ctx.branchId();
        ctx.academicYearId();
        untracked(() => void store.load());
      });
    },
  }),
);
