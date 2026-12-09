import { HttpErrorResponse } from '@angular/common/http';
import { addDays, todayIso } from '../ui/date-picker/date-utils';
import {
  REQUEST_TYPES,
  workflowErrors,
  type ApprovalRequest,
  type ApprovalSetup,
  type Delegation,
  type DelegationInput,
  type Inbox,
  type Person,
  type RequestFilter,
  type RequestType,
  type Step,
  type StepView,
  type Workflow,
  type WorkflowInput,
} from './approvals.models';

const fail = (status: number, code: string, detail: string, field?: string) =>
  new HttpErrorResponse({
    status,
    error: {
      type: '',
      title: detail,
      status,
      code,
      detail,
      errors: field ? [{ field, code, message: detail }] : undefined,
    },
  });

const ROLES: Person[] = [
  { id: 'r-owner', name: 'Owner' },
  { id: 'r-principal', name: 'Principal' },
  { id: 'r-accountant', name: 'Accountant' },
  { id: 'r-hr', name: 'HR Manager' },
  { id: 'r-teacher', name: 'Teacher' },
];
/** The demo user (Sana Malik) is the principal. */
const ME = 'u-sana';
const STAFF: (Person & { role: string })[] = [
  { id: 'u-sana', name: 'Sana Malik', role: 'r-principal' },
  { id: 'u-bilal', name: 'Bilal Ahmed', role: 'r-owner' },
  { id: 'u-nadia', name: 'Nadia Hussain', role: 'r-accountant' },
  { id: 'u-kashif', name: 'Kashif Iqbal', role: 'r-hr' },
  { id: 'u-ayesha', name: 'Ayesha Khan', role: 'r-teacher' },
  { id: 'u-hamza', name: 'Hamza Raza', role: 'r-teacher' },
  { id: 'u-mariam', name: 'Mariam Siddiqui', role: 'r-teacher' },
];
/** Reporting lines: teachers report to the principal. */
const MANAGER: Record<string, string> = {
  'u-ayesha': ME,
  'u-hamza': ME,
  'u-mariam': ME,
  'u-nadia': ME,
};

const name = (id: string | null | undefined) => STAFF.find((s) => s.id === id)?.name ?? '';
const roleName = (id: string | null | undefined) => ROLES.find((r) => r.id === id)?.name ?? '';
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
let seq = 100;
const nid = (p: string) => `${p}-${++seq}`;

interface Stored {
  id: string;
  request_type: RequestType;
  subject_id: string;
  title: string;
  workflow_name: string;
  amount_minor: number | null;
  days: number | null;
  requested_by: string;
  link: string;
  steps: Step[];
  actions: {
    step: number;
    action: 'approve' | 'reject' | 'withdraw';
    by: string;
    behalf?: string;
    via: StepView['via'];
    at: string;
    note: string;
  }[];
  current_step: number;
  status: ApprovalRequest['status'];
  step_started_at: string;
  escalate_after_days: number | null;
  created_at: string;
  decided_at: string | null;
}

/** In-memory approval workflows for the demo workspace. */
export class ApprovalsDemo {
  private workflows: Workflow[] = [
    this.wf(
      'wf-1',
      'leave',
      'Staff leave',
      0,
      {},
      [{ approver: 'manager' }, { approver: 'role', role_id: 'r-hr' }],
      2,
    ),
    this.wf(
      'wf-2',
      'bill',
      'Bills over Rs 50,000',
      0,
      { min_amount_minor: 5_000_000 },
      [
        { approver: 'role', role_id: 'r-principal' },
        { approver: 'role', role_id: 'r-owner' },
      ],
      3,
    ),
    this.wf(
      'wf-3',
      'purchase_order',
      'Purchase orders',
      0,
      {},
      [{ approver: 'role', role_id: 'r-principal' }],
      null,
    ),
    this.wf(
      'wf-4',
      'discount',
      'Concessions over Rs 10,000',
      0,
      { min_amount_minor: 1_000_000 },
      [
        { approver: 'role', role_id: 'r-accountant' },
        { approver: 'role', role_id: 'r-principal' },
      ],
      null,
    ),
  ];

  private requests: Stored[] = [
    this.req(
      'ar-1',
      'leave',
      'lr-1',
      'Casual leave · Ayesha Khan · 2 days',
      'Staff leave',
      null,
      2,
      'u-ayesha',
      '/leave/requests',
      [{ approver: 'manager' }, { approver: 'role', role_id: 'r-hr' }],
      0,
      3,
      2,
    ),
    this.req(
      'ar-2',
      'bill',
      'bill-7',
      'Bill BIL-00042 · City Furniture',
      'Bills over Rs 50,000',
      18_500_000,
      null,
      'u-nadia',
      '/accounts/bills',
      [
        { approver: 'role', role_id: 'r-principal' },
        { approver: 'role', role_id: 'r-owner' },
      ],
      0,
      1,
      3,
    ),
    this.req(
      'ar-3',
      'purchase_order',
      'po-3',
      'PO PO-00017 · Stationery House',
      'Purchase orders',
      4_250_000,
      null,
      'u-nadia',
      '/inventory/purchase-orders',
      [{ approver: 'role', role_id: 'r-principal' }],
      0,
      0,
      null,
    ),
    this.req(
      'ar-4',
      'discount',
      'sd-2',
      'Hardship · Ali Raza',
      'Concessions over Rs 10,000',
      1_500_000,
      null,
      ME,
      '/fees/discounts',
      [
        { approver: 'role', role_id: 'r-accountant' },
        { approver: 'role', role_id: 'r-principal' },
      ],
      0,
      1,
      null,
    ),
  ];

  private delegations: Delegation[] = [];

  constructor() {
    // A decided request for history.
    const done = this.req(
      'ar-5',
      'leave',
      'lr-0',
      'Sick leave · Hamza Raza · 1 day',
      'Staff leave',
      null,
      1,
      'u-hamza',
      '/leave/requests',
      [{ approver: 'manager' }, { approver: 'role', role_id: 'r-hr' }],
      1,
      6,
      2,
    );
    done.actions = [
      { step: 0, action: 'approve', by: ME, via: 'direct', at: daysAgo(6), note: '' },
      {
        step: 1,
        action: 'approve',
        by: 'u-kashif',
        via: 'direct',
        at: daysAgo(5),
        note: 'Get well soon',
      },
    ];
    done.status = 'approved';
    done.decided_at = daysAgo(5);
    this.requests.push(done);
  }

  private wf(
    id: string,
    t: RequestType,
    n: string,
    position: number,
    conditions: Workflow['conditions'],
    steps: Step[],
    esc: number | null,
  ): Workflow {
    return {
      id,
      request_type: t,
      name: n,
      position,
      is_active: true,
      conditions,
      steps: steps.map((s) => ({ ...s, label: this.label(s) })),
      escalate_after_days: esc,
      escalate_role_id: null,
      escalate_role_name: esc ? 'Owner' : '',
      updated_at: daysAgo(20),
    };
  }

  private req(
    id: string,
    t: RequestType,
    subject: string,
    title: string,
    wfName: string,
    amount: number | null,
    days: number | null,
    by: string,
    link: string,
    steps: Step[],
    current: number,
    age: number,
    esc: number | null,
  ): Stored {
    return {
      id,
      request_type: t,
      subject_id: subject,
      title,
      workflow_name: wfName,
      amount_minor: amount,
      days,
      requested_by: by,
      link,
      steps,
      actions: current
        ? [{ step: 0, action: 'approve', by: 'u-nadia', via: 'direct', at: daysAgo(age), note: '' }]
        : [],
      current_step: current,
      status: 'pending',
      step_started_at: daysAgo(age),
      escalate_after_days: esc,
      created_at: daysAgo(age + 1),
      decided_at: null,
    };
  }

  private label(s: Step): string {
    if (s.approver === 'manager') return 'Reporting manager';
    if (s.approver === 'role') return roleName(s.role_id) || 'A role that no longer exists';
    return name(s.user_id) || 'A person who has left';
  }

  private approvers(r: Stored, s: Step): Person[] {
    let ids: string[] = [];
    if (s.approver === 'role') ids = STAFF.filter((x) => x.role === s.role_id).map((x) => x.id);
    else if (s.approver === 'manager')
      ids = MANAGER[r.requested_by] ? [MANAGER[r.requested_by]] : [];
    else if (s.user_id) ids = [s.user_id];
    ids = ids.filter((i) => i !== r.requested_by);
    if (!ids.length)
      ids = STAFF.filter((x) => x.role === 'r-owner' && x.id !== r.requested_by).map((x) => x.id);
    return ids.map((id) => ({ id, name: name(id) }));
  }

  private canAct(r: Stored): ApprovalRequest['act_via'] {
    if (r.status !== 'pending' || r.requested_by === ME) return '';
    const who = this.approvers(r, r.steps[r.current_step]);
    if (who.some((p) => p.id === ME)) return 'direct';
    const today = todayIso();
    const d = this.delegations.find(
      (x) =>
        x.delegate_id === ME &&
        x.starts_on <= today &&
        x.ends_on >= today &&
        who.some((p) => p.id === x.user_id),
    );
    return d ? 'delegate' : '';
  }

  private view(r: Stored): ApprovalRequest {
    const via = this.canAct(r);
    const escAt = r.escalate_after_days
      ? new Date(
          new Date(r.step_started_at).getTime() + r.escalate_after_days * 86_400_000,
        ).toISOString()
      : null;
    return {
      id: r.id,
      request_type: r.request_type,
      type_label: REQUEST_TYPES[r.request_type],
      subject_id: r.subject_id,
      title: r.title,
      branch_id: 'b-main',
      branch_name: 'Main Campus',
      workflow_name: r.workflow_name,
      amount_minor: r.amount_minor,
      days: r.days,
      requested_by: r.requested_by,
      requester_name: name(r.requested_by),
      link: r.link,
      status: r.status,
      current_step: r.current_step,
      step_count: r.steps.length,
      steps: r.steps.map((s, i) => {
        const a = r.actions.find((x) => x.step === i);
        const status: StepView['status'] = a
          ? a.action === 'approve'
            ? 'done'
            : a.action === 'reject'
              ? 'rejected'
              : 'withdrawn'
          : r.status === 'pending' && i === r.current_step
            ? 'current'
            : 'waiting';
        return {
          index: i,
          label: this.label(s),
          approvers: r.status === 'pending' && !a ? this.approvers(r, s) : [],
          status,
          acted_by: a ? name(a.by) : '',
          on_behalf_of: a?.behalf ? name(a.behalf) : '',
          via: a?.via ?? '',
          acted_at: a?.at ?? null,
          note: a?.note ?? '',
        };
      }),
      escalated: r.status === 'pending' && !!escAt && escAt <= new Date().toISOString(),
      escalates_at: r.status === 'pending' ? escAt : null,
      waiting_since: r.step_started_at,
      created_at: r.created_at,
      decided_at: r.decided_at,
      can_act: !!via,
      act_via: via,
      mine: r.requested_by === ME,
    };
  }

  setup(): ApprovalSetup {
    return {
      types: (Object.keys(REQUEST_TYPES) as RequestType[]).map((type) => ({
        type,
        label: REQUEST_TYPES[type],
        has_amount: type !== 'leave',
        has_days: type === 'leave',
      })),
      roles: ROLES,
      staff: STAFF.map(({ id, name: n }) => ({ id, name: n })),
    };
  }

  listWorkflows(): Workflow[] {
    return [...this.workflows].sort(
      (a, b) =>
        a.request_type.localeCompare(b.request_type) ||
        a.position - b.position ||
        a.name.localeCompare(b.name),
    );
  }

  saveWorkflow(id: string | null, input: WorkflowInput): Workflow {
    const errs = workflowErrors(input);
    const first = Object.entries(errs)[0];
    if (first) throw fail(422, 'validation_failed', first[1], first[0]);
    if (!id && this.workflows.length >= 60)
      throw fail(409, 'too_many_workflows', 'A school can keep up to 60 approval workflows.');
    const cur = id ? this.workflows.find((w) => w.id === id) : undefined;
    if (id && !cur) throw fail(404, 'not_found', 'Approval workflow not found.');
    const steps = input.steps.map((s) => ({
      approver: s.approver,
      role_id: s.approver === 'role' ? s.role_id : undefined,
      user_id: s.approver === 'person' ? s.user_id : undefined,
    }));
    const w = this.wf(
      id ?? nid('wf'),
      input.request_type,
      input.name.trim(),
      input.position ?? cur?.position ?? 0,
      input.conditions ?? {},
      steps,
      input.escalate_after_days ?? null,
    );
    w.is_active = input.is_active ?? true;
    w.escalate_role_id = input.escalate_after_days ? (input.escalate_role_id ?? null) : null;
    w.escalate_role_name = w.escalate_after_days ? roleName(w.escalate_role_id) || 'Owner' : '';
    w.updated_at = new Date().toISOString();
    this.workflows = cur
      ? this.workflows.map((x) => (x.id === id ? w : x))
      : [...this.workflows, w];
    return w;
  }

  deleteWorkflow(id: string): void {
    this.workflows = this.workflows.filter((w) => w.id !== id);
  }

  inbox(): Inbox {
    const pending = this.requests.filter((r) => r.status === 'pending').map((r) => this.view(r));
    return { waiting: pending.filter((r) => r.can_act), mine: pending.filter((r) => r.mine) };
  }

  list(f: RequestFilter): ApprovalRequest[] {
    return this.requests
      .filter(
        (r) =>
          (!f.status || r.status === f.status) &&
          (!f.type || r.request_type === f.type) &&
          (!f.mine || r.requested_by === ME),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => this.view(r));
  }

  get(id: string): ApprovalRequest {
    const r = this.requests.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Approval request not found.');
    return this.view(r);
  }

  subject(type: RequestType, id: string): { request: ApprovalRequest | null } {
    const r = this.requests.filter((x) => x.request_type === type && x.subject_id === id).at(-1);
    return { request: r ? this.view(r) : null };
  }

  act(id: string, approve: boolean, note: string): ApprovalRequest {
    const r = this.requests.find((x) => x.id === id);
    if (!r) throw fail(404, 'not_found', 'Approval request not found.');
    if (r.status !== 'pending')
      throw fail(409, 'approval_decided', 'This approval is already decided.');
    if (!approve && !note.trim()) throw fail(422, 'required', 'Say why it is rejected.', 'note');
    if (r.requested_by === ME)
      throw fail(403, 'own_request', "You can't approve your own request.");
    const via = this.canAct(r);
    if (!via) throw fail(403, 'not_your_step', "This is waiting for someone else's approval.");
    const now = new Date().toISOString();
    const behalf =
      via === 'delegate' ? this.delegations.find((d) => d.delegate_id === ME)?.user_id : undefined;
    r.actions.push({
      step: r.current_step,
      action: approve ? 'approve' : 'reject',
      by: ME,
      behalf,
      via,
      at: now,
      note: note.trim(),
    });
    if (!approve || r.current_step + 1 >= r.steps.length) {
      r.status = approve ? 'approved' : 'rejected';
      r.decided_at = now;
    } else {
      r.current_step++;
      r.step_started_at = now;
    }
    return this.view(r);
  }

  listDelegations(): Delegation[] {
    const today = todayIso();
    return this.delegations
      .filter((d) => d.ends_on >= today && (d.user_id === ME || d.delegate_id === ME))
      .map((d) => ({ ...d, active: d.starts_on <= today }));
  }

  addDelegation(input: DelegationInput): Delegation {
    const who = input.user_id ?? ME;
    if (!input.delegate_id)
      throw fail(422, 'required', 'Pick who approves while you are away.', 'delegate_id');
    if (input.delegate_id === who)
      throw fail(422, 'different', 'Pick someone else to approve while away.', 'delegate_id');
    if (!input.starts_on) throw fail(422, 'date', 'Pick the first day.', 'starts_on');
    if (!input.ends_on || input.ends_on < input.starts_on)
      throw fail(422, 'gte', "The last day can't be before the first.", 'ends_on');
    if (input.ends_on < todayIso())
      throw fail(422, 'future', 'The last day has passed.', 'ends_on');
    if (input.ends_on > addDays(input.starts_on, 180))
      throw fail(422, 'max', 'Delegate for up to 180 days at a time.', 'ends_on');
    if (
      this.delegations.some(
        (d) => d.user_id === who && d.starts_on <= input.ends_on && d.ends_on >= input.starts_on,
      )
    )
      throw fail(409, 'delegation_overlap', 'There is already a delegation for these dates.');
    const d: Delegation = {
      id: nid('del'),
      user_id: who,
      user_name: name(who),
      delegate_id: input.delegate_id,
      delegate_name: name(input.delegate_id),
      starts_on: input.starts_on,
      ends_on: input.ends_on,
      note: input.note?.trim() ?? '',
      active: input.starts_on <= todayIso(),
    };
    this.delegations.push(d);
    return d;
  }

  deleteDelegation(id: string): void {
    this.delegations = this.delegations.filter((d) => d.id !== id);
  }
}
