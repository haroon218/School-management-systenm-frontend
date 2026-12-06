import { describe, expect, it } from 'vitest';
import { todayIso } from '../../../shared/ui/date-picker/date-utils';
import { InventoryDemoBackend } from './inventory.demo';
import { avgCost, parseQty, qty } from './inventory.models';

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { error: { code: string } }).error.code;
  }
  return null;
};

const chalk = (d: InventoryDemoBackend, store = 'st-main') =>
  d.stock(store, 'it-chalk')[0]?.qty ?? 0;

describe('InventoryDemoBackend', () => {
  it('holds the seeded stock at moving average cost', () => {
    const d = new InventoryDemoBackend();
    expect(chalk(d)).toBe(16);
    const it = d.getItem('it-chalk');
    expect(it.value_minor).toBe(16 * 15000);
    expect(d.getItem('it-clean').qty).toBe(12.5);
  });

  it('receives at a new cost and averages it', () => {
    const d = new InventoryDemoBackend();
    d.createEntry({
      type: 'receive',
      store_id: 'st-main',
      entry_date: todayIso(),
      lines: [{ item_id: 'it-chalk', qty: 4, unit_cost_minor: 20000 }],
    });
    const b = d.stock('st-main', 'it-chalk')[0];
    expect(b.qty).toBe(20);
    expect(b.avg_cost_minor).toBe(16000);
  });

  it('refuses issues beyond the stock and fractions of whole items', () => {
    const d = new InventoryDemoBackend();
    const base = {
      type: 'issue' as const,
      store_id: 'st-main',
      entry_date: todayIso(),
      issued_to: 'Science dept',
    };
    expect(code(() => d.createEntry({ ...base, lines: [{ item_id: 'it-chalk', qty: 99 }] }))).toBe(
      'insufficient_stock',
    );
    expect(code(() => d.createEntry({ ...base, lines: [{ item_id: 'it-chalk', qty: 1.5 }] }))).toBe(
      'whole_units',
    );
  });

  it('transfers stock between stores with its value', () => {
    const d = new InventoryDemoBackend();
    d.createEntry({
      type: 'transfer',
      store_id: 'st-main',
      to_store_id: 'st-lab',
      entry_date: todayIso(),
      lines: [{ item_id: 'it-chalk', qty: 6 }],
    });
    expect(chalk(d)).toBe(10);
    expect(chalk(d, 'st-lab')).toBe(6);
    expect(d.getItem('it-chalk').value_minor).toBe(16 * 15000);
    const card = d.ledger('it-chalk', 'st-lab');
    expect(card.at(-1)?.balance_qty).toBe(6);
  });

  it('receives goods against an order and closes it short', () => {
    const d = new InventoryDemoBackend();
    const po = d.listOrders({ status: 'open' })[0];
    expect(po.po_no).toBe('PO-00001');
    expect(
      code(() =>
        d.receive(po.id, { received_on: todayIso(), lines: [{ item_id: 'it-paper', qty: 21 }] }),
      ),
    ).toBe('over_receipt');
    expect(
      code(() =>
        d.receive(po.id, { received_on: todayIso(), lines: [{ item_id: 'it-tube', qty: 1 }] }),
      ),
    ).toBe('validation_failed');
    const after = d.receive(po.id, {
      received_on: todayIso(),
      reference: 'DN-9',
      lines: [{ item_id: 'it-paper', qty: 20 }],
    });
    expect(after.status).toBe('partial');
    expect(after.receipts?.[0].bill_number).toMatch(/^BIL-/);
    expect(d.getItem('it-paper').qty).toBe(28);
    expect(code(() => d.orderAction(po.id, 'cancel'))).toBe('po_state');
    expect(d.orderAction(po.id, 'close').status).toBe('closed');
    const draft = d.listOrders({ status: 'draft' })[0];
    d.removeOrder(draft.id);
    expect(d.listOrders({}).length).toBe(1);
  });

  it('sells saleable items for cash or on the fee account', () => {
    const d = new InventoryDemoBackend();
    expect(d.myPurchases()).toHaveLength(1);
    expect(d.getItem('it-tie').qty).toBe(28);
    const base = { store_id: 'st-main', sale_date: todayIso() };
    expect(
      code(() =>
        d.createSale({ ...base, payment: 'cash', lines: [{ item_id: 'it-chalk', qty: 1 }] }),
      ),
    ).toBe('validation_failed');
    expect(
      code(() =>
        d.createSale({
          ...base,
          buyer_name: 'Visitor',
          payment: 'cash',
          lines: [{ item_id: 'it-chalk', qty: 1 }],
        }),
      ),
    ).toBe('not_saleable');
    const cash = d.createSale({
      ...base,
      buyer_name: 'Visitor',
      payment: 'cash',
      lines: [{ item_id: 'it-tie', qty: 3 }],
    });
    expect(cash.total_minor).toBe(135000);
    expect(cash.invoice_no).toBe('');
    expect(d.getItem('it-tie').qty).toBe(25);
    expect(d.listSales({ payment: 'fee_ledger' })[0].invoice_no).toMatch(/^INV-/);
  });

  it('depreciates fixed assets month by month and locks what was posted', () => {
    const d = new InventoryDemoBackend();
    const [pj, desk, laptop] = d.listAssets({});
    expect(pj.asset_tag).toBe('AST-00001');
    // Bought four months ago, charged from the month after, posted through two months ago.
    expect(pj.monthly_minor).toBe(375000);
    expect(pj.depreciated_minor).toBe(750000);
    expect(desk.book_value_minor).toBe(desk.cost_minor);
    expect(laptop.depreciated_minor).toBe(500000);

    const t = todayIso();
    const last = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 2, 1))
      .toISOString()
      .slice(0, 7);
    const run = d.runDepreciation(last);
    expect(run).toMatchObject({ assets: 2, months: 2, amount_minor: 875000 });
    expect(d.runDepreciation(last).months).toBe(0);
    const next = new Date(Date.UTC(+t.slice(0, 4), +t.slice(5, 7), 1)).toISOString().slice(0, 7);
    expect(code(() => d.runDepreciation(next))).toBe('validation');

    const full = d.getAsset(pj.id);
    expect(full.schedule!.length).toBe(36);
    expect(full.schedule!.filter((m) => m.posted).length).toBe(3);
    expect(full.schedule!.at(-1)!.book_value_minor).toBe(1500000);
    expect(
      code(() => d.saveAsset(pj.id, { ...pj, status: undefined, cost_minor: pj.cost_minor + 100 })),
    ).toBe('depreciated');
    expect(d.saveAsset(pj.id, { ...pj, status: undefined, name: 'Projector' }).name).toBe(
      'Projector',
    );

    const moved = d.moveAsset(pj.id, { moved_on: t, status: 'in_store', room_id: 'rm-office' });
    expect(moved.room_name).toBe('Principal office');
    expect(moved.moves!.length).toBe(2);
    expect(code(() => d.disposeAsset(pj.id, { disposed_on: last + '-15' }))).toBe('validation');
    const gone = d.disposeAsset(pj.id, { disposed_on: t, disposal_value_minor: 5000000 });
    expect(gone.status).toBe('disposed');
    expect(gone.schedule!.every((m) => m.posted)).toBe(true);
    expect(code(() => d.moveAsset(pj.id, { moved_on: t, status: 'in_use' }))).toBe(
      'asset_disposed',
    );
    expect(d.listAssets({ status: 'active' }).map((a) => a.asset_tag)).toEqual([
      'AST-00002',
      'AST-00003',
    ]);
  });

  it('protects masters that are in use', () => {
    const d = new InventoryDemoBackend();
    expect(code(() => d.removeItem('it-chalk'))).toBe('item_in_use');
    expect(code(() => d.removeStore('st-main'))).toBe('store_in_use');
  });
});

describe('inventory helpers', () => {
  it('formats and parses quantities', () => {
    expect(qty(2)).toBe('2');
    expect(qty(12.5)).toBe('12.5');
    expect(qty(0.1 + 0.2)).toBe('0.3');
    expect(parseQty(' 3.25 ')).toBe(3.25);
    expect(parseQty('')).toBeNaN();
    expect(avgCost(4, 1000)).toBe(250);
    expect(avgCost(0, 1000)).toBe(0);
  });
});
