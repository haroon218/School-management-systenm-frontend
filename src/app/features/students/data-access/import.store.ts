import { computed, inject } from '@angular/core';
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
import {
  autoMap,
  checkMapping,
  isBusy,
  mappingOverrides,
  parseCsv,
  type StudentImport,
} from './import.models';
import { StudentsApi } from './students.api';

interface State {
  fileName: string | null;
  csv: string;
  headers: string[];
  /** First data rows, for sample values on the mapping step. */
  samples: string[][];
  rowCount: number;
  mapping: Record<string, string>;
  job: StudentImport | null;
  /** POST in flight (upload or commit). */
  sending: boolean;
  /** Polling failed (network); the job may still be running. */
  pollError: boolean;
  history: StudentImport[];
  historyLoading: boolean;
}

const initial: State = {
  fileName: null,
  csv: '',
  headers: [],
  samples: [],
  rowCount: 0,
  mapping: {},
  job: null,
  sending: false,
  pollError: false,
  history: [],
  historyLoading: false,
};

const POLL_MS = 1000;

/** /students/import: file → mapping → server validation → commit, polling the background job. */
export const ImportStore = signalStore(
  withState<State>(initial),
  withComputed((s) => ({
    mappingError: computed(() => (s.headers().length ? checkMapping(s.mapping()) : null)),
    mappedCount: computed(() => Object.values(s.mapping()).filter(Boolean).length),
    busy: computed(() => isBusy(s.job()?.status)),
    validRows: computed(() => {
      const j = s.job();
      return j ? j.total_rows - j.error_rows : 0;
    }),
  })),
  withMethods((store, api = inject(StudentsApi)) => {
    let pollToken = 0;
    const poll = async (id: string): Promise<void> => {
      const token = ++pollToken;
      while (token === pollToken) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (token !== pollToken) return;
        try {
          const job = await firstValueFrom(api.getImport(id));
          if (token !== pollToken) return;
          patchState(store, { job, pollError: false });
          if (!isBusy(job.status)) return;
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
      resumePolling(): void {
        const j = store.job();
        if (j && isBusy(j.status)) void poll(j.id);
      },
    };
  }),
  withMethods((store, api = inject(StudentsApi), ctx = inject(TenantContext)) => ({
    async loadHistory(): Promise<void> {
      patchState(store, { historyLoading: true });
      try {
        const all = await firstValueFrom(api.imports());
        const branch = ctx.branchId();
        patchState(store, {
          history: all.filter((i) => !branch || !i.branch_id || i.branch_id === branch).slice(0, 5),
        });
      } catch {
        patchState(store, { history: [] });
      } finally {
        patchState(store, { historyLoading: false });
      }
    },

    /** Reads the chosen file; returns an error message when it can't be used. */
    setFile(name: string, text: string): string | null {
      const { headers, rows } = parseCsv(text);
      if (!headers.length || headers.every((h) => !h)) return 'The file is empty.';
      if (!rows.length) return 'The file has a header row but no students.';
      patchState(store, {
        fileName: name,
        csv: text,
        headers,
        samples: rows.slice(0, 3),
        rowCount: rows.length,
        mapping: autoMap(headers),
        job: null,
      });
      return null;
    },

    setMapping(header: string, field: string): void {
      patchState(store, { mapping: { ...store.mapping(), [header]: field } });
    },

    resetMapping(): void {
      patchState(store, { mapping: autoMap(store.headers()) });
    },

    /** Uploads the CSV and starts validation. Throws the HTTP error for the page. */
    async start(yearId: string | null): Promise<void> {
      const branch = ctx.branchId();
      if (!branch) throw new Error('No branch selected');
      store.stopPolling();
      patchState(store, { sending: true, pollError: false });
      try {
        const usesClass = Object.values(store.mapping()).includes('class');
        const job = await firstValueFrom(
          api.startImport({
            branch_id: branch,
            academic_year_id: usesClass && yearId ? yearId : undefined,
            file_name: store.fileName() ?? undefined,
            csv: store.csv(),
            mapping: mappingOverrides(store.headers(), store.mapping()),
          }),
        );
        patchState(store, { job });
        store.resumePolling();
      } finally {
        patchState(store, { sending: false });
      }
    },

    /** Starts the commit job. Throws the HTTP error for the page. */
    async commit(skipInvalid: boolean): Promise<void> {
      const j = store.job();
      if (!j) return;
      patchState(store, { sending: true, pollError: false });
      try {
        const job = await firstValueFrom(api.commitImport(j.id, skipInvalid));
        patchState(store, { job });
        store.resumePolling();
      } finally {
        patchState(store, { sending: false });
      }
    },

    /** Opens an earlier import (from the history list). */
    async open(job: StudentImport): Promise<void> {
      store.stopPolling();
      patchState(store, { ...initial, history: store.history(), job });
      try {
        // The list omits row errors and the preview.
        patchState(store, { job: await firstValueFrom(api.getImport(job.id)) });
      } catch {
        patchState(store, { pollError: true });
      }
      store.resumePolling();
    },

    reset(): void {
      store.stopPolling();
      patchState(store, { ...initial, history: store.history() });
    },
  })),
  withHooks({
    onInit(store) {
      void store.loadHistory();
    },
    onDestroy(store) {
      store.stopPolling();
    },
  }),
);
