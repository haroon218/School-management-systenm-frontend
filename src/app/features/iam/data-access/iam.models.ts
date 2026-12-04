/** Mirrors backend `iam` admin DTOs (internal/modules/iam/admin_dto.go). */

export type MemberStatus = 'invited' | 'active' | 'suspended';
export type MemberType = 'owner' | 'staff' | 'guardian' | 'student';
export type InvitableType = Exclude<MemberType, 'owner'>;

export interface MemberRole {
  role_id: string;
  name: string;
  code: string;
  /** null = all branches */
  branch_id: string | null;
  branch_name: string | null;
}

export interface Member {
  /** Membership id (used in /users/{id}). */
  id: string;
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  user_type: MemberType;
  status: MemberStatus;
  joined_at: string | null;
  last_login_at: string | null;
  created_at: string;
  roles: MemberRole[];
}

export interface Assignment {
  role_id: string;
  branch_id: string | null;
}

export interface InviteRequest {
  full_name: string;
  email: string;
  phone?: string;
  user_type: InvitableType;
  roles: Assignment[];
}

export interface Role {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_system: boolean;
  /** Permissions can't be edited (Owner). */
  locked: boolean;
  member_count: number;
  permissions: string[];
}

export interface RoleInput {
  name: string;
  description: string | null;
  permissions: string[];
}

export interface PermissionInfo {
  code: string;
  description: string;
}

export interface PermissionGroup {
  module: string;
  permissions: PermissionInfo[];
}

export interface AuditEntry {
  id: string;
  created_at: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  branch_id: string | null;
  ip: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  request_id: string | null;
}

export interface UserFilters {
  q?: string;
  status?: MemberStatus | '';
  user_type?: MemberType | '';
  role_id?: string;
}

export interface AuditFilters {
  entity_type?: string;
  entity_id?: string;
  actor_id?: string;
  action?: string;
  from?: string;
  to?: string;
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  invited: 'Invited',
  active: 'Active',
  suspended: 'Suspended',
};

export const TYPE_LABEL: Record<MemberType, string> = {
  owner: 'Owner',
  staff: 'Staff',
  guardian: 'Parent',
  student: 'Student',
};

/** Entity types written by the audit log (backend `audit.Write`). */
export const AUDIT_ENTITY_TYPES = [
  'membership',
  'role',
  'tenant',
  'branch',
  'academic_year',
  'setting',
  'calendar_event',
  'number_sequence',
  'employee',
  'student',
  'guardian',
  'fee_structure',
  'invoice',
  'payment',
  'file',
] as const;

/** "iam.user.roles_change" → "User roles change"; "school.academic_year.close" → "Academic year close". */
export function actionLabel(action: string): string {
  const parts = action.split('.');
  const words = parts.slice(1).join(' ').replace(/_/g, ' ').trim() || action;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "academic_year" → "Academic year". */
export function humanize(s: string): string {
  const t = s.replace(/[_.]/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export interface DiffRow {
  key: string;
  before: unknown;
  after: unknown;
  changed: boolean;
}

/** Field-by-field comparison of an audit entry's before/after snapshots (changed fields first). */
export function auditDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): DiffRow[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const rows = [...keys].map((key) => {
    const b = before?.[key];
    const a = after?.[key];
    return { key, before: b, after: a, changed: JSON.stringify(b) !== JSON.stringify(a) };
  });
  return rows.sort((x, y) => Number(y.changed) - Number(x.changed) || x.key.localeCompare(y.key));
}

/** Module key of a permission code ("fees.invoice.view" → "fees"). */
export const moduleOf = (code: string) => code.split('.')[0];
