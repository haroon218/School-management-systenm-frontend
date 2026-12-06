import { HttpErrorResponse } from '@angular/common/http';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import type {
  Balance,
  Category,
  Entry,
  EntryFilter,
  EntryInput,
  EntryLine,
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
  Asset,
  AssetFilter,
  AssetInput,
  AssetMove,
  DepreciationRun,
  DisposeInput,
  MoveInput,
  RoomOption,
} from './inventory.models';

const ROOMS: RoomOption[] = [
  { id: 'rm-lab', name: 'Computer lab', branch_id: 'b-main' },
  { id: 'rm-office', name: 'Principal office', branch_id: 'b-main' },
  { id: 'rm-1a', name: 'Class 1 A', branch_id: 'b-main' },
  { id: 'rm-n1', name: 'North hall', branch_id: 'b-north' },
];

type AssetRow = Omit<
  Asset,
  | 'branch_name'
  | 'vendor_name'
  | 'room_name'
  | 'employee_name'
  | 'monthly_minor'
  | 'depreciated_minor'
  | 'book_value_minor'
  | 'depreciated_through'
  | 'moves'
  | 'schedule'
> & { moves: AssetMove[]; posted: { month: string; amount: number }[] };

/** First day of the month of an ISO date, n months on. */
const monthOf = (iso: string, n = 0) => {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 10);
};
/** Month n's charge (0-based): an even share, the last month taking the remainder. */
const charge = (depreciable: number, life: number, n: number) => {
  if (n < 0 || n >= life || depreciable <= 0) return 0;
  const base = Math.floor(depreciable / life);
  return n === life - 1 ? depreciable - base * (life - 1) : base;
};

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

const STAFF: Person[] = [
  { id: 'emp-1', name: 'Bilal Ahmed', code: 'EMP-001', detail: 'PE teacher' },
  { id: 'emp-2', name: 'Sana Iqbal', code: 'EMP-002', detail: 'Science teacher' },
];

const milli = (q: number) => Math.round(q * 1000);
const divRound = (a: number, b: number) => Math.sign(a) * Math.round(Math.abs(a) / b);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type ItemRow = Omit<
  Item,
  'qty' | 'value_minor' | 'low' | 'category_name' | 'unit_name' | 'unit_symbol' | 'decimals'
>;
type StoreRow = Omit<Store, 'items' | 'value_minor' | 'keeper_name' | 'branch_name'>;
type EntryRow = Omit<
  Entry,
  'store_name' | 'to_store_name' | 'line_count' | 'value_minor' | 'lines'
>;
interface OrderRow {
  id: string;
  po_no: string;
  vendor_id: string;
  store_id: string;
  order_date: string;
  expected_date: string | null;
  status: PurchaseOrder['status'];
  notes: string;
  created_at: string;
  lines: { item_id: string; milli: number; cost: number; received: number }[];
  receipts: { entry_id: string; bill_number: string }[];
}

const VENDORS: Vendor[] = [
  { id: 'v-1', name: 'Stationers Ltd', phone: '042-3581234' },
  { id: 'v-2', name: 'CleanCo Supplies', phone: '0300-1112233' },
];

const STUDENTS: Person[] = [
  { id: 'stu-1', name: 'Ahmed Khan', code: 'GGS-01000', detail: 'Class 1 A' },
  { id: 'stu-2', name: 'Noor Malik', code: 'GGS-01001', detail: 'Class 1 A' },
  { id: 'stu-3', name: 'Hamza Qureshi', code: 'GGS-01002', detail: 'Class 2 A' },
  { id: 'stu-4', name: 'Inaya Qureshi', code: 'GGS-01003', detail: 'Class 2 B' },
];
/** The demo guardian's children. */
const MY_CHILDREN = ['stu-1'];

type SaleRow = Omit<Sale, 'store_name' | 'entry_no' | 'line_count' | 'lines' | 'admission_no'> & {
  lines: { item_id: string; milli: number; price: number; amount: number }[];
};

interface MoveRow {
  id: string;
  entry_id: string;
  store_id: string;
  item_id: string;
  date: string;
  milli: number;
  unit_cost_minor: number;
  value_minor: number;
  balance_milli: number;
}

/** In-memory inventory for the demo workspace (mirrors D072's rules). */
export class InventoryDemoBackend {
  private seq = 100;
  private entrySeq = 0;
  private categories: Omit<Category, 'items'>[] = [
    { id: 'cat-1', name: 'Stationery', active: true },
    { id: 'cat-2', name: 'Cleaning', active: true },
    { id: 'cat-3', name: 'Science lab', active: true },
    { id: 'cat-4', name: 'Uniform and books', active: true },
  ];
  private units: Omit<Unit, 'items'>[] = [
    { id: 'u-pcs', name: 'Piece', symbol: 'pcs', decimals: false },
    { id: 'u-box', name: 'Box', symbol: 'box', decimals: false },
    { id: 'u-ream', name: 'Ream', symbol: 'ream', decimals: false },
    { id: 'u-l', name: 'Litre', symbol: 'L', decimals: true },
  ];
  private items: ItemRow[] = [];
  private stores: StoreRow[] = [
    {
      id: 'st-main',
      branch_id: 'b-main',
      name: 'Main store',
      location: 'Admin block',
      keeper_employee_id: 'emp-1',
      active: true,
    },
    {
      id: 'st-lab',
      branch_id: 'b-main',
      name: 'Science lab',
      location: 'Block B',
      keeper_employee_id: 'emp-2',
      active: true,
    },
  ];
  private balances = new Map<string, { milli: number; value: number }>();
  private entries: EntryRow[] = [];
  private moves: MoveRow[] = [];
  private orders: OrderRow[] = [];
  private poSeq = 0;
  private billSeq = 40;
  private sales: SaleRow[] = [];
  private saleSeq = 0;
  private invoiceSeq = 900;
  private assetRows: AssetRow[] = [];
  private assetSeq = 0;

  constructor() {
    this.addItem('it-chalk', 'Chalk box', 'cat-1', 'u-box', 'CHK-01', 5);
    this.addItem('it-paper', 'A4 paper', 'cat-1', 'u-ream', 'PPR-A4', 10);
    this.addItem('it-clean', 'Floor cleaner', 'cat-2', 'u-l', '', null);
    this.addItem('it-tube', 'Test tubes', 'cat-3', 'u-pcs', '', 20);
    this.addItem('it-tie', 'School tie', 'cat-4', 'u-pcs', 'UNI-TIE', 5, 45000);
    this.addItem('it-reader', 'English reader', 'cat-4', 'u-pcs', 'BK-ENG', null, 120000);
    const opening = todayIso().slice(0, 8) + '01';
    this.createEntry({
      type: 'receive',
      store_id: 'st-main',
      entry_date: opening,
      reference: 'Opening stock',
      lines: [
        { item_id: 'it-chalk', qty: 20, unit_cost_minor: 15000 },
        { item_id: 'it-paper', qty: 8, unit_cost_minor: 120000 },
        { item_id: 'it-clean', qty: 12.5, unit_cost_minor: 35000 },
        { item_id: 'it-tie', qty: 30, unit_cost_minor: 30000 },
        { item_id: 'it-reader', qty: 12, unit_cost_minor: 90000 },
      ],
    });
    this.createEntry({
      type: 'receive',
      store_id: 'st-lab',
      entry_date: opening,
      reference: 'Opening stock',
      lines: [{ item_id: 'it-tube', qty: 50, unit_cost_minor: 8000 }],
    });
    this.createEntry({
      type: 'issue',
      store_id: 'st-main',
      entry_date: todayIso(),
      issued_to_employee_id: 'emp-2',
      lines: [{ item_id: 'it-chalk', qty: 4 }],
    });
    const ordered = this.saveOrder(null, {
      vendor_id: 'v-1',
      store_id: 'st-main',
      order_date: opening,
      place: true,
      lines: [
        { item_id: 'it-paper', qty: 20, unit_cost_minor: 118000 },
        { item_id: 'it-chalk', qty: 10, unit_cost_minor: 15000 },
      ],
    });
    this.orders.find((o) => o.id === ordered.id)!.created_at = opening + 'T09:00:00Z';
    this.saveOrder(null, {
      vendor_id: 'v-2',
      store_id: 'st-main',
      order_date: todayIso(),
      lines: [{ item_id: 'it-clean', qty: 20, unit_cost_minor: 34000 }],
    });
    this.createSale({
      store_id: 'st-main',
      student_id: 'stu-1',
      sale_date: todayIso(),
      payment: 'fee_ledger',
      lines: [
        { item_id: 'it-tie', qty: 2 },
        { item_id: 'it-reader', qty: 1 },
      ],
    });
    this.seedAssets();
  }

  private addItem(
    id: string,
    name: string,
    cat: string,
    unit: string,
    sku: string,
    reorder: number | null,
    price: number | null = null,
  ) {
    this.items.push({
      id,
      name,
      category_id: cat,
      unit_id: unit,
      sku,
      description: '',
      reorder_level: reorder,
      is_saleable: price !== null,
      sale_price_minor: price,
      active: true,
    });
  }

  private seedAssets(): void {
    const t = todayIso();
    this.saveAsset(null, {
      branch_id: 'b-main',
      name: 'Epson projector',
      category: 'IT equipment',
      serial_no: 'PJ-778',
      vendor_id: 'v-1',
      purchase_date: monthOf(t, -4).slice(0, 8) + '10',
      cost_minor: 15000000,
      salvage_minor: 1500000,
      depreciation_method: 'straight_line',
      useful_life_months: 36,
      room_id: 'rm-lab',
    });
    this.saveAsset(null, {
      branch_id: 'b-main',
      name: 'Teacher desk',
      category: 'Furniture',
      purchase_date: monthOf(t, -14).slice(0, 8) + '03',
      cost_minor: 2500000,
      salvage_minor: 0,
      depreciation_method: 'none',
      room_id: 'rm-1a',
    });
    this.saveAsset(null, {
      branch_id: 'b-main',
      name: 'Dell laptop',
      category: 'IT equipment',
      serial_no: 'DL-5520',
      purchase_date: monthOf(t, -3).slice(0, 8) + '05',
      cost_minor: 24000000,
      salvage_minor: 0,
      depreciation_method: 'straight_line',
      useful_life_months: 48,
      employee_id: 'emp-2',
      status: 'under_repair',
    });
    this.runDepreciation(monthOf(t, -2).slice(0, 7));
  }

  employees(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STAFF.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(t));
  }

  // ── Categories & units ──

  listCategories(archived = false): Category[] {
    return this.categories
      .filter((c) => archived || c.active)
      .map((c) => ({
        ...c,
        items: this.items.filter((i) => i.category_id === c.id && i.active).length,
      }))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  }

  saveCategory(id: string | null, name: string, active = true): Category {
    if (!name.trim()) throw fail(422, 'validation_failed', 'Give the category a name.');
    if (this.categories.some((c) => c.id !== id && same(c.name, name)))
      throw fail(409, 'duplicate_category', 'A category with this name already exists.');
    let c = this.categories.find((x) => x.id === id);
    if (!c) {
      c = { id: `category-${++this.seq}`, name: '', active: true };
      this.categories.push(c);
    }
    Object.assign(c, { name: name.trim(), active });
    return this.listCategories(true).find((x) => x.id === c!.id)!;
  }

  removeCategory(id: string): void {
    if (this.items.some((i) => i.category_id === id))
      throw fail(409, 'category_in_use', 'Items use this category; archive it instead.');
    this.categories = this.categories.filter((c) => c.id !== id);
  }

  listUnits(): Unit[] {
    return this.units
      .map((u) => ({ ...u, items: this.items.filter((i) => i.unit_id === u.id).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  saveUnit(id: string | null, input: UnitInput): Unit {
    if (!input.name.trim() || !input.symbol.trim())
      throw fail(422, 'validation_failed', 'Give the unit a name and symbol.');
    if (this.units.some((u) => u.id !== id && same(u.name, input.name)))
      throw fail(409, 'duplicate_unit', 'A unit with this name already exists.');
    let u = this.units.find((x) => x.id === id);
    if (u && u.decimals && !input.decimals) {
      const ids = new Set(this.items.filter((i) => i.unit_id === u!.id).map((i) => i.id));
      if (this.moves.some((m) => ids.has(m.item_id) && m.milli % 1000 !== 0))
        throw fail(422, 'fractions_in_use', 'Some stock in this unit is fractional.');
    }
    if (!u) {
      u = { id: `unit-${++this.seq}`, name: '', symbol: '', decimals: false };
      this.units.push(u);
    }
    Object.assign(u, {
      name: input.name.trim(),
      symbol: input.symbol.trim(),
      decimals: input.decimals,
    });
    return this.listUnits().find((x) => x.id === u!.id)!;
  }

  removeUnit(id: string): void {
    if (this.items.some((i) => i.unit_id === id))
      throw fail(409, 'unit_in_use', 'Items are counted in this unit.');
    this.units = this.units.filter((u) => u.id !== id);
  }

  // ── Items ──

  private bal(store: string, item: string) {
    return this.balances.get(`${store}|${item}`) ?? { milli: 0, value: 0 };
  }

  private itemOut(i: ItemRow, storeId?: string): Item {
    const u = this.units.find((x) => x.id === i.unit_id)!;
    let m = 0;
    let v = 0;
    for (const s of this.stores) {
      if (storeId && s.id !== storeId) continue;
      const b = this.bal(s.id, i.id);
      m += b.milli;
      v += b.value;
    }
    const q = m / 1000;
    return {
      ...i,
      category_name: this.categories.find((c) => c.id === i.category_id)?.name ?? '',
      unit_name: u.name,
      unit_symbol: u.symbol,
      decimals: u.decimals,
      qty: q,
      value_minor: v,
      low: i.reorder_level !== null && m <= milli(i.reorder_level),
    };
  }

  listItems(f: ItemFilter): Item[] {
    const q = f.q?.trim().toLowerCase() ?? '';
    return this.items
      .map((i) => this.itemOut(i, f.store_id))
      .filter(
        (i) =>
          (f.archived || i.active) &&
          (!f.category_id || i.category_id === f.category_id) &&
          (!q || `${i.name} ${i.sku}`.toLowerCase().includes(q)) &&
          (!f.low || i.low),
      )
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  }

  getItem(id: string): Item {
    const i = this.items.find((x) => x.id === id);
    if (!i) throw fail(404, 'not_found', 'Item not found.');
    return this.itemOut(i);
  }

  private stocked(itemId: string) {
    return this.stores.some((s) => this.bal(s.id, itemId).milli > 0);
  }

  saveItem(id: string | null, input: ItemInput): Item {
    if (!input.name.trim()) throw fail(422, 'validation_failed', 'Give the item a name.');
    const unit = this.units.find((u) => u.id === input.unit_id);
    if (!unit) throw fail(422, 'validation_failed', 'Choose a unit.');
    if (input.is_saleable && input.sale_price_minor == null)
      throw fail(422, 'validation_failed', 'Give a sale price for an item the store sells.');
    if (input.reorder_level != null && !unit.decimals && !Number.isInteger(input.reorder_level))
      throw fail(422, 'validation_failed', 'This unit is counted in whole numbers.');
    if (this.items.some((i) => i.id !== id && same(i.name, input.name)))
      throw fail(409, 'duplicate_item', 'An item with this name already exists.');
    if (input.sku && this.items.some((i) => i.id !== id && i.sku && same(i.sku, input.sku!)))
      throw fail(409, 'duplicate_sku', 'Another item already has this SKU.');
    let i = this.items.find((x) => x.id === id);
    const active = input.active ?? true;
    if (i && ((i.active && !active) || i.unit_id !== input.unit_id) && this.stocked(i.id))
      throw fail(422, 'in_stock', 'There is still stock.');
    if (!i) {
      i = { id: `item-${++this.seq}` } as ItemRow;
      this.items.push(i);
    }
    Object.assign(i, {
      name: input.name.trim().replace(/\s+/g, ' '),
      category_id: input.category_id || null,
      unit_id: input.unit_id,
      sku: input.sku?.trim() ?? '',
      description: input.description?.trim() ?? '',
      reorder_level: input.reorder_level ?? null,
      is_saleable: input.is_saleable,
      sale_price_minor: input.is_saleable
        ? (input.sale_price_minor ?? null)
        : (input.sale_price_minor ?? null),
      active,
    });
    return this.itemOut(i);
  }

  removeItem(id: string): void {
    if (this.moves.some((m) => m.item_id === id))
      throw fail(409, 'item_in_use', 'This item has stock history; archive it instead.');
    this.items = this.items.filter((i) => i.id !== id);
  }

  // ── Stores ──

  private storeOut(s: StoreRow): Store {
    let items = 0;
    let value = 0;
    for (const i of this.items) {
      const b = this.bal(s.id, i.id);
      if (b.milli > 0) items++;
      value += b.value;
    }
    return {
      ...s,
      branch_name: 'Main Campus',
      keeper_name: STAFF.find((e) => e.id === s.keeper_employee_id)?.name ?? '',
      items,
      value_minor: value,
    };
  }

  listStores(archived = false): Store[] {
    return this.stores
      .filter((s) => archived || s.active)
      .map((s) => this.storeOut(s))
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name));
  }

  saveStore(id: string | null, input: StoreInput): Store {
    if (!input.name.trim()) throw fail(422, 'validation_failed', 'Give the store a name.');
    if (this.stores.some((s) => s.id !== id && same(s.name, input.name)))
      throw fail(409, 'duplicate_store', 'A store with this name already exists at the branch.');
    let s = this.stores.find((x) => x.id === id);
    const active = input.active ?? true;
    if (s && s.active && !active && this.items.some((i) => this.bal(s!.id, i.id).milli > 0))
      throw fail(422, 'in_stock', 'There is still stock.');
    if (!s) {
      s = { id: `store-${++this.seq}`, branch_id: input.branch_id } as StoreRow;
      this.stores.push(s);
    }
    Object.assign(s, {
      name: input.name.trim(),
      location: input.location?.trim() ?? '',
      keeper_employee_id: input.keeper_employee_id || null,
      active,
    });
    return this.storeOut(s);
  }

  removeStore(id: string): void {
    if (this.moves.some((m) => m.store_id === id))
      throw fail(409, 'store_in_use', 'This store has stock history; archive it instead.');
    this.stores = this.stores.filter((s) => s.id !== id);
  }

  // ── Stock ──

  private apply(
    entry: string,
    store: string,
    item: string,
    date: string,
    dm: number,
    cost?: number,
    inValue?: number,
  ) {
    const b = this.bal(store, item);
    let v: number;
    let uc: number;
    let next: { milli: number; value: number };
    if (inValue !== undefined) {
      v = inValue;
      uc = divRound(v * 1000, dm);
      next = { milli: b.milli + dm, value: b.value + v };
    } else if (dm > 0) {
      uc = cost ?? (b.milli > 0 ? divRound(b.value * 1000, b.milli) : 0);
      v = divRound(dm * uc, 1000);
      next = { milli: b.milli + dm, value: b.value + v };
    } else {
      const out = -dm;
      if (out > b.milli)
        throw fail(422, 'insufficient_stock', 'There isn’t enough stock in the store for this.');
      const take = out === b.milli ? b.value : divRound(b.value * out, b.milli);
      v = -take;
      uc = divRound(take * 1000, out);
      next = { milli: b.milli - out, value: b.value - take };
    }
    this.balances.set(`${store}|${item}`, next);
    this.moves.push({
      id: `mv-${++this.seq}`,
      entry_id: entry,
      store_id: store,
      item_id: item,
      date,
      milli: dm,
      unit_cost_minor: uc,
      value_minor: v,
      balance_milli: next.milli,
    });
    return v;
  }

  createEntry(input: EntryInput): Entry {
    if (input.entry_date > todayIso())
      throw fail(422, 'validation_failed', 'The date can’t be in the future.');
    const store = this.stores.find((s) => s.id === input.store_id);
    if (!store) throw fail(422, 'validation_failed', 'Choose a store.');
    if (!store.active) throw fail(422, 'inactive', 'The item or store is archived.');
    if (input.type === 'transfer') {
      const to = this.stores.find((s) => s.id === input.to_store_id);
      if (!to || to.id === store.id)
        throw fail(422, 'validation_failed', 'Choose a different store to move the stock to.');
      if (!to.active) throw fail(422, 'inactive', 'The item or store is archived.');
    }
    if (input.type === 'issue' && !input.issued_to_employee_id && !input.issued_to?.trim())
      throw fail(422, 'validation_failed', 'Say who the stock was issued to.');
    if (input.type === 'adjust' && !input.notes?.trim())
      throw fail(422, 'validation_failed', 'Say why the stock is being adjusted.');
    if (!input.lines.length) throw fail(422, 'validation_failed', 'Add at least one item.');
    const ids = new Set<string>();
    const sign = { receive: 1, return: 1, issue: -1, transfer: -1, adjust: 0 }[input.type];
    const plan = input.lines.map((l) => {
      if (ids.has(l.item_id))
        throw fail(422, 'validation_failed', 'Each item can appear only once.');
      ids.add(l.item_id);
      const it = this.getItem(l.item_id);
      if (!it.active) throw fail(422, 'inactive', 'The item or store is archived.');
      let dm = milli(l.qty);
      if (!dm || (sign && dm < 0))
        throw fail(422, 'validation_failed', 'Quantities must be more than zero.');
      if (!it.decimals && dm % 1000)
        throw fail(422, 'whole_units', 'This item is counted in whole units.');
      if (sign) dm *= sign;
      return { it, dm, cost: dm > 0 ? l.unit_cost_minor : undefined };
    });
    // Check everything first so a failure changes nothing.
    for (const p of plan) {
      if (p.dm < 0 && -p.dm > this.bal(store.id, p.it.id).milli)
        throw fail(422, 'insufficient_stock', 'There isn’t enough stock in the store for this.');
    }
    const id = `entry-${++this.seq}`;
    const emp = STAFF.find((e) => e.id === input.issued_to_employee_id);
    this.entries.push({
      id,
      entry_no: `STK-${String(++this.entrySeq).padStart(5, '0')}`,
      type: input.type,
      store_id: store.id,
      to_store_id: input.type === 'transfer' ? input.to_store_id! : null,
      entry_date: input.entry_date,
      issued_to_employee_id: emp?.id ?? null,
      issued_to: emp?.name ?? input.issued_to?.trim() ?? '',
      reference: input.reference?.trim() ?? '',
      notes: input.notes?.trim() ?? '',
      created_by_name: 'Demo Admin',
      created_at: new Date().toISOString(),
    });
    for (const p of plan) {
      const v = this.apply(id, store.id, p.it.id, input.entry_date, p.dm, p.cost);
      if (input.type === 'transfer')
        this.apply(id, input.to_store_id!, p.it.id, input.entry_date, -p.dm, undefined, -v);
    }
    return this.getEntry(id);
  }

  private entryOut(e: EntryRow, withLines = false): Entry {
    const own = this.moves.filter((m) => m.entry_id === e.id && m.store_id === e.store_id);
    const lines: EntryLine[] = own.map((m) => {
      const it = this.getItem(m.item_id);
      return {
        item_id: m.item_id,
        item_name: it.name,
        unit_symbol: it.unit_symbol,
        qty: m.milli / 1000,
        unit_cost_minor: m.unit_cost_minor,
        value_minor: m.value_minor,
      };
    });
    return {
      ...e,
      store_name: this.stores.find((s) => s.id === e.store_id)?.name ?? '',
      to_store_name: this.stores.find((s) => s.id === e.to_store_id)?.name ?? '',
      line_count: own.length,
      value_minor: own.reduce((n, m) => n + Math.abs(m.value_minor), 0),
      ...(withLines ? { lines } : {}),
    };
  }

  getEntry(id: string): Entry {
    const e = this.entries.find((x) => x.id === id);
    if (!e) throw fail(404, 'not_found', 'Stock entry not found.');
    return this.entryOut(e, true);
  }

  listEntries(f: EntryFilter): Entry[] {
    const q = f.q?.trim().toLowerCase() ?? '';
    return this.entries
      .filter(
        (e) =>
          (!f.store_id || e.store_id === f.store_id || e.to_store_id === f.store_id) &&
          (!f.type || e.type === f.type) &&
          (!q || `${e.entry_no} ${e.reference} ${e.issued_to}`.toLowerCase().includes(q)),
      )
      .map((e) => this.entryOut(e))
      .sort(
        (a, b) =>
          b.entry_date.localeCompare(a.entry_date) ||
          b.created_at.localeCompare(a.created_at) ||
          b.entry_no.localeCompare(a.entry_no),
      );
  }

  stock(storeId?: string, itemId?: string): Balance[] {
    const out: Balance[] = [];
    for (const s of this.stores) {
      if (storeId && s.id !== storeId) continue;
      for (const i of this.items) {
        if (itemId && i.id !== itemId) continue;
        const b = this.bal(s.id, i.id);
        if (b.milli <= 0) continue;
        const it = this.itemOut(i, s.id);
        out.push({
          store_id: s.id,
          store_name: s.name,
          item_id: i.id,
          item_name: i.name,
          sku: i.sku,
          category_name: it.category_name,
          unit_symbol: it.unit_symbol,
          qty: b.milli / 1000,
          value_minor: b.value,
          avg_cost_minor: divRound(b.value * 1000, b.milli),
          low: i.reorder_level !== null && b.milli <= milli(i.reorder_level),
        });
      }
    }
    return out.sort(
      (a, b) => a.store_name.localeCompare(b.store_name) || a.item_name.localeCompare(b.item_name),
    );
  }

  ledger(itemId: string, storeId?: string): Movement[] {
    this.getItem(itemId);
    return this.moves
      .filter((m) => m.item_id === itemId && (!storeId || m.store_id === storeId))
      .map((m) => {
        const e = this.entries.find((x) => x.id === m.entry_id)!;
        return {
          id: m.id,
          entry_id: e.id,
          entry_no: e.entry_no,
          type: e.type,
          store_id: m.store_id,
          store_name: this.stores.find((s) => s.id === m.store_id)?.name ?? '',
          date: m.date,
          qty: m.milli / 1000,
          unit_cost_minor: m.unit_cost_minor,
          value_minor: m.value_minor,
          balance_qty: m.balance_milli / 1000,
          issued_to: e.issued_to,
          reference: e.reference,
        };
      })
      .reverse();
  }

  // ── Purchase orders (D073) ──

  vendors(q: string): Vendor[] {
    return VENDORS.filter(
      (v) => !q.trim() || v.name.toLowerCase().includes(q.trim().toLowerCase()),
    );
  }

  private orderOut(o: OrderRow, full = false): PurchaseOrder {
    const value = (m: number, c: number) => divRound(m * c, 1000);
    const out: PurchaseOrder = {
      id: o.id,
      branch_id: 'b-main',
      po_no: o.po_no,
      vendor_id: o.vendor_id,
      vendor_name: VENDORS.find((v) => v.id === o.vendor_id)?.name ?? '',
      store_id: o.store_id,
      store_name: this.stores.find((s) => s.id === o.store_id)?.name ?? '',
      order_date: o.order_date,
      expected_date: o.expected_date,
      status: o.status,
      notes: o.notes,
      created_by_name: 'Demo Admin',
      ordered_at: o.status === 'draft' ? null : o.created_at,
      closed_at: null,
      created_at: o.created_at,
      line_count: o.lines.length,
      total_minor: o.lines.reduce((n, l) => n + value(l.milli, l.cost), 0),
      received_minor: o.lines.reduce((n, l) => n + value(l.received, l.cost), 0),
    };
    if (!full) return out;
    out.lines = o.lines.map((l, i) => {
      const it = this.getItem(l.item_id);
      return {
        line_no: i + 1,
        item_id: l.item_id,
        item_name: it.name,
        unit_symbol: it.unit_symbol,
        decimals: it.decimals,
        qty: l.milli / 1000,
        unit_cost_minor: l.cost,
        value_minor: value(l.milli, l.cost),
        received_qty: l.received / 1000,
        pending_qty: Math.max(l.milli - l.received, 0) / 1000,
      };
    });
    out.receipts = o.receipts.map((r) => {
      const e = this.getEntry(r.entry_id);
      return {
        entry_id: e.id,
        entry_no: e.entry_no,
        received_on: e.entry_date,
        reference: e.reference,
        value_minor: e.value_minor,
        bill_id: r.bill_number ? 'bill-' + r.bill_number : null,
        bill_number: r.bill_number,
        bill_status: r.bill_number ? 'pending' : '',
        created_by_name: e.created_by_name,
        created_at: e.created_at,
      };
    });
    return out;
  }

  private order(id: string): OrderRow {
    const o = this.orders.find((x) => x.id === id);
    if (!o) throw fail(404, 'not_found', 'Purchase order not found.');
    return o;
  }

  listOrders(f: POFilter): PurchaseOrder[] {
    const q = f.q?.trim().toLowerCase() ?? '';
    return this.orders
      .filter(
        (o) =>
          (!f.status ||
            o.status === f.status ||
            (f.status === 'open' && (o.status === 'ordered' || o.status === 'partial'))) &&
          (!f.vendor_id || o.vendor_id === f.vendor_id) &&
          (!f.store_id || o.store_id === f.store_id),
      )
      .map((o) => this.orderOut(o))
      .filter(
        (o) => !q || o.po_no.toLowerCase().includes(q) || o.vendor_name.toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          b.order_date.localeCompare(a.order_date) || b.created_at.localeCompare(a.created_at),
      );
  }

  getOrder(id: string): PurchaseOrder {
    return this.orderOut(this.order(id), true);
  }

  saveOrder(id: string | null, input: POInput): PurchaseOrder {
    const existing = id ? this.order(id) : null;
    if (existing && existing.status !== 'draft' && existing.status !== 'ordered')
      throw fail(409, 'po_state', 'The order can’t do that now; refresh to see where it is.');
    if (!VENDORS.some((v) => v.id === input.vendor_id))
      throw fail(422, 'validation_failed', 'Choose an active vendor.');
    const store = this.stores.find((s) => s.id === input.store_id);
    if (!store) throw fail(422, 'validation_failed', 'Choose a store.');
    if (!store.active) throw fail(422, 'inactive', 'The item or store is archived.');
    if (input.expected_date && input.expected_date < input.order_date)
      throw fail(422, 'validation_failed', 'The expected date can’t be before the order date.');
    if (!input.lines.length) throw fail(422, 'validation_failed', 'Add at least one item.');
    const seen = new Set<string>();
    const lines = input.lines.map((l) => {
      if (seen.has(l.item_id))
        throw fail(422, 'validation_failed', 'Each item can appear only once.');
      seen.add(l.item_id);
      const it = this.getItem(l.item_id);
      if (!it.active) throw fail(422, 'inactive', 'The item or store is archived.');
      const m = milli(l.qty);
      if (m <= 0) throw fail(422, 'validation_failed', 'Quantities must be more than zero.');
      if (!it.decimals && m % 1000)
        throw fail(422, 'whole_units', 'This item is counted in whole units.');
      return { item_id: l.item_id, milli: m, cost: l.unit_cost_minor, received: 0 };
    });
    const row: OrderRow = existing ?? {
      id: `order-${++this.seq}`,
      po_no: `PO-${String(++this.poSeq).padStart(5, '0')}`,
      vendor_id: '',
      store_id: '',
      order_date: '',
      expected_date: null,
      status: 'draft',
      notes: '',
      created_at: new Date().toISOString(),
      lines: [],
      receipts: [],
    };
    Object.assign(row, {
      vendor_id: input.vendor_id,
      store_id: input.store_id,
      order_date: input.order_date,
      expected_date: input.expected_date || null,
      notes: input.notes?.trim() ?? '',
      lines,
    });
    if (input.place && row.status === 'draft') row.status = 'ordered';
    if (!existing) this.orders.push(row);
    return this.getOrder(row.id);
  }

  removeOrder(id: string): void {
    const o = this.order(id);
    if (o.status !== 'draft')
      throw fail(409, 'po_state', 'The order can’t do that now; refresh to see where it is.');
    this.orders = this.orders.filter((x) => x !== o);
  }

  orderAction(id: string, action: POAction): PurchaseOrder {
    const o = this.order(id);
    const moves: Record<POAction, [PurchaseOrder['status'][], PurchaseOrder['status']]> = {
      place: [['draft'], 'ordered'],
      cancel: [['draft', 'ordered'], 'cancelled'],
      close: [['partial'], 'closed'],
    };
    const [from, to] = moves[action];
    if (!from.includes(o.status))
      throw fail(409, 'po_state', 'The order can’t do that now; refresh to see where it is.');
    o.status = to;
    return this.getOrder(id);
  }

  receive(id: string, input: ReceiptInput): PurchaseOrder {
    const o = this.order(id);
    if (o.status !== 'ordered' && o.status !== 'partial')
      throw fail(409, 'po_state', 'The order can’t do that now; refresh to see where it is.');
    if (input.received_on < o.order_date)
      throw fail(422, 'validation_failed', 'Goods can’t arrive before the order date.');
    const lines = input.lines.map((l) => {
      const ol = o.lines.find((x) => x.item_id === l.item_id);
      if (!ol) throw fail(422, 'validation_failed', 'Receive only items on the order.');
      if (milli(l.qty) > ol.milli - ol.received)
        throw fail(422, 'over_receipt', 'That’s more than is still to come on the order.');
      return { item_id: l.item_id, qty: l.qty, unit_cost_minor: l.unit_cost_minor ?? ol.cost };
    });
    const e = this.createEntry({
      type: 'receive',
      store_id: o.store_id,
      entry_date: input.received_on,
      reference: input.reference,
      notes: input.notes?.trim() || `Against ${o.po_no}`,
      lines,
    });
    for (const l of lines) o.lines.find((x) => x.item_id === l.item_id)!.received += milli(l.qty);
    const all = o.lines.every((l) => l.received >= l.milli);
    o.status = all ? 'received' : 'partial';
    const bill = e.value_minor > 0 ? `BIL-${String(++this.billSeq).padStart(5, '0')}` : '';
    o.receipts.push({ entry_id: e.id, bill_number: bill });
    return this.getOrder(id);
  }

  // ── School store sales (D074) ──

  students(q: string): Person[] {
    const t = q.trim().toLowerCase();
    return STUDENTS.filter((s) => `${s.name} ${s.code}`.toLowerCase().includes(t));
  }

  private saleOut(r: SaleRow, full = false): Sale {
    const entry = this.entries.find((e) => e.id === r.entry_id)!;
    const out: Sale = {
      ...r,
      store_name: this.stores.find((s) => s.id === r.store_id)?.name ?? '',
      admission_no: STUDENTS.find((s) => s.id === r.student_id)?.code ?? '',
      entry_no: entry.entry_no,
      line_count: r.lines.length,
      lines: undefined,
    };
    delete out.lines;
    if (full)
      out.lines = r.lines.map((l, i) => {
        const it = this.getItem(l.item_id);
        return {
          line_no: i + 1,
          item_id: l.item_id,
          item_name: it.name,
          unit_symbol: it.unit_symbol,
          qty: l.milli / 1000,
          unit_price_minor: l.price,
          amount_minor: l.amount,
        };
      });
    return out;
  }

  listSales(f: SaleFilter): Sale[] {
    const q = f.q?.trim().toLowerCase() ?? '';
    return this.sales
      .filter(
        (s) =>
          (!f.student_id || s.student_id === f.student_id) &&
          (!f.store_id || s.store_id === f.store_id) &&
          (!f.payment || s.payment === f.payment) &&
          (!q || s.sale_no.toLowerCase().includes(q) || s.buyer_name.toLowerCase().includes(q)),
      )
      .map((s) => this.saleOut(s))
      .reverse();
  }

  getSale(id: string): Sale {
    const s = this.sales.find((x) => x.id === id);
    if (!s) throw fail(404, 'not_found', 'Sale not found.');
    return this.saleOut(s, true);
  }

  createSale(input: SaleInput): Sale {
    const student = STUDENTS.find((s) => s.id === input.student_id);
    if (input.student_id && !student) throw fail(422, 'validation_failed', 'Choose a student.');
    if (input.payment === 'fee_ledger' && !student)
      throw fail(422, 'validation_failed', 'Only a student’s sale can go on the fee account.');
    const buyer = student?.name ?? input.buyer_name?.trim() ?? '';
    if (!buyer)
      throw fail(
        422,
        'validation_failed',
        'Choose the student, or name the buyer for a cash sale.',
      );
    const lines = input.lines.map((l) => {
      const it = this.getItem(l.item_id);
      if (!it.is_saleable)
        throw fail(
          422,
          'not_saleable',
          'Only items marked for sale in the school store can be sold.',
        );
      const price = l.unit_price_minor ?? it.sale_price_minor;
      if (price === null || price === undefined)
        throw fail(422, 'validation_failed', 'Give a price for items without a sale price.');
      const m = milli(l.qty);
      return { item_id: l.item_id, milli: m, price, amount: divRound(m * price, 1000) };
    });
    const saleNo = `SAL-${String(this.saleSeq + 1).padStart(5, '0')}`;
    const entry = this.createEntry({
      type: 'issue',
      store_id: input.store_id,
      entry_date: input.sale_date,
      issued_to: student ? `${student.name} (${student.code})` : buyer,
      reference: saleNo,
      notes: `Store sale ${saleNo}`,
      lines: input.lines.map((l) => ({ item_id: l.item_id, qty: l.qty })),
    });
    this.saleSeq++;
    const total = lines.reduce((n, l) => n + l.amount, 0);
    const ledger = input.payment === 'fee_ledger';
    const row: SaleRow = {
      id: `sale-${++this.seq}`,
      branch_id: 'b-main',
      sale_no: saleNo,
      store_id: input.store_id,
      student_id: student?.id ?? null,
      buyer_name: buyer,
      sale_date: input.sale_date,
      payment: input.payment,
      total_minor: total,
      entry_id: entry.id,
      invoice_id: ledger ? `inv-${this.seq}` : null,
      invoice_no: ledger ? `INV-${String(++this.invoiceSeq).padStart(5, '0')}` : '',
      notes: input.notes?.trim() ?? '',
      created_by_name: 'Demo Admin',
      created_at: new Date().toISOString(),
      lines,
    };
    this.sales.push(row);
    return this.getSale(row.id);
  }

  myPurchases(): MyPurchase[] {
    return this.sales
      .filter((s) => s.student_id && MY_CHILDREN.includes(s.student_id))
      .map((s) => ({
        id: s.id,
        sale_no: s.sale_no,
        student_id: s.student_id!,
        student_name: s.buyer_name,
        sale_date: s.sale_date,
        payment: s.payment,
        total_minor: s.total_minor,
        invoice_no: s.invoice_no,
      }))
      .reverse();
  }

  // ── Fixed assets (D075) ──

  rooms(branchId?: string): RoomOption[] {
    return ROOMS.filter((r) => !branchId || r.branch_id === branchId);
  }

  private assetOut(r: AssetRow, full = false): Asset {
    const { moves, posted, ...rest } = r;
    const dep = posted.reduce((a, p) => a + p.amount, 0);
    const life = r.useful_life_months ?? 0;
    const out: Asset = {
      ...rest,
      branch_name: r.branch_id === 'b-north' ? 'North Campus' : 'Main Campus',
      vendor_name: VENDORS.find((v) => v.id === r.vendor_id)?.name ?? '',
      room_name: ROOMS.find((x) => x.id === r.room_id)?.name ?? '',
      employee_name: STAFF.find((e) => e.id === r.employee_id)?.name ?? '',
      monthly_minor:
        r.depreciation_method === 'straight_line'
          ? charge(r.cost_minor - r.salvage_minor, life, 0)
          : 0,
      depreciated_minor: dep,
      book_value_minor: r.cost_minor - dep,
      depreciated_through: posted.length ? posted[posted.length - 1].month : null,
    };
    if (full) {
      out.moves = [...moves].reverse();
      let book = r.cost_minor;
      out.schedule = posted.map((p) => {
        book -= p.amount;
        return { month: p.month, amount_minor: p.amount, posted: true, book_value_minor: book };
      });
      if (r.depreciation_method === 'straight_line') {
        const start = monthOf(r.purchase_date, 1);
        for (let n = posted.length; n < life; n++) {
          const m = monthOf(start, n);
          if (r.disposed_on && m >= monthOf(r.disposed_on)) break;
          const amt = charge(r.cost_minor - r.salvage_minor, life, n);
          book -= amt;
          out.schedule.push({ month: m, amount_minor: amt, posted: false, book_value_minor: book });
        }
      }
    }
    return out;
  }

  private assetRow(id: string): AssetRow {
    const r = this.assetRows.find((a) => a.id === id);
    if (!r) throw fail(404, 'not_found', 'Asset not found.');
    return r;
  }

  listAssets(f: AssetFilter): Asset[] {
    const q = (f.q ?? '').trim().toLowerCase();
    return this.assetRows
      .filter(
        (r) =>
          (!f.status ||
            r.status === f.status ||
            (f.status === 'active' && r.status !== 'disposed')) &&
          (!f.category || same(r.category, f.category)) &&
          (!f.room_id || r.room_id === f.room_id) &&
          (!q || [r.asset_tag, r.name, r.serial_no].some((x) => x.toLowerCase().includes(q))),
      )
      .map((r) => this.assetOut(r));
  }

  getAsset(id: string): Asset {
    return this.assetOut(this.assetRow(id), true);
  }

  assetCategories(): string[] {
    return [...new Set(this.assetRows.map((r) => r.category))].sort();
  }

  private checkPlace(branchId: string, room?: string | null) {
    if (room && ROOMS.find((x) => x.id === room)?.branch_id !== branchId)
      throw fail(422, 'validation', 'Choose a room at the asset’s branch.');
  }

  saveAsset(id: string | null, input: AssetInput): Asset {
    if (input.salvage_minor > input.cost_minor)
      throw fail(422, 'validation', 'The salvage value can’t be more than the cost.');
    if (input.depreciation_method === 'straight_line' && !input.useful_life_months)
      throw fail(
        422,
        'validation',
        'Give the useful life in months for straight-line depreciation.',
      );
    if (input.purchase_date > todayIso())
      throw fail(422, 'validation', 'The purchase date can’t be in the future.');
    const life = input.depreciation_method === 'straight_line' ? input.useful_life_months! : null;
    if (id) {
      const r = this.assetRow(id);
      if (r.status === 'disposed') throw fail(409, 'asset_disposed', 'Disposed.');
      const fixed =
        r.cost_minor !== input.cost_minor ||
        r.salvage_minor !== input.salvage_minor ||
        r.depreciation_method !== input.depreciation_method ||
        r.useful_life_months !== life ||
        r.purchase_date !== input.purchase_date;
      if (fixed && r.posted.length) throw fail(422, 'depreciated', 'Depreciated.');
      Object.assign(r, {
        name: input.name.trim(),
        category: input.category.trim(),
        serial_no: input.serial_no?.trim() ?? '',
        vendor_id: input.vendor_id ?? null,
        purchase_date: input.purchase_date,
        cost_minor: input.cost_minor,
        salvage_minor: input.salvage_minor,
        depreciation_method: input.depreciation_method,
        useful_life_months: life,
        notes: input.notes?.trim() ?? '',
      });
      return this.assetOut(r);
    }
    this.checkPlace(input.branch_id, input.room_id);
    const status = input.status ?? 'in_use';
    const r: AssetRow = {
      id: `as-${++this.seq}`,
      branch_id: input.branch_id,
      asset_tag: `AST-${String(++this.assetSeq).padStart(5, '0')}`,
      name: input.name.trim(),
      category: input.category.trim(),
      serial_no: input.serial_no?.trim() ?? '',
      vendor_id: input.vendor_id ?? null,
      purchase_date: input.purchase_date,
      cost_minor: input.cost_minor,
      salvage_minor: input.salvage_minor,
      depreciation_method: input.depreciation_method,
      useful_life_months: life,
      room_id: input.room_id ?? null,
      employee_id: input.employee_id ?? null,
      status,
      disposed_on: null,
      disposal_value_minor: null,
      disposal_note: '',
      notes: input.notes?.trim() ?? '',
      created_at: new Date().toISOString(),
      moves: [],
      posted: [],
    };
    r.moves.push(this.move(input.purchase_date, status, r.room_id, r.employee_id, 'Registered'));
    this.assetRows.push(r);
    return this.assetOut(r);
  }

  private move(
    on: string,
    status: AssetMove['status'],
    room: string | null,
    emp: string | null,
    note: string,
  ): AssetMove {
    return {
      id: `mv-${++this.seq}`,
      moved_on: on,
      status,
      room_name: ROOMS.find((x) => x.id === room)?.name ?? '',
      employee_name: STAFF.find((e) => e.id === emp)?.name ?? '',
      note,
      created_by_name: 'Demo Owner',
      created_at: new Date().toISOString(),
    };
  }

  moveAsset(id: string, input: MoveInput): Asset {
    const r = this.assetRow(id);
    if (r.status === 'disposed') throw fail(409, 'asset_disposed', 'Disposed.');
    if (input.moved_on < r.purchase_date || input.moved_on > todayIso())
      throw fail(422, 'validation', 'The date must be after the purchase and not in the future.');
    this.checkPlace(r.branch_id, input.room_id);
    r.status = input.status;
    r.room_id = input.room_id ?? null;
    r.employee_id = input.employee_id ?? null;
    r.moves.push(
      this.move(input.moved_on, r.status, r.room_id, r.employee_id, input.note?.trim() ?? ''),
    );
    return this.assetOut(r, true);
  }

  disposeAsset(id: string, input: DisposeInput): Asset {
    const r = this.assetRow(id);
    if (r.status === 'disposed') throw fail(409, 'asset_disposed', 'Disposed.');
    if (input.disposed_on < r.purchase_date || input.disposed_on > todayIso())
      throw fail(
        422,
        'validation',
        'The disposal date must be after the purchase and not in the future.',
      );
    const last = r.posted[r.posted.length - 1]?.month;
    if (last && monthOf(input.disposed_on) <= last)
      throw fail(
        422,
        'validation',
        'Depreciation is posted through that month; dispose of it after.',
      );
    Object.assign(r, {
      status: 'disposed',
      disposed_on: input.disposed_on,
      disposal_value_minor: input.disposal_value_minor ?? null,
      disposal_note: input.note?.trim() ?? '',
      room_id: null,
      employee_id: null,
    });
    r.moves.push(this.move(input.disposed_on, 'disposed', null, null, input.note?.trim() ?? ''));
    return this.assetOut(r, true);
  }

  runDepreciation(month: string): DepreciationRun {
    const upTo = month + '-01';
    if (upTo > monthOf(todayIso()))
      throw fail(422, 'validation', 'Depreciation can only be run up to the current month.');
    const out: DepreciationRun = { month: upTo, assets: 0, months: 0, amount_minor: 0 };
    for (const r of this.assetRows) {
      if (r.depreciation_method !== 'straight_line' || !r.useful_life_months) continue;
      const life = r.useful_life_months;
      const start = monthOf(r.purchase_date, 1);
      let charged = false;
      for (let n = r.posted.length; n < life; n++) {
        const m = monthOf(start, n);
        if (m > upTo || (r.disposed_on && m >= monthOf(r.disposed_on))) break;
        const amt = charge(r.cost_minor - r.salvage_minor, life, n);
        r.posted.push({ month: m, amount: amt });
        out.months++;
        out.amount_minor += amt;
        charged = true;
      }
      if (charged) out.assets++;
    }
    return out;
  }
}
