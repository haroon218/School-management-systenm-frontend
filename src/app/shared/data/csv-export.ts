import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { cleanParams, toProblem, type ListParams } from '../../core/http/api.models';
import { SILENT_ERRORS } from '../../core/http/error.interceptor';
import { ToastService } from '../ui/toast/toast';
import { saveBlob } from '../utils/download';
import { csvName, toCsv, type CsvCell } from '../utils/csv';

export interface CsvRequest {
  /** API path of the export, e.g. `/students/export.csv`. */
  path: string;
  /** The list's current filters. */
  params?: Record<string, string | number | boolean | null | undefined>;
  /** File name base: `students` → `students-2026-12-06.csv`. */
  name: string;
  /** Demo mode has no API: the rows to write instead (header first), usually from the loaded page. */
  demo: () => CsvCell[][];
}

/** Downloads a list as CSV (API 5.4, D079) with the user's token, and reports failures as a toast. */
@Injectable({ providedIn: 'root' })
export class CsvExport {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  /** The path being exported, for a button's loading state. */
  readonly busy = signal<string | null>(null);

  async download(req: CsvRequest): Promise<void> {
    if (this.busy()) return;
    this.busy.set(req.path);
    try {
      const blob = this.auth.isDemo()
        ? new Blob([toCsv(req.demo())], { type: 'text/csv;charset=utf-8' })
        : await firstValueFrom(
            this.http.get(`${environment.apiUrl}${req.path}`, {
              params: cleanParams(
                Object.fromEntries(
                  Object.entries(req.params ?? {}).filter(([, v]) => v != null),
                ) as ListParams,
              ),
              responseType: 'blob',
              context: new HttpContext().set(SILENT_ERRORS, true),
            }),
          );
      saveBlob(blob, csvName(req.name));
    } catch (e) {
      const p = await problemOf(e);
      this.toast.error("Couldn't export", p ?? 'Please try again.');
    } finally {
      this.busy.set(null);
    }
  }
}

/** A blob error body is JSON problem text; read its detail. */
async function problemOf(e: unknown): Promise<string | undefined> {
  const body = (e as { error?: unknown })?.error;
  if (body instanceof Blob) {
    try {
      return (JSON.parse(await body.text()) as { detail?: string }).detail;
    } catch {
      return undefined;
    }
  }
  return toProblem(e).detail;
}
