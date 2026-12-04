import { HttpErrorResponse } from '@angular/common/http';

/** Response envelopes — mirror backend docs/API_CONVENTIONS.md. */
export interface ItemResponse<T> {
  data: T;
}

export interface ListMeta {
  next_cursor?: string;
  has_more: boolean;
  limit?: number;
  page?: number;
  page_size?: number;
  total?: number;
}

export interface ListResponse<T> {
  data: T[];
  meta: ListMeta;
}

export interface ListParams {
  q?: string;
  limit?: number;
  cursor?: string;
  sort?: string;
  [filter: string]: string | number | boolean | undefined;
}

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

/** RFC 9457 problem body. */
export interface ApiProblem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  request_id?: string;
  errors?: FieldError[];
}

/** Extracts a problem from any HTTP error (network errors become code `network_error`). */
export function toProblem(err: unknown): ApiProblem {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return {
        type: '',
        title: 'Network error',
        status: 0,
        code: 'network_error',
        detail: 'Cannot reach the server.',
      };
    }
    if (err.error && typeof err.error === 'object' && 'code' in err.error)
      return err.error as ApiProblem;
    return {
      type: '',
      title: err.statusText,
      status: err.status,
      code: 'http_' + err.status,
      detail: err.message,
    };
  }
  return { type: '', title: 'Error', status: 0, code: 'unknown', detail: String(err) };
}

/** Drops undefined/empty params so they are not sent as "undefined". */
export function cleanParams(p: ListParams): Record<string, string | number | boolean> {
  return Object.fromEntries(
    Object.entries(p).filter(([, v]) => v !== undefined && v !== ''),
  ) as Record<string, string | number | boolean>;
}
