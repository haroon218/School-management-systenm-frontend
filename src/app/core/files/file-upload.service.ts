import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, concatMap, filter, last, map, merge, of, share, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ItemResponse } from '../http/api.models';

/** What a file is for; decides permissions, allowed types and size on the server (backend D031). */
export type FileOwnerType =
  | 'student_document'
  | 'application_document'
  | 'student_photo'
  | 'employee_document'
  | 'employee_photo'
  | 'import'
  | 'school_logo'
  | 'announcement'
  | 'homework'
  | 'study_material';

export interface StoredFile {
  id: string;
  owner_type: FileOwnerType;
  owner_id: string | null;
  file_name: string;
  mime: string;
  size_bytes: number;
  status: 'pending' | 'ready';
  uploaded_by: string;
  created_at: string;
}

interface SignedUrl {
  method: 'PUT' | 'GET';
  url: string;
  headers?: Record<string, string>;
  expires_at: string;
}

export type UploadEvent =
  { kind: 'progress'; percent: number } | { kind: 'done'; file: StoredFile };

/**
 * Uploads straight to object storage: register (POST /files/uploads) → PUT the bytes to the pre-signed URL
 * (no auth header; it isn't our API) → confirm (POST /files/{id}/complete).
 */
@Injectable({ providedIn: 'root' })
export class FileUploadService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  upload(file: File, ownerType: FileOwnerType, ownerId?: string): Observable<UploadEvent> {
    const body = {
      owner_type: ownerType,
      owner_id: ownerId,
      file_name: file.name,
      mime: file.type || 'application/octet-stream',
      size_bytes: file.size,
    };
    return this.http
      .post<ItemResponse<{ file: StoredFile; upload: SignedUrl }>>(
        `${this.api}/files/uploads`,
        body,
      )
      .pipe(
        switchMap(({ data }) => {
          const put$ = this.http
            .put(data.upload.url, file, {
              headers: data.upload.headers,
              reportProgress: true,
              observe: 'events',
            })
            .pipe(
              filter(
                (e) => e.type === HttpEventType.UploadProgress || e.type === HttpEventType.Response,
              ),
              share(), // one PUT feeds both the progress and the completion streams
            );
          const progress$ = put$.pipe(
            filter((e) => e.type === HttpEventType.UploadProgress),
            map((e) => ({
              kind: 'progress' as const,
              percent: e.total ? Math.min(99, Math.round((100 * e.loaded) / e.total)) : 0,
            })),
          );
          const done$ = put$.pipe(
            last(),
            concatMap(() =>
              this.http.post<ItemResponse<StoredFile>>(
                `${this.api}/files/${data.file.id}/complete`,
                {},
              ),
            ),
            map((r) => ({ kind: 'done' as const, file: r.data })),
          );
          return merge(of({ kind: 'progress' as const, percent: 0 }), progress$, done$);
        }),
      );
  }

  /** A short-lived download link (open it right away). */
  downloadUrl(id: string): Observable<string> {
    return this.http
      .get<ItemResponse<{ file: StoredFile; download: SignedUrl }>>(`${this.api}/files/${id}`)
      .pipe(map((r) => r.data.download.url));
  }
}
