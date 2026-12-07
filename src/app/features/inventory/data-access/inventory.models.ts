import { toProblem } from '../../../core/http/api.models';
import type { BadgeTone } from '../../../shared/ui/badge/badge';
import { problemMessage } from '../../../core/http/problem';

/** Inventory (M19, 4.12a, D072). */
export interface Category {
  id: string;
  name: string;
  active: boolean;
  items: number;
}

export interface Unit {
  id: string;
  name: string;
  symbol: string;
  decimals: boolean;
  items: number;
}

export interface UnitInput {
  name: string;
  symbol: string;
  decimals: boolean;
}

export interface Item {
  id: string;
  category_id: string | null;
  category_name: string;
  unit_id: string;
  unit_name: string;
  unit_symbol: string;
  decimals: boolean;
  name: string;
  sku: string;
  description: string;
  reorder_level: number | null;
  is_saleable: boolean;
  sale_price_minor: number | null;
  active: boolean;
  qty: number;
  value_minor: number;
  low: boolean;
}

export interface ItemInput {
  category_id?: string | null;
  unit_id: string;
  name: string;
  sku?: string | null;
  description?: string | null;
  reorder_level?: number | null;
  is_saleable: boolean;
  sale_price_minor?: number | null;
  active?: boolean;
}

export interface ItemFilter {
  q?: string;
  category_id?: string;
  store_id?: string;
  archived?: boolean;
  low?: boolean;
}

export interface Store {
  id: string;
  branch_id: string;
  branch_name: string;
  name: string;
  location: string;
  keeper_employee_id: string | null;
  keeper_name: string;
  active: boolean;
  items: number;
  value_minor: number;
}

export interface StoreInput {
  branch_id: string;
  name: string;
  location?: string | null;
  keeper_employee_id?: string | null;
  active?: boolean;
}

export type EntryType = 'receive' | 'issue' | 'transfer' | 'adjust' | 'return';

export const ENTRY_TYPES: [EntryType, string, string][] = [
  ['receive', 'Receive', 'Stock coming in: opening stock, a delivery or a donation.'],
  ['issue', 'Issue', 'Stock handed out to a person, class or department.'],
  ['transfer', 'Transfer', 'Move stock from one store to another.'],
  ['return', 'Return', 'Unused stock given back to the store.'],
  ['adjust', 'Adjust', 'Correct the count after a check: breakage, loss or a miscount.'],
];
export const typeLabel = (t: string) => ENTRY_TYPES.find((x) => x[0] === t)?.[1] ?? t;
export const typeTone = (t: string): BadgeTone =>
  (
    ({
      receive: 'success',
      return: 'info',
      issue: 'warning',
      transfer: 'primary',
      adjust: 'neutral',
    }) as Record<string, BadgeTone>
  )[t] ?? 'neutral';

export interface EntryLine {
  item_id: string;
  item_name: string;
  unit_symbol: string;
  qty: number;
  unit_cost_minor: number;
  value_minor: number;
}

export interface Entry {
  id: string;
  entry_no: string;
  type: EntryType;
  store_id: string;
  store_name: string;
  to_store_id: string | null;
  to_store_name: string;
  entry_date: string;
  issued_to_employee_id: string | null;
  issued_to: string;
  reference: string;
  notes: string;
  created_by_name: string;
  created_at: string;
  line_count: number;
  value_minor: number;
  lines?: EntryLine[];
}

export interface EntryLineInput {
  item_id: string;
  qty: number;
  unit_cost_minor?: number;
}

export interface EntryInput {
  type: EntryType;
  store_id: string;
  to_store_id?: string;
  entry_date: string;
  issued_to_employee_id?: string;
  issued_to?: string;
  reference?: string;
  notes?: string;
  lines: EntryLineInput[];
}

export interface EntryFilter {
  store_id?: string;
  type?: string;
  q?: string;
}

export interface Balance {
  store_id: string;
  store_name: string;
  item_id: string;
  item_name: string;
  sku: string;
  category_name: string;
  unit_symbol: string;
  qty: number;
  value_minor: number;
  avg_cost_minor: number;
  low: boolean;
}

export interface Movement {
  id: string;
  entry_id: string;
  entry_no: string;
  type: EntryType;
  store_id: string;
  store_name: string;
  date: string;
  qty: number;
  unit_cost_minor: number;
  value_minor: number;
  balance_qty: number;
  issued_to: string;
  reference: string;
}

export interface Person {
  id: string;
  name: string;
  code: string;
  detail: string;
}

/** A quantity for display: up to 3 decimals, no trailing zeros. */
export const qty = (n: number) =>
  Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);

/** Parse a typed quantity (NaN when not a number). */
export const parseQty = (v: string | number | null | undefined) =>
  v === null || v === undefined || String(v).trim() === '' ? NaN : Number(String(v).trim());

/** Moving average cost per unit in minor units (0 when empty). */
export const avgCost = (q: number, valueMinor: number) => (q > 0 ? Math.round(valueMinor / q) : 0);

export const IV_ERRORS: Record<string, string> = {
  duplicate_category: 'A category with this name already exists.',
  duplicate_unit: 'A unit with this name already exists.',
  duplicate_item: 'An item with this name already exists.',
  duplicate_sku: 'Another item already has this SKU.',
  duplicate_store: 'A store with this name already exists at the branch.',
  category_in_use: 'Items use this category; archive it instead.',
  unit_in_use: 'Items are counted in this unit.',
  item_in_use: 'This item has stock history; archive it instead.',
  store_in_use: 'This store has stock history; archive it instead.',
  in_stock: 'There is still stock; issue or adjust it to zero first.',
  fractions_in_use: 'Some stock in this unit is fractional, so it must allow decimals.',
  inactive: 'The item or store is archived.',
  whole_units: 'This item is counted in whole units.',
  insufficient_stock: 'There isn’t enough stock in the store for this.',
  po_state: 'The order can’t do that now; refresh to see where it is.',
  over_receipt: 'That’s more than is still to come on the order.',
  not_on_order: 'Receive only items on the order.',
  before_order: 'Goods can’t arrive before the order date.',
  not_saleable: 'Only items marked for sale in the school store can be sold.',
  not_enrolled: 'The student isn’t enrolled in an open year, so this can’t go on the fee account.',
  depreciated: 'Depreciation has been posted, so cost, salvage, life and purchase date are fixed.',
  asset_disposed: 'This asset has been disposed of.',
};

export function ivError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return problemMessage(p, { codes: IV_ERRORS, fallback: fallback });
}

// ── Purchase orders (4.12b, D073) ──

export type POStatus = 'draft' | 'ordered' | 'partial' | 'received' | 'closed' | 'cancelled';

export const PO_STATUS: Record<POStatus, string> = {
  draft: 'Draft',
  ordered: 'Ordered',
  partial: 'Part received',
  received: 'Received',
  closed: 'Closed short',
  cancelled: 'Cancelled',
};

export const poTone = (s: POStatus): BadgeTone =>
  (
    ({
      draft: 'neutral',
      ordered: 'info',
      partial: 'warning',
      received: 'success',
      closed: 'neutral',
      cancelled: 'neutral',
    }) as Record<POStatus, BadgeTone>
  )[s];

export interface Vendor {
  id: string;
  name: string;
  phone: string;
}

export interface POLine {
  line_no: number;
  item_id: string;
  item_name: string;
  unit_symbol: string;
  decimals: boolean;
  qty: number;
  unit_cost_minor: number;
  value_minor: number;
  received_qty: number;
  pending_qty: number;
}

export interface Receipt {
  entry_id: string;
  entry_no: string;
  received_on: string;
  reference: string;
  value_minor: number;
  bill_id: string | null;
  bill_number: string;
  bill_status: string;
  created_by_name: string;
  created_at: string;
}

export interface PurchaseOrder {
  id: string;
  branch_id: string;
  po_no: string;
  vendor_id: string;
  vendor_name: string;
  store_id: string;
  store_name: string;
  order_date: string;
  expected_date: string | null;
  status: POStatus;
  notes: string;
  created_by_name: string;
  ordered_at: string | null;
  closed_at: string | null;
  created_at: string;
  line_count: number;
  total_minor: number;
  received_minor: number;
  lines?: POLine[];
  receipts?: Receipt[];
}

export interface POInput {
  vendor_id: string;
  store_id: string;
  order_date: string;
  expected_date?: string;
  notes?: string;
  place?: boolean;
  lines: { item_id: string; qty: number; unit_cost_minor: number }[];
}

export interface ReceiptInput {
  received_on: string;
  reference?: string;
  notes?: string;
  lines: { item_id: string; qty: number; unit_cost_minor?: number }[];
}

export interface POFilter {
  status?: string;
  vendor_id?: string;
  store_id?: string;
  q?: string;
}

export type POAction = 'place' | 'cancel' | 'close';

/** Nothing has arrived yet, so the order can still be edited. */
export const poEditable = (o: PurchaseOrder) => o.status === 'draft' || o.status === 'ordered';
/** Goods can arrive against it. */
export const poOpen = (o: PurchaseOrder) => o.status === 'ordered' || o.status === 'partial';

// ── School store sales (4.13, D074) ──

export type Payment = 'cash' | 'fee_ledger';

export const PAYMENTS: [Payment, string][] = [
  ['cash', 'Cash'],
  ['fee_ledger', 'On the fee account'],
];
export const paymentLabel = (p: string) => PAYMENTS.find((x) => x[0] === p)?.[1] ?? p;

export interface SaleLine {
  line_no: number;
  item_id: string;
  item_name: string;
  unit_symbol: string;
  qty: number;
  unit_price_minor: number;
  amount_minor: number;
}

export interface Sale {
  id: string;
  branch_id: string;
  sale_no: string;
  store_id: string;
  store_name: string;
  student_id: string | null;
  buyer_name: string;
  admission_no: string;
  sale_date: string;
  payment: Payment;
  total_minor: number;
  entry_id: string;
  entry_no: string;
  invoice_id: string | null;
  invoice_no: string;
  notes: string;
  created_by_name: string;
  created_at: string;
  line_count: number;
  lines?: SaleLine[];
}

export interface SaleInput {
  store_id: string;
  student_id?: string;
  buyer_name?: string;
  sale_date: string;
  payment: Payment;
  notes?: string;
  lines: { item_id: string; qty: number; unit_price_minor?: number }[];
}

export interface SaleFilter {
  student_id?: string;
  store_id?: string;
  payment?: string;
  q?: string;
}

export interface MyPurchase {
  id: string;
  sale_no: string;
  student_id: string;
  student_name: string;
  sale_date: string;
  payment: Payment;
  total_minor: number;
  invoice_no: string;
}

// ── Fixed assets (4.14, D075) ──

export type AssetStatus = 'in_use' | 'in_store' | 'under_repair' | 'disposed';
export type DeprMethod = 'straight_line' | 'none';

export const ASSET_STATUS: Record<AssetStatus, string> = {
  in_use: 'In use',
  in_store: 'In store',
  under_repair: 'Under repair',
  disposed: 'Disposed',
};
/** Statuses a move can set (disposal has its own action). */
export const MOVE_STATUSES = (['in_use', 'in_store', 'under_repair'] as const).map(
  (s) => [s, ASSET_STATUS[s]] as const,
);
export const assetTone = (s: AssetStatus): BadgeTone =>
  s === 'in_use' ? 'success' : s === 'under_repair' ? 'warning' : 'neutral';

export interface AssetMove {
  id: string;
  moved_on: string;
  status: AssetStatus;
  room_name: string;
  employee_name: string;
  note: string;
  created_by_name: string;
  created_at: string;
}

export interface DeprMonth {
  month: string;
  amount_minor: number;
  posted: boolean;
  book_value_minor: number;
}

export interface Asset {
  id: string;
  branch_id: string;
  branch_name: string;
  asset_tag: string;
  name: string;
  category: string;
  serial_no: string;
  vendor_id: string | null;
  vendor_name: string;
  purchase_date: string;
  cost_minor: number;
  salvage_minor: number;
  depreciation_method: DeprMethod;
  useful_life_months: number | null;
  monthly_minor: number;
  depreciated_minor: number;
  book_value_minor: number;
  depreciated_through: string | null;
  room_id: string | null;
  room_name: string;
  employee_id: string | null;
  employee_name: string;
  status: AssetStatus;
  disposed_on: string | null;
  disposal_value_minor: number | null;
  disposal_note: string;
  notes: string;
  created_at: string;
  moves?: AssetMove[];
  schedule?: DeprMonth[];
}

export interface AssetInput {
  branch_id: string;
  name: string;
  category: string;
  serial_no?: string | null;
  vendor_id?: string | null;
  purchase_date: string;
  cost_minor: number;
  salvage_minor: number;
  depreciation_method: DeprMethod;
  useful_life_months?: number | null;
  room_id?: string | null;
  employee_id?: string | null;
  status?: Exclude<AssetStatus, 'disposed'>;
  notes?: string | null;
}

export interface AssetFilter {
  status?: string;
  category?: string;
  room_id?: string;
  q?: string;
}

export interface MoveInput {
  moved_on: string;
  status: Exclude<AssetStatus, 'disposed'>;
  room_id?: string | null;
  employee_id?: string | null;
  note?: string | null;
}

export interface DisposeInput {
  disposed_on: string;
  disposal_value_minor?: number | null;
  note?: string | null;
}

export interface DepreciationRun {
  month: string;
  assets: number;
  months: number;
  amount_minor: number;
}

export interface RoomOption {
  id: string;
  name: string;
  branch_id: string;
}
