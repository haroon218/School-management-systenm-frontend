import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { cleanParams, type ItemResponse } from '../../core/http/api.models';
import {
  keyFromLabel,
  type CustomEntity,
  type CustomField,
  type CustomFieldInput,
} from './custom-fields.models';

/** Custom field definitions: CRUD for settings, and a cached active list for forms and profiles. */
@Injectable({ providedIn: 'root' })
export class CustomFieldsApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly url = `${environment.apiUrl}/custom-fields`;
  private readonly cache = new Map<CustomEntity, Observable<CustomField[]>>();
  private demoBackend?: CustomFieldsDemo;

  private demo<T>(fn: (d: CustomFieldsDemo) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new CustomFieldsDemo());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(200));
  }

  /** Active fields of a record type, cached until a definition changes. */
  active(entity: CustomEntity): Observable<CustomField[]> {
    let c = this.cache.get(entity);
    if (!c) {
      c = this.list(entity).pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.cache.set(entity, c);
    }
    return c;
  }

  list(entity: CustomEntity, includeInactive = false): Observable<CustomField[]> {
    return (
      this.demo((d) => d.list(entity, includeInactive)) ??
      this.http
        .get<ItemResponse<CustomField[]>>(this.url, {
          params: cleanParams({
            entity,
            include_inactive: includeInactive ? 'true' : undefined,
          }),
        })
        .pipe(map((r) => r.data))
    );
  }

  save(id: string | null, input: CustomFieldInput): Observable<CustomField> {
    const req =
      this.demo((d) => d.save(id, input)) ??
      (id
        ? this.http.patch<ItemResponse<CustomField>>(`${this.url}/${id}`, input)
        : this.http.post<ItemResponse<CustomField>>(this.url, input)
      ).pipe(map((r) => r.data));
    return req.pipe(tap(() => this.cache.clear()));
  }

  remove(id: string): Observable<void> {
    return (
      this.demo((d) => d.remove(id)) ??
      this.http.delete<void>(`${this.url}/${id}`).pipe(map(() => undefined))
    ).pipe(tap(() => this.cache.clear()));
  }

  order(entity: CustomEntity, ids: string[]): Observable<void> {
    return (
      this.demo((d) => d.order(entity, ids)) ??
      this.http.put<void>(`${this.url}/order`, { entity, ids }).pipe(map(() => undefined))
    ).pipe(tap(() => this.cache.clear()));
  }
}

const fail = (status: number, code: string, detail: string, field?: string) =>
  new HttpErrorResponse({
    status,
    error: {
      type: '',
      title: detail,
      status,
      code,
      detail,
      errors: field ? [{ field, code, message: detail }] : undefined,
    },
  });

/** In-memory definitions for the demo workspace. */
export class CustomFieldsDemo {
  private seq = 0;
  private rows: CustomField[] = [
    this.make('student', 'house', 'House', 'select', ['Red', 'Blue', 'Green', 'Yellow'], true),
    this.make('student', 'transport_needed', 'Needs school transport', 'boolean', [], false),
    this.make('guardian', 'office_phone', 'Office phone', 'phone', [], false),
    this.make('employee', 'cnic', 'CNIC', 'text', [], true),
  ];

  private make(
    entity: CustomEntity,
    key: string,
    label: string,
    type: CustomField['type'],
    options: string[],
    inList: boolean,
  ): CustomField {
    return {
      id: `cf-${++this.seq}`,
      entity,
      key,
      label,
      type,
      options,
      required: false,
      help: '',
      in_list: inList,
      sort_order: this.seq,
      is_active: true,
    };
  }

  list(entity: CustomEntity, inactive: boolean): CustomField[] {
    return this.rows
      .filter((r) => r.entity === entity && (inactive || r.is_active))
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  save(id: string | null, i: CustomFieldInput): CustomField {
    if (!i.label?.trim()) throw fail(422, 'validation_failed', 'Enter a label.', 'label');
    if ((i.type === 'select' || i.type === 'multiselect') && !i.options?.length)
      throw fail(422, 'validation_failed', 'Add at least one option.', 'options');
    if (id) {
      const r = this.rows.find((x) => x.id === id);
      if (!r) throw fail(404, 'not_found', 'Field not found.');
      Object.assign(r, { ...i, entity: r.entity, key: r.key, type: r.type });
      return r;
    }
    const key = i.key || keyFromLabel(i.label);
    if (this.rows.some((r) => r.entity === i.entity && r.key === key))
      throw fail(422, 'validation_failed', 'Another field already uses this key.', 'key');
    const r = {
      ...this.make(i.entity!, key, i.label.trim(), i.type!, i.options ?? [], !!i.in_list),
      required: !!i.required,
      help: i.help ?? '',
      is_active: i.is_active ?? true,
    };
    this.rows.push(r);
    return r;
  }

  remove(id: string): void {
    this.rows = this.rows.filter((r) => r.id !== id);
  }

  order(entity: CustomEntity, ids: string[]): void {
    ids.forEach((id, i) => {
      const r = this.rows.find((x) => x.id === id && x.entity === entity);
      if (r) r.sort_order = i + 1;
    });
  }
}
