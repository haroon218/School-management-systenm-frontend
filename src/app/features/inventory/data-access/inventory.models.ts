import { toProblem } from '../../../core/http/api.models';
import type { BadgeTone } from '../../../shared/ui/badge/badge';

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
};

export function ivError(e: unknown, fallback = 'Something went wrong.'): string {
  const p = toProblem(e);
  return IV_ERRORS[p.code] ?? p.errors?.[0]?.message ?? p.detail ?? fallback;
}
