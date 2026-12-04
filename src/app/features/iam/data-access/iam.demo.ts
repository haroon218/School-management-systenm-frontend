import { HttpErrorResponse } from '@angular/common/http';
import type {
  Assignment,
  AuditEntry,
  AuditFilters,
  InviteRequest,
  Member,
  MemberStatus,
  PermissionGroup,
  Role,
  RoleInput,
  UserFilters,
} from './iam.models';

/**
 * In-memory stand-in for the IAM API in demo mode (environment.demoMode). Mutations persist for the session.
 * Delete when demo mode is retired.
 */
const BRANCHES: Record<string, string> = { 'b-main': 'Main Campus', 'b-north': 'North Campus' };

export const DEMO_PERMISSIONS: PermissionGroup[] = [
  {
    module: 'iam',
    permissions: [
      { code: 'iam.user.view', description: 'View users' },
      { code: 'iam.user.create', description: 'Invite users' },
      { code: 'iam.user.update', description: 'Update / suspend users' },
      { code: 'iam.role.view', description: 'View roles' },
      { code: 'iam.role.manage', description: 'Create/edit roles and assign them' },
      { code: 'iam.audit.view', description: 'View audit log' },
    ],
  },
  {
    module: 'school',
    permissions: [
      { code: 'school.profile.update', description: 'Edit school profile' },
      { code: 'school.branch.view', description: 'View branches' },
      { code: 'school.branch.manage', description: 'Create/edit branches' },
      { code: 'school.academic_year.view', description: 'View academic years & terms' },
      { code: 'school.academic_year.manage', description: 'Create/activate/close academic years' },
      { code: 'school.calendar.manage', description: 'Manage holidays & calendar' },
      { code: 'school.settings.manage', description: 'Manage settings & sequences' },
    ],
  },
  {
    module: 'academics',
    permissions: [
      { code: 'academics.structure.view', description: 'View classes, sections, subjects' },
      { code: 'academics.structure.manage', description: 'Manage classes, sections, subjects' },
      { code: 'academics.assignment.manage', description: 'Assign teachers to sections/subjects' },
    ],
  },
  {
    module: 'students',
    permissions: [
      { code: 'students.student.view', description: 'View students' },
      { code: 'students.student.create', description: 'Add students' },
      { code: 'students.student.update', description: 'Edit students' },
      { code: 'students.student.delete', description: 'Archive students' },
      { code: 'students.guardian.manage', description: 'Manage guardians & relationships' },
    ],
  },
  {
    module: 'hr',
    permissions: [
      { code: 'hr.employee.view', description: 'View employees' },
      { code: 'hr.employee.manage', description: 'Create/edit employees' },
    ],
  },
  {
    module: 'fees',
    permissions: [
      { code: 'fees.setup.view', description: 'View fee heads, structures, discounts' },
      { code: 'fees.setup.manage', description: 'Manage fee heads, structures, discount types' },
      { code: 'fees.invoice.view', description: 'View invoices & ledgers' },
      { code: 'fees.invoice.create', description: 'Generate invoices' },
      { code: 'fees.payment.create', description: 'Collect payments' },
      { code: 'fees.payment.reverse', description: 'Reverse payments / approve refunds' },
    ],
  },
  {
    module: 'reports',
    permissions: [{ code: 'reports.dashboard.view', description: 'View admin dashboards' }],
  },
];

const ALL = DEMO_PERMISSIONS.flatMap((g) => g.permissions.map((p) => p.code));

const role = (
  id: string,
  name: string,
  permissions: string[],
  extra: Partial<Role> = {},
): Role => ({
  id,
  name,
  code: name.toLowerCase().replace(/\W+/g, '_'),
  description: null,
  is_system: true,
  locked: false,
  member_count: 0,
  permissions,
  ...extra,
});

const fail = (status: number, code: string, detail: string) =>
  new HttpErrorResponse({ status, error: { type: '', title: detail, status, code, detail } });

let seq = 100;
const id = (p: string) => `${p}-${++seq}`;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

export class IamDemoBackend {
  roles: Role[] = [
    role('r-owner', 'Owner', ALL, {
      locked: true,
      description: 'Full access to everything.',
    }),
    role(
      'r-principal',
      'Principal',
      ALL.filter((p) => !p.startsWith('fees.payment')),
      {
        description: 'Runs the school day to day.',
      },
    ),
    role(
      'r-accountant',
      'Accountant',
      ALL.filter((p) => p.startsWith('fees.') || p === 'reports.dashboard.view'),
      { description: 'Fees, payments and financial reports.' },
    ),
    role('r-teacher', 'Teacher', ['students.student.view', 'academics.structure.view'], {
      description: 'Their own classes and subjects.',
    }),
    role('r-parent', 'Parent', [], { description: 'Parent portal access.' }),
    role('r-admission', 'Admission Officer', ['students.student.view', 'students.student.create'], {
      is_system: false,
      description: 'Handles enquiries and admissions.',
    }),
  ];

  members: Member[] = [
    this.member('Sana Malik', 'principal@demo.school', 'owner', 'active', [['r-owner', null]], 0),
    this.member(
      'Imran Qureshi',
      'imran@demo.school',
      'staff',
      'active',
      [['r-principal', 'b-north']],
      1,
    ),
    this.member(
      'Ayesha Khan',
      'ayesha@demo.school',
      'staff',
      'active',
      [['r-accountant', null]],
      0,
    ),
    this.member(
      'Bilal Ahmed',
      'bilal@demo.school',
      'staff',
      'active',
      [['r-teacher', 'b-main']],
      3,
    ),
    this.member(
      'Fatima Noor',
      'fatima@demo.school',
      'staff',
      'active',
      [
        ['r-teacher', 'b-main'],
        ['r-admission', 'b-main'],
      ],
      2,
    ),
    this.member(
      'Usman Tariq',
      'usman@demo.school',
      'staff',
      'suspended',
      [['r-teacher', 'b-north']],
      40,
    ),
    this.member('Hina Raza', 'hina.raza@gmail.com', 'guardian', 'active', [['r-parent', null]], 5),
    this.member(
      'Kamran Javed',
      'kamran@demo.school',
      'staff',
      'invited',
      [['r-accountant', 'b-north']],
      null,
    ),
    this.member(
      'Zara Siddiqui',
      'zara@demo.school',
      'staff',
      'invited',
      [['r-teacher', 'b-main']],
      null,
    ),
  ];

  audit: AuditEntry[] = [
    this.entry(
      0.02,
      'iam.user.invite',
      'membership',
      { full_name: 'Zara Siddiqui', email: 'zara@demo.school', roles: ['Teacher'] },
      null,
    ),
    this.entry(
      0.3,
      'iam.role.update',
      'role',
      {
        name: 'Admission Officer',
        permissions: ['students.student.view', 'students.student.create'],
      },
      { name: 'Admission Officer', permissions: ['students.student.view'] },
    ),
    this.entry(
      1.1,
      'iam.user.status',
      'membership',
      { status: 'suspended' },
      { status: 'active' },
      'Imran Qureshi',
    ),
    this.entry(
      2,
      'school.settings.update',
      'setting',
      { key: 'fees.late_fee_policy', value: { kind: 'flat', amount_minor: 50000, grace_days: 7 } },
      { key: 'fees.late_fee_policy', value: null },
    ),
    this.entry(
      3.4,
      'school.academic_year.activate',
      'academic_year',
      { name: '2026–27', status: 'active' },
      { name: '2026–27', status: 'planned' },
    ),
    this.entry(4, 'school.branch.create', 'branch', { name: 'North Campus', code: 'NORTH' }, null),
    this.entry(
      6,
      'school.profile.update',
      'tenant',
      { name: 'Greenfield Grammar School', phone: '+924235550100' },
      { name: 'Greenfield School', phone: null },
    ),
    this.entry(
      9,
      'platform.tenant.signup',
      'tenant',
      { name: 'Greenfield School', slug: 'greenfield' },
      null,
    ),
  ];

  constructor() {
    this.recount();
  }

  listMembers(f: UserFilters): Member[] {
    const q = f.q?.trim().toLowerCase();
    return this.members.filter(
      (m) =>
        (!q || m.full_name.toLowerCase().includes(q) || (m.email ?? '').includes(q)) &&
        (!f.status || m.status === f.status) &&
        (!f.user_type || m.user_type === f.user_type) &&
        (!f.role_id || m.roles.some((r) => r.role_id === f.role_id)),
    );
  }

  invite(req: InviteRequest): Member {
    if (this.members.some((m) => m.email === req.email.toLowerCase())) {
      throw fail(409, 'already_member', 'This person is already a member of your school.');
    }
    const m = this.member(
      req.full_name,
      req.email.toLowerCase(),
      req.user_type,
      'invited',
      [],
      null,
    );
    m.phone = req.phone ?? null;
    m.roles = this.toRoles(req.roles);
    this.members.unshift(m);
    this.recount();
    this.log('iam.user.invite', 'membership', { full_name: m.full_name, email: m.email }, null);
    return m;
  }

  setRoles(memberId: string, roles: Assignment[]): Member {
    const m = this.find(memberId);
    const before = m.roles.map((r) => r.name);
    m.roles = this.toRoles(roles);
    this.recount();
    this.log(
      'iam.user.roles_change',
      'membership',
      { roles: m.roles.map((r) => r.name) },
      { roles: before },
    );
    return { ...m };
  }

  setStatus(memberId: string, status: MemberStatus): Member {
    const m = this.find(memberId);
    if (m.user_type === 'owner')
      throw fail(422, 'cannot_change_self', "You can't change your own status.");
    this.log('iam.user.status', 'membership', { status }, { status: m.status });
    m.status = status;
    return { ...m };
  }

  cancelInvite(memberId: string): void {
    this.members = this.members.filter((m) => m.id !== memberId);
    this.recount();
  }

  createRole(input: RoleInput): Role {
    if (this.roles.some((r) => r.name.toLowerCase() === input.name.trim().toLowerCase())) {
      throw fail(409, 'role_exists', 'A role with this name already exists.');
    }
    const r = role(id('r'), input.name.trim(), input.permissions, {
      is_system: false,
      description: input.description,
    });
    this.roles.push(r);
    this.log('iam.role.create', 'role', { name: r.name, permissions: r.permissions }, null);
    return r;
  }

  updateRole(roleId: string, input: RoleInput): Role {
    const r = this.roles.find((x) => x.id === roleId)!;
    if (r.locked)
      throw fail(
        422,
        'owner_role_locked',
        "The Owner role always has full access and can't be edited.",
      );
    this.log(
      'iam.role.update',
      'role',
      { name: input.name, permissions: input.permissions },
      { name: r.name, permissions: r.permissions },
    );
    Object.assign(r, {
      name: input.name.trim(),
      description: input.description,
      permissions: input.permissions,
    });
    return { ...r };
  }

  deleteRole(roleId: string): void {
    const r = this.roles.find((x) => x.id === roleId)!;
    if (r.is_system) throw fail(422, 'system_role', "Built-in roles can't be deleted.");
    if (r.member_count > 0)
      throw fail(409, 'role_in_use', 'Remove this role from all users before deleting it.');
    this.roles = this.roles.filter((x) => x.id !== roleId);
    this.log('iam.role.delete', 'role', null, { name: r.name });
  }

  listAudit(f: AuditFilters): AuditEntry[] {
    const from = f.from ? new Date(f.from).getTime() : -Infinity;
    const to = f.to ? new Date(f.to).getTime() + 86_400_000 : Infinity;
    return this.audit.filter((e) => {
      const t = new Date(e.created_at).getTime();
      return (!f.entity_type || e.entity_type === f.entity_type) && t >= from && t < to;
    });
  }

  private find(memberId: string): Member {
    return this.members.find((m) => m.id === memberId)!;
  }

  private toRoles(as: Assignment[]) {
    return as.map((a) => {
      const r = this.roles.find((x) => x.id === a.role_id)!;
      return {
        role_id: r.id,
        name: r.name,
        code: r.code,
        branch_id: a.branch_id,
        branch_name: a.branch_id ? (BRANCHES[a.branch_id] ?? null) : null,
      };
    });
  }

  private recount(): void {
    for (const r of this.roles) {
      r.member_count = this.members.filter((m) => m.roles.some((x) => x.role_id === r.id)).length;
    }
  }

  private member(
    full_name: string,
    email: string,
    user_type: Member['user_type'],
    status: MemberStatus,
    roles: [string, string | null][],
    lastLoginDaysAgo: number | null,
  ): Member {
    const m: Member = {
      id: id('m'),
      user_id: id('u'),
      full_name,
      email,
      phone: null,
      user_type,
      status,
      joined_at: status === 'invited' ? null : daysAgo(120),
      last_login_at: lastLoginDaysAgo === null ? null : daysAgo(lastLoginDaysAgo + 0.1),
      created_at: daysAgo(status === 'invited' ? 2 : 130),
      roles: [],
    };
    if (this.roles)
      m.roles = this.toRoles(roles.map(([role_id, branch_id]) => ({ role_id, branch_id })));
    return m;
  }

  private entry(
    days: number,
    action: string,
    entity_type: string,
    after: Record<string, unknown> | null,
    before: Record<string, unknown> | null,
    actor = 'Sana Malik',
  ): AuditEntry {
    return {
      id: id('a'),
      created_at: daysAgo(days),
      actor_id: 'demo-user',
      actor_name: actor,
      action,
      entity_type,
      entity_id: id('e'),
      branch_id: null,
      ip: '203.0.113.24',
      before,
      after,
      request_id: id('req'),
    };
  }

  private log(
    action: string,
    entity_type: string,
    after: Record<string, unknown> | null,
    before: Record<string, unknown> | null,
  ): void {
    this.audit.unshift(this.entry(0, action, entity_type, after, before));
  }
}
