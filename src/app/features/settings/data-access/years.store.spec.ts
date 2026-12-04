import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TenantContext } from '../../../core/auth/tenant-context';
import type { AcademicYear } from './settings.models';
import { YearsStore } from './years.store';

const y = (id: string, status: AcademicYear['status'], start: string): AcademicYear => ({
  id,
  branch_id: 'b1',
  name: id,
  start_date: start,
  end_date: start.replace(/^(\d{4})/, (m) => String(+m + 1)),
  status,
  terms: [],
  created_at: '',
});

const tick = () => new Promise((r) => setTimeout(r));

describe('YearsStore', () => {
  it('loads the switcher branch, sorts newest first and mirrors activation into TenantContext', async () => {
    TestBed.configureTestingModule({
      providers: [YearsStore, provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const ctx = TestBed.inject(TenantContext);
    ctx.branches.set([{ id: 'b1', name: 'Main', code: 'MAIN', is_main: true }]);
    ctx.academicYears.set([
      { id: 'old', branch_id: 'b1', name: 'old', status: 'active' },
      { id: 'x', branch_id: 'b2', name: 'other branch', status: 'active' },
    ]);
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(YearsStore);
    TestBed.tick();

    const req = http.expectOne((r) => r.url.endsWith('/academic-years'));
    expect(req.request.params.get('branch_id')).toBe('b1');
    req.flush({ data: [y('old', 'active', '2026-04-01'), y('new', 'planned', '2027-04-01')] });
    await tick();
    expect(store.items().map((i) => i.id)).toEqual(['new', 'old']);

    const done = store.activate('new', true);
    const act = http.expectOne((r) => r.url.endsWith('/academic-years/new/activate'));
    expect(act.request.body).toEqual({ close_current: true });
    act.flush({ data: y('new', 'active', '2027-04-01') });
    await done;

    expect(store.items().map((i) => i.status)).toEqual(['active', 'closed']);
    expect(ctx.academicYears().map((i) => `${i.id}:${i.status}`)).toEqual([
      'x:active',
      'new:active',
      'old:closed',
    ]);
    expect(ctx.academicYear()?.id).toBe('new');
    http.verify();
  });
});
