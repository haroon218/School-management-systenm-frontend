import type { BadgeTone } from '../ui/badge/badge';

/** Approval workflows (H1, API D104): multi-step approval of leave, concessions, payroll, POs, bills, vouchers and expense claims. */

export type RequestType =
  'leave' | 'discount' | 'payroll_run' | 'purchase_order' | 'bill' | 'journal' | 'claim';
export type ApproverKind = 'role' | 'manager' | 'person';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
export type StepStatus = 'done' | 'current' | 'waiting' | 'rejected' | 'withdrawn';
export type ActVia = 'direct' | 'delegate' | 'escalation' | 'system' | '';

export const REQUEST_TYPES: Record<RequestType, string> = {
  leave: 'Staff leave',
  discount: 'Fee concession',
  payroll_run: 'Payroll run',
  purchase_order: 'Purchase order',
  bill: 'Expense bill',
  journal: 'Journal voucher',
  claim: 'Expense claim',
};
export const TYPE_ORDER = Object.keys(REQUEST_TYPES) as RequestType[];
/** Types with an amount (all but leave) and with days (leave). */
export const hasAmount = (t: RequestType) => t !== 'leave';
export const hasDays = (t: RequestType) => t === 'leave';

export const APPROVER_KINDS: { value: ApproverKind; label: string; hint: string }[] = [
  { value: 'role', label: 'A role', hint: 'Anyone with the role in the branch can approve.' },
  {
    value: 'manager',
    label: 'Reporting manager',
    hint: "The requester's manager, set on their staff record.",
  },
  { value: 'person', label: 'A named person', hint: 'One staff member.' },
];

export const APPROVAL_STATUS: Record<ApprovalStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Waiting', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

export const VIA_LABEL: Record<ActVia, string> = {
  direct: '',
  delegate: 'as delegate',
  escalation: 'after escalation',
  system: 'automatically',
  '': '',
};

export interface Conditions {
  min_amount_minor?: number | null;
  max_amount_minor?: number | null;
  min_days?: number | null;
  max_days?: number | null;
  branch_ids?: string[];
  department_ids?: string[];
}

export interface Step {
  approver: ApproverKind;
  role_id?: string | null;
  user_id?: string | null;
}

export interface Workflow {
  id: string;
  request_type: RequestType;
  name: string;
  position: number;
  is_active: boolean;
  conditions: Conditions;
  steps: (Step & { label: string })[];
  escalate_after_days: number | null;
  escalate_role_id: string | null;
  escalate_role_name: string;
  updated_at: string;
}

export interface WorkflowInput {
  request_type: RequestType;
  name: string;
  position?: number;
  is_active?: boolean;
  conditions: Conditions;
  steps: Step[];
  escalate_after_days?: number | null;
  escalate_role_id?: string | null;
}

export interface Person {
  id: string;
  name: string;
}

export interface ApprovalSetup {
  types: { type: RequestType; label: string; has_amount: boolean; has_days: boolean }[];
  roles: Person[];
  staff: Person[];
}

export interface StepView {
  index: number;
  label: string;
  approvers: Person[];
  status: StepStatus;
  acted_by: string;
  on_behalf_of: string;
  via: ActVia;
  acted_at: string | null;
  note: string;
}

export interface ApprovalRequest {
  id: string;
  request_type: RequestType;
  type_label: string;
  subject_id: string;
  title: string;
  branch_id: string | null;
  branch_name: string;
  workflow_name: string;
  amount_minor: number | null;
  days: number | null;
  requested_by: string | null;
  requester_name: string;
  link: string;
  status: ApprovalStatus;
  current_step: number;
  step_count: number;
  steps: StepView[];
  escalated: boolean;
  escalates_at: string | null;
  waiting_since: string;
  created_at: string;
  decided_at: string | null;
  can_act: boolean;
  act_via: ActVia;
  mine: boolean;
}

export interface Inbox {
  waiting: ApprovalRequest[];
  mine: ApprovalRequest[];
}

export interface Delegation {
  id: string;
  user_id: string;
  user_name: string;
  delegate_id: string;
  delegate_name: string;
  starts_on: string;
  ends_on: string;
  note: string;
  active: boolean;
}

export interface DelegationInput {
  user_id?: string;
  delegate_id: string;
  starts_on: string;
  ends_on: string;
  note?: string;
}

export interface RequestFilter {
  status?: ApprovalStatus | '';
  type?: RequestType | '';
  mine?: boolean;
}

export const APPROVAL_ERRORS: Record<string, string> = {
  not_your_step: "This is waiting for someone else's approval.",
  own_request: "You can't approve your own request.",
  approval_decided: 'Someone already decided this. Refresh to see the latest.',
  approval_unsupported: "This kind of request can't be decided here yet.",
  too_many_workflows: 'A school can keep up to 60 approval workflows.',
  delegation_overlap: 'There is already a delegation for these dates.',
  submit_first: 'An approval workflow covers this; submit it so it goes through its steps.',
};

/** Whole or half days in 0–366. */
export function isHalfDay(d: number): boolean {
  return Number.isFinite(d) && d >= 0 && d <= 366 && Number.isInteger(d * 2);
}

/** Client-side checks matching the API (references are checked there). Field → message. */
export function workflowErrors(w: WorkflowInput): Record<string, string> {
  const e: Record<string, string> = {};
  const c = w.conditions;
  if (!w.name.trim() || w.name.trim().length > 80)
    e['name'] = 'Give it a name of up to 80 characters.';
  if (!w.steps.length || w.steps.length > 5) e['steps'] = 'A workflow has 1 to 5 steps.';
  w.steps.forEach((s, i) => {
    if (s.approver === 'role' && !s.role_id) e[`steps.${i}`] = 'Pick the role.';
    if (s.approver === 'person' && !s.user_id) e[`steps.${i}`] = 'Pick the person.';
  });
  const minA = c.min_amount_minor ?? null;
  const maxA = c.max_amount_minor ?? null;
  if ((minA !== null && minA < 0) || (maxA !== null && maxA < 0))
    e['amount'] = "Amounts can't be negative.";
  else if (minA !== null && maxA !== null && minA > maxA)
    e['amount'] = 'The upper amount must be at least the lower one.';
  const minD = c.min_days ?? null;
  const maxD = c.max_days ?? null;
  if ((minD !== null && !isHalfDay(minD)) || (maxD !== null && !isHalfDay(maxD)))
    e['days'] = 'Whole or half days, up to 366.';
  else if (minD !== null && maxD !== null && minD > maxD)
    e['days'] = 'The upper number of days must be at least the lower one.';
  const esc = w.escalate_after_days ?? null;
  if (esc !== null && (!Number.isInteger(esc) || esc < 1 || esc > 60))
    e['escalate_after_days'] = 'Escalate after 1 to 60 days.';
  return e;
}

/** Plain-language summary of when a workflow applies. `money` formats minor units. */
export function conditionText(
  w: Pick<Workflow, 'conditions' | 'request_type'>,
  money: (minor: number) => string,
  names: { branches?: Record<string, string>; departments?: Record<string, string> } = {},
): string {
  const c = w.conditions ?? {};
  const parts: string[] = [];
  const range = (
    lo: number | null | undefined,
    hi: number | null | undefined,
    f: (n: number) => string,
  ) =>
    lo != null && hi != null
      ? `${f(lo)} to ${f(hi)}`
      : lo != null
        ? `${f(lo)} or more`
        : hi != null
          ? `up to ${f(hi)}`
          : '';
  const amount = range(c.min_amount_minor, c.max_amount_minor, money);
  if (amount) parts.push(amount);
  const days = range(c.min_days, c.max_days, (n) => `${n} day${n === 1 ? '' : 's'}`);
  if (days) parts.push(days);
  const list = (
    ids: string[] | undefined,
    map: Record<string, string> | undefined,
    what: string,
  ) =>
    ids?.length
      ? ids.length === 1 && map?.[ids[0]]
        ? map[ids[0]]
        : `${ids.length} ${what}${ids.length === 1 ? '' : 's'}`
      : '';
  const br = list(c.branch_ids, names.branches, 'branch');
  if (br) parts.push(br);
  const dep = list(c.department_ids, names.departments, 'department');
  if (dep) parts.push(dep);
  return parts.length ? parts.join(' · ') : 'Every request';
}

/** "Waiting 3 days" style age of a step. */
export function waitedText(since: string, now = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(since).getTime()) / 86_400_000);
  if (days <= 0) return 'Since today';
  return days === 1 ? 'Waiting 1 day' : `Waiting ${days} days`;
}

/** "Step 2 of 3" for a pending request. */
export function stepText(r: Pick<ApprovalRequest, 'current_step' | 'step_count'>): string {
  return `Step ${r.current_step + 1} of ${r.step_count}`;
}

/** Who acted on a step, for the timeline: "Sara Khan as delegate for Ali Raza". */
export function actorText(s: StepView): string {
  if (!s.acted_by) return '';
  if (s.via === 'delegate' && s.on_behalf_of) return `${s.acted_by} for ${s.on_behalf_of}`;
  const via = VIA_LABEL[s.via];
  return via ? `${s.acted_by} (${via})` : s.acted_by;
}

/** Approver names for a step: "Sara Khan, Ali Raza and 2 more". */
export function approversText(ps: Person[]): string {
  if (!ps.length) return 'No one yet';
  if (ps.length <= 2) return ps.map((p) => p.name).join(' and ');
  return `${ps[0].name}, ${ps[1].name} and ${ps.length - 2} more`;
}
