import { HttpErrorResponse } from '@angular/common/http';
import type {
  AcademicYear,
  Branch,
  BranchInput,
  ProfileUpdate,
  SchoolProfile,
  Term,
  YearInput,
} from './settings.models';

/** In-memory stand-in for the school-setup API in demo mode. Delete when demo mode is retired. */
const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

let seq = 500;
const id = (p: string) => `${p}-${++seq}`;

export class SettingsDemoBackend {
  profile: SchoolProfile = {
    id: 'demo-tenant',
    slug: 'greenfield',
    name: 'Greenfield Grammar School',
    legal_name: 'Greenfield Educational Trust',
    status: 'trial',
    country: 'PK',
    currency: 'PKR',
    timezone: 'Asia/Karachi',
    locale: 'en-PK',
    brand_hue: null,
    logo_file_id: null,
    registration_no: 'PEIRA-2019-0412',
    affiliation: 'Federal Board (FBISE)',
    motto: 'Learn · Lead · Serve',
    contact: {
      phone: '+924235550100',
      email: 'office@greenfield.edu.pk',
      website: 'https://greenfield.edu.pk',
      address: {
        line1: '12 Canal View Road',
        city: 'Lahore',
        state: 'Punjab',
        postal_code: '54000',
      },
    },
    trial_ends_at: new Date(Date.now() + 9 * 86_400_000).toISOString(),
    plan: { code: 'trial', name: 'Trial', limits: { branches: 3, students: 500 } },
  };

  branches: Branch[] = [
    {
      id: 'b-main',
      name: 'Main Campus',
      code: 'MAIN',
      address: { line1: '12 Canal View Road', city: 'Lahore' },
      phone: '+924235550100',
      email: 'main@greenfield.edu.pk',
      is_main: true,
      status: 'active',
      created_at: '2026-01-10T09:00:00Z',
    },
    {
      id: 'b-north',
      name: 'North Campus',
      code: 'NORTH',
      address: { line1: '4 Ring Road', city: 'Lahore' },
      phone: '+924235550200',
      email: null,
      is_main: false,
      status: 'active',
      created_at: '2026-03-02T09:00:00Z',
    },
  ];

  years: AcademicYear[] = [
    this.year('y-2627', 'b-main', '2026–27', '2026-04-01', '2027-03-31', 'active', [
      ['Term 1', '2026-04-01', '2026-08-31'],
      ['Term 2', '2026-09-01', '2026-12-20'],
      ['Term 3', '2027-01-05', '2027-03-31'],
    ]),
    this.year('y-2526', 'b-main', '2025–26', '2025-04-01', '2026-03-31', 'closed', [
      ['Term 1', '2025-04-01', '2025-09-30'],
      ['Term 2', '2025-10-01', '2026-03-31'],
    ]),
    this.year('y-2627n', 'b-north', '2026–27', '2026-04-01', '2027-03-31', 'active', []),
  ];

  updateProfile(u: ProfileUpdate): SchoolProfile {
    const { logo_file_id, ...rest } = u;
    this.profile = {
      ...this.profile,
      ...rest,
      ...(logo_file_id !== undefined ? { logo_file_id: logo_file_id || null } : {}),
    } as SchoolProfile;
    return this.profile;
  }

  createBranch(b: BranchInput): Branch {
    const limit = this.profile.plan.limits?.['branches'] ?? -1;
    if (limit >= 0 && this.branches.length >= limit) {
      throw fail(402, 'plan_limit_reached', 'Your plan limit for branches has been reached.');
    }
    this.checkCode(b.code);
    const out: Branch = {
      id: id('b'),
      name: b.name,
      code: b.code.toUpperCase(),
      address: b.address ?? null,
      phone: b.phone ?? null,
      email: b.email ?? null,
      is_main: false,
      status: 'active',
      created_at: new Date().toISOString(),
    };
    this.branches.push(out);
    return out;
  }

  updateBranch(bid: string, b: Partial<BranchInput>): Branch {
    const cur = this.branches.find((x) => x.id === bid)!;
    if (b.code) this.checkCode(b.code, bid);
    if (b.status === 'inactive' && cur.is_main) {
      throw fail(422, 'main_branch', "The main branch can't be deactivated.");
    }
    Object.assign(cur, b, b.code ? { code: b.code.toUpperCase() } : {});
    return { ...cur };
  }

  listYears(branchId?: string): AcademicYear[] {
    return this.years
      .filter((y) => !branchId || y.branch_id === branchId)
      .sort((a, b) => b.start_date.localeCompare(a.start_date));
  }

  createYear(y: YearInput): AcademicYear {
    const mine = this.years.filter((x) => x.branch_id === y.branch_id);
    if (mine.some((x) => x.name === y.name)) {
      throw fail(
        409,
        'year_name_taken',
        'This branch already has an academic year with this name.',
      );
    }
    if (mine.some((x) => y.start_date <= x.end_date && y.end_date >= x.start_date)) {
      throw fail(422, 'year_overlap', 'The dates overlap another academic year of this branch.');
    }
    const out = this.year(id('y'), y.branch_id, y.name, y.start_date, y.end_date, 'planned', []);
    this.years.push(out);
    return out;
  }

  updateYear(yid: string, u: Partial<YearInput>): AcademicYear {
    const y = this.find(yid);
    Object.assign(y, u);
    return structuredClone(y);
  }

  activate(yid: string, closeCurrent: boolean): AcademicYear {
    const y = this.find(yid);
    const cur = this.years.find((x) => x.branch_id === y.branch_id && x.status === 'active');
    if (cur && cur.id !== yid) {
      if (!closeCurrent) {
        throw fail(409, 'active_year_exists', `“${cur.name}” is the active year.`);
      }
      cur.status = 'closed';
    }
    y.status = 'active';
    return structuredClone(y);
  }

  close(yid: string): AcademicYear {
    const y = this.find(yid);
    y.status = 'closed';
    return structuredClone(y);
  }

  setTerms(yid: string, terms: Term[]): AcademicYear {
    const y = this.find(yid);
    y.terms = terms.map((t, i) => ({ ...t, id: t.id ?? id('t'), sequence: i + 1 }));
    return structuredClone(y);
  }

  private find(yid: string): AcademicYear {
    const y = this.years.find((x) => x.id === yid)!;
    if (y.status === 'closed') {
      throw fail(422, 'year_closed', "This academic year is closed and can't be changed.");
    }
    return y;
  }

  private checkCode(code: string, except?: string): void {
    if (this.branches.some((x) => x.id !== except && x.code === code.toUpperCase())) {
      throw fail(409, 'branch_code_taken', 'Another branch already uses this code.');
    }
  }

  private year(
    yid: string,
    branch_id: string,
    name: string,
    start_date: string,
    end_date: string,
    status: AcademicYear['status'],
    terms: [string, string, string][],
  ): AcademicYear {
    return {
      id: yid,
      branch_id,
      name,
      start_date,
      end_date,
      status,
      created_at: '2026-01-10T09:00:00Z',
      terms: terms.map(([n, s, e], i) => ({
        id: `${yid}-t${i + 1}`,
        name: n,
        sequence: i + 1,
        start_date: s,
        end_date: e,
      })),
    };
  }
}
