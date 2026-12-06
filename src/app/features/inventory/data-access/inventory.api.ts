import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import {
  cleanParams,
  type ItemResponse,
  type ListParams,
  type ListResponse,
} from '../../../core/http/api.models';
import { SILENT_ERRORS } from '../../../core/http/error.interceptor';
import { InventoryDemoBackend } from './inventory.demo';
import type {
  Asset,
  AssetFilter,
  AssetInput,
  Balance,
  DepreciationRun,
  DisposeInput,
  MoveInput,
  RoomOption,
  Category,
  Entry,
  EntryFilter,
  EntryInput,
  Item,
  ItemFilter,
  ItemInput,
  Movement,
  MyPurchase,
  Person,
  POAction,
  POFilter,
  POInput,
  PurchaseOrder,
  ReceiptInput,
  Sale,
  SaleFilter,
  SaleInput,
  Store,
  StoreInput,
  Unit,
  UnitInput,
  Vendor,
} from './inventory.models';

const silent = () => new HttpContext().set(SILENT_ERRORS, true);

interface StudentRow {
  id: string;
  full_name: string;
  admission_no: string;
  enrollment?: { class_name?: string; section_name?: string } | null;
}

interface EmployeeRow {
  id: string;
  full_name: string;
  employee_code: string;
  designation_name?: string;
}

/** Items, stores and stock entries (M19, D072). */
@Injectable({ providedIn: 'root' })
export class InventoryApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly api = environment.apiUrl;
  private demoBackend?: InventoryDemoBackend;

  private demo<T>(fn: (d: InventoryDemoBackend) => T): Observable<T> | null {
    if (!this.auth.isDemo()) return null;
    const d = (this.demoBackend ??= new InventoryDemoBackend());
    return defer(() => of(structuredClone(fn(d)) as T)).pipe(delay(250));
  }

  private req<T>(method: string, path: string, body?: unknown, params?: object): Observable<T> {
    return this.http
      .request<ItemResponse<T>>(method, `${this.api}${path}`, {
        body,
        params: params ? cleanParams(params as ListParams) : undefined,
        context: silent(),
      })
      .pipe(map((r) => r?.data as T));
  }

  private list<T>(path: string, params?: object): Observable<T[]> {
    return this.req<T[]>('GET', path, undefined, params).pipe(map((l) => l ?? []));
  }

  findEmployees(q: string): Observable<Person[]> {
    return (
      this.demo((d) => d.employees(q)) ??
      this.http
        .get<ListResponse<EmployeeRow>>(`${this.api}/employees`, {
          params: cleanParams({ q, status: 'active', limit: 10 } as ListParams),
          context: silent(),
        })
        .pipe(
          map((r) =>
            r.data.map((e) => ({
              id: e.id,
              name: e.full_name,
              code: e.employee_code,
              detail: e.designation_name ?? '',
            })),
          ),
        )
    );
  }

  categories(archived = false): Observable<Category[]> {
    return (
      this.demo((d) => d.listCategories(archived)) ??
      this.list('/inventory/categories', { archived: archived || undefined })
    );
  }

  saveCategory(id: string | null, name: string, active = true): Observable<Category> {
    return (
      this.demo((d) => d.saveCategory(id, name, active)) ??
      (id
        ? this.req('PUT', `/inventory/categories/${id}`, { name, active })
        : this.req('POST', '/inventory/categories', { name }))
    );
  }

  removeCategory(id: string): Observable<void> {
    return (
      this.demo((d) => d.removeCategory(id)) ?? this.req('DELETE', `/inventory/categories/${id}`)
    );
  }

  units(): Observable<Unit[]> {
    return this.demo((d) => d.listUnits()) ?? this.list('/inventory/units');
  }

  defaultUnits(): Observable<Unit[]> {
    return (
      this.demo((d) => d.listUnits()) ??
      this.req<Unit[]>('POST', '/inventory/units/defaults').pipe(map((l) => l ?? []))
    );
  }

  saveUnit(id: string | null, input: UnitInput): Observable<Unit> {
    return (
      this.demo((d) => d.saveUnit(id, input)) ??
      (id
        ? this.req('PUT', `/inventory/units/${id}`, input)
        : this.req('POST', '/inventory/units', input))
    );
  }

  removeUnit(id: string): Observable<void> {
    return this.demo((d) => d.removeUnit(id)) ?? this.req('DELETE', `/inventory/units/${id}`);
  }

  items(f: ItemFilter): Observable<Item[]> {
    return (
      this.demo((d) => d.listItems(f)) ??
      this.list('/inventory/items', {
        ...f,
        archived: f.archived || undefined,
        low: f.low || undefined,
      })
    );
  }

  item(id: string): Observable<Item> {
    return this.demo((d) => d.getItem(id)) ?? this.req('GET', `/inventory/items/${id}`);
  }

  saveItem(id: string | null, input: ItemInput): Observable<Item> {
    return (
      this.demo((d) => d.saveItem(id, input)) ??
      (id
        ? this.req('PUT', `/inventory/items/${id}`, input)
        : this.req('POST', '/inventory/items', input))
    );
  }

  removeItem(id: string): Observable<void> {
    return this.demo((d) => d.removeItem(id)) ?? this.req('DELETE', `/inventory/items/${id}`);
  }

  ledger(itemId: string, storeId?: string): Observable<Movement[]> {
    return (
      this.demo((d) => d.ledger(itemId, storeId)) ??
      this.list(`/inventory/items/${itemId}/ledger`, { store_id: storeId })
    );
  }

  stores(archived = false): Observable<Store[]> {
    return (
      this.demo((d) => d.listStores(archived)) ??
      this.list('/inventory/stores', { archived: archived || undefined })
    );
  }

  saveStore(id: string | null, input: StoreInput): Observable<Store> {
    return (
      this.demo((d) => d.saveStore(id, input)) ??
      (id
        ? this.req('PUT', `/inventory/stores/${id}`, input)
        : this.req('POST', '/inventory/stores', input))
    );
  }

  removeStore(id: string): Observable<void> {
    return this.demo((d) => d.removeStore(id)) ?? this.req('DELETE', `/inventory/stores/${id}`);
  }

  stock(storeId?: string, itemId?: string): Observable<Balance[]> {
    return (
      this.demo((d) => d.stock(storeId, itemId)) ??
      this.list('/inventory/stock', { store_id: storeId, item_id: itemId })
    );
  }

  entries(f: EntryFilter): Observable<Entry[]> {
    return this.demo((d) => d.listEntries(f)) ?? this.list('/inventory/entries', f);
  }

  entry(id: string): Observable<Entry> {
    return this.demo((d) => d.getEntry(id)) ?? this.req('GET', `/inventory/entries/${id}`);
  }

  createEntry(input: EntryInput): Observable<Entry> {
    return this.demo((d) => d.createEntry(input)) ?? this.req('POST', '/inventory/entries', input);
  }

  // ── Purchase orders (D073) ──

  vendors(q = ''): Observable<Vendor[]> {
    return this.demo((d) => d.vendors(q)) ?? this.list('/inventory/vendors', { q });
  }

  purchaseOrders(f: POFilter): Observable<PurchaseOrder[]> {
    return this.demo((d) => d.listOrders(f)) ?? this.list('/inventory/purchase-orders', f);
  }

  purchaseOrder(id: string): Observable<PurchaseOrder> {
    return this.demo((d) => d.getOrder(id)) ?? this.req('GET', `/inventory/purchase-orders/${id}`);
  }

  saveOrder(id: string | null, input: POInput): Observable<PurchaseOrder> {
    return (
      this.demo((d) => d.saveOrder(id, input)) ??
      (id
        ? this.req('PUT', `/inventory/purchase-orders/${id}`, input)
        : this.req('POST', '/inventory/purchase-orders', input))
    );
  }

  removeOrder(id: string): Observable<void> {
    return (
      this.demo((d) => d.removeOrder(id)) ?? this.req('DELETE', `/inventory/purchase-orders/${id}`)
    );
  }

  orderAction(id: string, action: POAction): Observable<PurchaseOrder> {
    return (
      this.demo((d) => d.orderAction(id, action)) ??
      this.req('POST', `/inventory/purchase-orders/${id}/${action}`, {})
    );
  }

  receive(id: string, input: ReceiptInput): Observable<PurchaseOrder> {
    return (
      this.demo((d) => d.receive(id, input)) ??
      this.req('POST', `/inventory/purchase-orders/${id}/receive`, input)
    );
  }

  // ── School store sales (D074) ──

  findStudents(q: string): Observable<Person[]> {
    return (
      this.demo((d) => d.students(q)) ??
      this.http
        .get<ListResponse<StudentRow>>(`${this.api}/students`, {
          params: cleanParams({ q, status: 'active', limit: 10 } as ListParams),
          context: silent(),
        })
        .pipe(
          map((r) =>
            r.data.map((s) => ({
              id: s.id,
              name: s.full_name,
              code: s.admission_no,
              detail: s.enrollment
                ? [s.enrollment.class_name, s.enrollment.section_name].filter(Boolean).join(' ')
                : '',
            })),
          ),
        )
    );
  }

  sales(f: SaleFilter): Observable<Sale[]> {
    return this.demo((d) => d.listSales(f)) ?? this.list('/inventory/sales', f);
  }

  sale(id: string): Observable<Sale> {
    return this.demo((d) => d.getSale(id)) ?? this.req('GET', `/inventory/sales/${id}`);
  }

  createSale(input: SaleInput): Observable<Sale> {
    return this.demo((d) => d.createSale(input)) ?? this.req('POST', '/inventory/sales', input);
  }

  myPurchases(): Observable<MyPurchase[]> {
    return this.demo((d) => d.myPurchases()) ?? this.list('/my/store-purchases');
  }

  // ── Fixed assets (D075) ──

  rooms(branchId?: string): Observable<RoomOption[]> {
    return this.demo((d) => d.rooms(branchId)) ?? this.list('/rooms', { branch_id: branchId });
  }

  assets(f: AssetFilter): Observable<Asset[]> {
    return this.demo((d) => d.listAssets(f)) ?? this.list('/inventory/assets', f);
  }

  asset(id: string): Observable<Asset> {
    return this.demo((d) => d.getAsset(id)) ?? this.req('GET', `/inventory/assets/${id}`);
  }

  assetCategories(): Observable<string[]> {
    return this.demo((d) => d.assetCategories()) ?? this.list('/inventory/assets/categories');
  }

  saveAsset(id: string | null, input: AssetInput): Observable<Asset> {
    return (
      this.demo((d) => d.saveAsset(id, input)) ??
      (id
        ? this.req('PUT', `/inventory/assets/${id}`, input)
        : this.req('POST', '/inventory/assets', input))
    );
  }

  moveAsset(id: string, input: MoveInput): Observable<Asset> {
    return (
      this.demo((d) => d.moveAsset(id, input)) ??
      this.req('POST', `/inventory/assets/${id}/move`, input)
    );
  }

  disposeAsset(id: string, input: DisposeInput): Observable<Asset> {
    return (
      this.demo((d) => d.disposeAsset(id, input)) ??
      this.req('POST', `/inventory/assets/${id}/dispose`, input)
    );
  }

  runDepreciation(month: string): Observable<DepreciationRun> {
    return (
      this.demo((d) => d.runDepreciation(month)) ??
      this.req('POST', '/inventory/assets/depreciation', { month })
    );
  }
}
