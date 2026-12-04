import { DIALOG_DATA } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UiBadge, UiDrawerShell, UiEmptyState } from '../../../shared/ui';
import { actionLabel, auditDiff, humanize, type AuditEntry } from '../data-access/iam.models';

/** Before/after view of one audit entry: changed fields first, highlighted. */
@Component({
  selector: 'app-audit-detail-drawer',
  imports: [DatePipe, UiBadge, UiDrawerShell, UiEmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ui-drawer-shell [title]="label(e.action)" [description]="humanize(e.entity_type)">
      <dl class="mb-5 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
        <dt class="text-fg-muted">When</dt>
        <dd class="text-fg">{{ e.created_at | date: 'medium' }}</dd>
        <dt class="text-fg-muted">By</dt>
        <dd class="text-fg">{{ e.actor_name ?? 'System' }}</dd>
        <dt class="text-fg-muted">Action</dt>
        <dd>
          <code class="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{{ e.action }}</code>
        </dd>
        @if (e.ip) {
          <dt class="text-fg-muted">IP address</dt>
          <dd class="text-fg tabular-nums">{{ e.ip }}</dd>
        }
        @if (e.request_id) {
          <dt class="text-fg-muted">Request</dt>
          <dd class="truncate text-xs text-fg-subtle">{{ e.request_id }}</dd>
        }
      </dl>

      <h3 class="mb-2 text-sm font-medium text-fg">Changes</h3>
      @if (rows.length) {
        <div class="overflow-hidden rounded-lg border border-border">
          <table class="w-full table-fixed text-left text-xs">
            <thead class="bg-surface-2 text-fg-muted">
              <tr>
                <th class="w-1/4 px-3 py-2 font-medium">Field</th>
                @if (isUpdate) {
                  <th class="px-3 py-2 font-medium">Before</th>
                  <th class="px-3 py-2 font-medium">After</th>
                } @else {
                  <th class="px-3 py-2 font-medium">{{ e.after ? 'Value' : 'Value (removed)' }}</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (r of rows; track r.key) {
                <tr
                  class="border-t border-border align-top"
                  [class.bg-warning-soft]="isUpdate && r.changed"
                >
                  <td class="px-3 py-2 font-medium break-words text-fg">
                    <span class="block">{{ r.key }}</span>
                    @if (isUpdate && r.changed) {
                      <ui-badge tone="warning" class="mt-1">changed</ui-badge>
                    }
                  </td>
                  @if (isUpdate) {
                    <td class="px-3 py-2 break-words text-fg-muted">
                      <pre class="font-sans whitespace-pre-wrap">{{ show(r.before) }}</pre>
                    </td>
                  }
                  <td class="px-3 py-2 break-words text-fg">
                    <pre class="font-sans whitespace-pre-wrap">{{
                      show(isUpdate || e.after ? r.after : r.before)
                    }}</pre>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <ui-empty-state
          icon="file-text"
          title="No field details"
          description="This action records no before/after snapshot."
        />
      }
    </ui-drawer-shell>
  `,
})
export class AuditDetailDrawer {
  protected readonly e = inject<AuditEntry>(DIALOG_DATA);
  /** Both snapshots → before/after diff; one snapshot (create/delete) → a single value column. */
  protected readonly isUpdate = !!(this.e.before && this.e.after);
  protected readonly rows = auditDiff(this.e.before, this.e.after);
  protected readonly label = actionLabel;
  protected readonly humanize = humanize;
  protected show(v: unknown): string {
    if (v === undefined || v === null) return '—';
    if (Array.isArray(v) && v.every((x) => typeof x !== 'object' || x === null)) {
      return v.length ? v.join('\n') : '(none)';
    }
    return typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
  }
}
