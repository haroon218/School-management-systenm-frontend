import type {
  ReportDefinition,
  ReportEntry,
  ReportResult,
  ReportView,
  Row,
  Values,
} from './report.models';

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => today().slice(0, 8) + '01';

const CLASSES = ['Nursery', 'Prep', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];

/** Three representative reports so the runner can be explored without the API. */
const DEFS: ReportDefinition[] = [
  {
    id: 'students.strength',
    category: 'Students',
    title: 'Class strength',
    description: 'Boys, girls and total per class against seats available.',
    needs_year: true,
    params: [],
    values: {},
    columns: [
      { key: 'class', label: 'Class', type: 'text' },
      { key: 'sections', label: 'Sections', type: 'number', total: true },
      { key: 'boys', label: 'Boys', type: 'number', total: true },
      { key: 'girls', label: 'Girls', type: 'number', total: true },
      { key: 'total', label: 'Total', type: 'number', total: true },
      { key: 'capacity', label: 'Seats', type: 'number', total: true },
    ],
    chart: { type: 'bar', x: 'class', y: ['boys', 'girls'] },
  },
  {
    id: 'fees.daily',
    category: 'Fees',
    title: 'Daily collection summary',
    description: 'Money received per day, split by cash, bank, cheque and other.',
    needs_year: false,
    params: [{ key: 'period', label: 'Period', kind: 'date_range', required: true, max_days: 366 }],
    values: {},
    columns: [
      { key: 'day', label: 'Date', type: 'date' },
      { key: 'payments', label: 'Receipts', type: 'number', total: true },
      { key: 'cash', label: 'Cash', type: 'money', total: true },
      { key: 'bank', label: 'Bank', type: 'money', total: true },
      { key: 'total', label: 'Total', type: 'money', total: true },
    ],
    chart: { type: 'line', x: 'day', y: ['total'] },
  },
  {
    id: 'attendance.students',
    category: 'Attendance',
    title: 'Student attendance summary',
    description: 'Days present, absent, late and on leave per student, with the percentage.',
    needs_year: true,
    params: [
      { key: 'period', label: 'Period', kind: 'date_range', required: true, max_days: 366 },
      {
        key: 'class_id',
        label: 'Class',
        kind: 'class',
        required: false,
        options: CLASSES.map((c, i) => ({ value: 'demo-class-' + i, label: c })),
      },
      {
        key: 'below',
        label: 'Only below %',
        kind: 'number',
        required: false,
        min: 1,
        max: 100,
        help: 'Show only students under this attendance percentage.',
      },
    ],
    values: {},
    columns: [
      { key: 'admission_no', label: 'Adm. no', type: 'text' },
      { key: 'student', label: 'Student', type: 'text' },
      { key: 'class', label: 'Class', type: 'text' },
      { key: 'present', label: 'Present', type: 'number' },
      { key: 'absent', label: 'Absent', type: 'number' },
      { key: 'percent', label: 'Attendance', type: 'percent' },
    ],
  },
];

const NAMES = [
  'Ayesha Khan',
  'Bilal Ahmed',
  'Fatima Noor',
  'Hamza Ali',
  'Zainab Raza',
  'Omar Farooq',
  'Sara Iqbal',
  'Usman Tariq',
];

function rows(id: string, v: Values): Row[] {
  switch (id) {
    case 'students.strength':
      return CLASSES.map((c, i) => {
        const boys = 18 + ((i * 7) % 9);
        const girls = 16 + ((i * 5) % 11);
        return { class: c, sections: 2, boys, girls, total: boys + girls, capacity: 80 };
      });
    case 'fees.daily': {
      const out: Row[] = [];
      const from = new Date((v['period_from'] || monthStart()) + 'T00:00:00Z');
      const to = new Date((v['period_to'] || today()) + 'T00:00:00Z');
      for (let d = from, i = 0; d <= to && i < 62; d = new Date(d.getTime() + 86_400_000), i++) {
        if (d.getUTCDay() === 0) continue;
        const cash = (40 + ((i * 13) % 50)) * 100_000;
        const bank = (20 + ((i * 7) % 30)) * 100_000;
        out.push({
          day: d.toISOString().slice(0, 10),
          payments: 8 + (i % 9),
          cash,
          bank,
          total: cash + bank,
        });
      }
      return out;
    }
    default: {
      const all = NAMES.map((n, i) => {
        const present = 18 - (i % 5) * 2;
        const absent = 20 - present;
        return {
          admission_no: 'ADM-' + String(i + 1).padStart(5, '0'),
          student: n,
          class: CLASSES[i % CLASSES.length],
          present,
          absent,
          percent: Math.round((present / 20) * 1000) / 10,
        };
      });
      const below = Number(v['below'] || 0);
      return below ? all.filter((r) => r.percent < below) : all;
    }
  }
}

export class ReportsDemoBackend {
  private views: ReportView[] = [];

  catalog(): ReportEntry[] {
    return DEFS.map(({ id, title, description, category }) => ({
      id,
      title,
      description,
      category,
    }));
  }

  describe(id: string): ReportDefinition {
    const d = DEFS.find((x) => x.id === id);
    if (!d) throw new Error('report not found');
    const values: Values = {};
    for (const p of d.params) {
      if (p.kind === 'date_range') {
        values[p.key + '_from'] = monthStart();
        values[p.key + '_to'] = today();
      }
    }
    return { ...d, values, year: d.needs_year ? { id: 'demo-year', name: '2026-27' } : null };
  }

  run(id: string, v: Values): ReportResult {
    const d = this.describe(id);
    const r = rows(id, { ...d.values, ...v });
    const totals: Record<string, number> = {};
    for (const c of d.columns)
      if (c.total) totals[c.key] = r.reduce((s, x) => s + Number(x[c.key] ?? 0), 0);
    return {
      report_id: id,
      title: d.title,
      columns: d.columns,
      rows: r,
      totals,
      row_count: r.length,
      truncated: false,
      values: { ...d.values, ...v },
      year: d.year,
      currency: 'PKR',
      timezone: 'Asia/Karachi',
      generated_at: new Date().toISOString(),
    };
  }

  listViews(id: string): ReportView[] {
    return this.views.filter((v) => v.report_id === id);
  }

  saveView(id: string, name: string, params: Values, shared: boolean): ReportView {
    const v: ReportView = {
      id: 'demo-view-' + (this.views.length + 1),
      report_id: id,
      name,
      params,
      shared,
      mine: true,
      owner_name: 'You',
      created_at: new Date().toISOString(),
    };
    this.views = [...this.views, v];
    return v;
  }

  deleteView(viewId: string): void {
    this.views = this.views.filter((v) => v.id !== viewId);
  }
}
