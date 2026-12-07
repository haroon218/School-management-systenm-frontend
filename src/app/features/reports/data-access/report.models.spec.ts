import { describe, expect, it } from 'vitest';
import {
  clean,
  groupByCategory,
  optionsFor,
  reconcile,
  searchRows,
  sortRows,
  sumOf,
  validate,
  type ReportParam,
} from './report.models';

const params: ReportParam[] = [
  { key: 'period', label: 'Period', kind: 'date_range', required: true, max_days: 31 },
  { key: 'on', label: 'Date', kind: 'date', required: false },
  { key: 'month', label: 'Month', kind: 'month', required: false },
  {
    key: 'mode',
    label: 'Mode',
    kind: 'select',
    required: false,
    options: [{ value: 'cash', label: 'Cash' }],
  },
  { key: 'top', label: 'Top', kind: 'number', required: true, min: 1, max: 50 },
  {
    key: 'class_id',
    label: 'Class',
    kind: 'class',
    required: false,
    options: [
      { value: 'c1', label: 'Class 1' },
      { value: 'c2', label: 'Class 2' },
    ],
  },
  {
    key: 'section_id',
    label: 'Section',
    kind: 'section',
    required: false,
    depends_on: 'class_id',
    options: [
      { value: 's1', label: 'Class 1 A', parent: 'c1' },
      { value: 's2', label: 'Class 2 A', parent: 'c2' },
    ],
  },
];
const def = { params };

describe('report validation', () => {
  it('accepts a complete, valid set', () => {
    expect(
      validate(def, {
        period_from: '2026-12-01',
        period_to: '2026-12-07',
        top: '10',
        mode: 'cash',
      }),
    ).toEqual({});
  });

  it('reports every problem by query key', () => {
    expect(
      validate(def, {
        period_from: '2026-12-09',
        period_to: '2026-12-01',
        on: '2026-02-30',
        month: '2026-13',
        mode: 'gold',
        top: '500',
        class_id: 'zzz',
      }),
    ).toEqual({
      period_to: 'The end date is before the start date.',
      on: 'Enter a valid date.',
      month: 'Choose a month.',
      mode: 'Choose one of the listed options.',
      top: 'Enter a number from 1 to 50.',
      class_id: 'Choose one of the listed options.',
    });
  });

  it('requires required values and caps ranges', () => {
    expect(validate(def, {})).toEqual({
      period_from: 'Choose a start date.',
      period_to: 'Choose an end date.',
      top: 'Top is required.',
    });
    expect(validate(def, { period_from: '2026-01-01', period_to: '2026-03-01', top: '2' })).toEqual(
      {
        period_to: 'Choose at most 31 days.',
      },
    );
    expect(
      validate(def, { period_from: '2026-12-01', period_to: '2026-12-07', top: '2.5' }),
    ).toEqual({
      top: 'Enter a whole number.',
    });
  });
});

describe('dependent options', () => {
  it('narrows sections to the chosen class and drops a mismatch', () => {
    const section = params.find((p) => p.key === 'section_id')!;
    expect(optionsFor(section, { class_id: 'c1' }).map((o) => o.value)).toEqual(['s1']);
    expect(optionsFor(section, {}).length).toBe(2);
    expect(reconcile(def, { class_id: 'c2', section_id: 's1' })).toEqual({ class_id: 'c2' });
    expect(reconcile(def, { class_id: 'c1', section_id: 's1' })).toEqual({
      class_id: 'c1',
      section_id: 's1',
    });
  });

  it('keeps only the report’s own non-empty values', () => {
    expect(clean(def, { period_from: '2026-12-01', top: '', utm: 'x', mode: 'cash' })).toEqual({
      period_from: '2026-12-01',
      mode: 'cash',
    });
  });
});

describe('table helpers', () => {
  const rows = [
    { name: 'Class 10', n: 3, v: null },
    { name: 'Class 2', n: 10, v: 'b' },
    { name: 'class 1', n: 1, v: 'a' },
  ];
  it('sorts naturally, numbers numerically, empties last', () => {
    expect(sortRows(rows, 'name', 'asc').map((r) => r['name'])).toEqual([
      'class 1',
      'Class 2',
      'Class 10',
    ]);
    expect(sortRows(rows, 'n', 'desc').map((r) => r['n'])).toEqual([10, 3, 1]);
    expect(sortRows(rows, 'v', 'asc').map((r) => r['v'])).toEqual(['a', 'b', null]);
    expect(sortRows(rows, null, 'asc')).toBe(rows);
  });

  it('searches every word across columns and sums', () => {
    const cols = [
      { key: 'name', label: 'Name', type: 'text' as const },
      { key: 'v', label: 'V', type: 'text' as const },
    ];
    expect(searchRows(rows, cols, 'class b').map((r) => r['name'])).toEqual(['Class 2']);
    expect(sumOf(rows, 'n')).toBe(14);
  });

  it('groups the catalog in a fixed category order', () => {
    const g = groupByCategory([
      { id: 'a.b', title: 'X', description: '', category: 'Fees' },
      { id: 'c.d', title: 'Y', description: '', category: 'Zebra' },
      { id: 'e.f', title: 'Z', description: '', category: 'Students' },
    ]);
    expect(g.map((x) => x.title)).toEqual(['Students', 'Fees', 'Zebra']);
  });
});
