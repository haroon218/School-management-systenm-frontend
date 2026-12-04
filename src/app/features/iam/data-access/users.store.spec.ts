import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Member } from './iam.models';
import { UsersStore } from './users.store';

const member = (id: string, status: Member['status'] = 'active'): Member => ({
  id,
  user_id: 'u' + id,
  full_name: 'Person ' + id,
  email: id + '@x.test',
  phone: null,
  user_type: 'staff',
  status,
  joined_at: null,
  last_login_at: null,
  created_at: '2026-01-01T00:00:00Z',
  roles: [],
});

const flushMicrotasks = () => new Promise((r) => setTimeout(r));

describe('UsersStore', () => {
  let http: HttpTestingController;
  let store: InstanceType<typeof UsersStore>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [UsersStore, provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(UsersStore);
  });

  afterEach(() => http.verify());

  async function initial(): Promise<void> {
    http.expectOne((r) => r.url.endsWith('/roles')).flush({ data: [] });
    http
      .expectOne((r) => r.url.endsWith('/users'))
      .flush({ data: [member('1')], meta: { has_more: true, next_cursor: 'c2' } });
    await flushMicrotasks();
  }

  it('loads, filters and pages with a cursor stack', async () => {
    await initial();
    expect(store.items().length).toBe(1);
    expect(store.hasMore()).toBe(true);

    store.next();
    const p2 = http.expectOne((r) => r.url.endsWith('/users'));
    expect(p2.request.params.get('cursor')).toBe('c2');
    p2.flush({ data: [member('2')], meta: { has_more: false } });
    await flushMicrotasks();
    expect(store.cursorStack()).toEqual([undefined]);

    store.setFilters({ status: 'invited', q: 'ali' });
    const f = http.expectOne((r) => r.url.endsWith('/users'));
    expect(f.request.params.get('status')).toBe('invited');
    expect(f.request.params.get('q')).toBe('ali');
    expect(f.request.params.has('cursor')).toBe(false);
    expect(f.request.params.has('user_type')).toBe(false);
    f.flush({ data: [], meta: { has_more: false } });
    await flushMicrotasks();
    expect(store.cursorStack()).toEqual([]);
  });

  it('shows an error state when the list fails', async () => {
    http.expectOne((r) => r.url.endsWith('/roles')).flush({ data: [] });
    http
      .expectOne((r) => r.url.endsWith('/users'))
      .flush(
        { code: 'boom', detail: 'Database unavailable', status: 503, title: 'x', type: '' },
        { status: 503, statusText: 'Unavailable' },
      );
    await flushMicrotasks();
    expect(store.error()).toBe('Database unavailable');
    expect(store.loading()).toBe(false);
  });

  it('replaces a member after a status change and drops a cancelled invite', async () => {
    await initial();
    const done = store.setStatus('1', 'suspended');
    const req = http.expectOne((r) => r.url.endsWith('/users/1/status'));
    expect(req.request.body).toEqual({ status: 'suspended' });
    req.flush({ data: member('1', 'suspended') });
    await done;
    expect(store.items()[0].status).toBe('suspended');

    const c = store.cancelInvite('1');
    http.expectOne((r) => r.url.endsWith('/users/1/invite') && r.method === 'DELETE').flush(null);
    await c;
    expect(store.items()).toEqual([]);
  });
});
