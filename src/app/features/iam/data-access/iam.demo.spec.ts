import { HttpErrorResponse } from '@angular/common/http';
import { IamDemoBackend } from './iam.demo';

describe('IamDemoBackend', () => {
  it('invites, assigns roles and keeps member counts and the audit log in step', () => {
    const d = new IamDemoBackend();
    const teacher = d.roles.find((r) => r.name === 'Teacher')!;
    const before = teacher.member_count;
    const m = d.invite({
      full_name: 'New Person',
      email: 'New@X.test',
      user_type: 'staff',
      roles: [{ role_id: teacher.id, branch_id: 'b-main' }],
    });
    expect(m.status).toBe('invited');
    expect(m.email).toBe('new@x.test');
    expect(m.roles[0].branch_name).toBe('Main Campus');
    expect(teacher.member_count).toBe(before + 1);
    expect(d.audit[0].action).toBe('iam.user.invite');
    expect(() =>
      d.invite({ full_name: 'Dup', email: 'new@x.test', user_type: 'staff', roles: [] }),
    ).toThrow(HttpErrorResponse);
  });

  it('protects the owner role and roles in use', () => {
    const d = new IamDemoBackend();
    const owner = d.roles.find((r) => r.locked)!;
    expect(() =>
      d.updateRole(owner.id, { name: 'X', description: null, permissions: [] }),
    ).toThrow();
    const custom = d.roles.find((r) => !r.is_system)!;
    expect(() => d.deleteRole(custom.id)).toThrow(); // still assigned
    const r = d.createRole({ name: 'Librarian', description: null, permissions: [] });
    d.deleteRole(r.id);
    expect(d.roles.some((x) => x.id === r.id)).toBe(false);
  });

  it('filters members and audit entries', () => {
    const d = new IamDemoBackend();
    expect(d.listMembers({ status: 'invited' }).every((m) => m.status === 'invited')).toBe(true);
    expect(d.listMembers({ q: 'ayesha' }).length).toBe(1);
    expect(d.listAudit({ entity_type: 'role' }).every((e) => e.entity_type === 'role')).toBe(true);
  });
});
